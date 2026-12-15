const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const clean = (v, n=500) => String(v ?? "").replace(/[<>]/g, "").trim().slice(0,n);
function authorized(req, env) { const h=req.headers.get("authorization")||""; return !!env.ADMIN_TOKEN && h === "Bearer "+env.ADMIN_TOKEN; }
function xmlText(s) { return (s||"").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim(); }
function tag(block, name) { const m=block.match(new RegExp("<"+name+"\\b[^>]*>([\\s\\S]*?)<\/"+name+">","i")); return m?xmlText(m[1]):""; }
function parseFeed(xml, source) {
 const blocks=[...xml.matchAll(/<(item|entry)\b[^>]*>[\s\S]*?<\/\1>/gi)].map(x=>x[0]);
 return blocks.slice(0,60).map(b=>{
   const title=tag(b,"title");
   let link=tag(b,"link");
   if(!link){const m=b.match(/<link[^>]+href=["']([^"']+)/i);link=m?m[1]:"";}
   const date=tag(b,"pubDate")||tag(b,"published")||tag(b,"updated");
   const desc=tag(b,"description")||tag(b,"summary")||tag(b,"content");
   return {title,link,date,description:desc,source};
 }).filter(x=>x.title&&/^https?:\/\//i.test(x.link));
}
async function scan(env) {
 if(!env.DB) throw new Error("D1 database binding DB is missing");
 const sources=await env.DB.prepare("SELECT id,name,url FROM sources WHERE enabled=1").all();
 let scanned=0, found=0, errors=[];
 for(const s of sources.results||[]){
   try{
     const res=await fetch(s.url,{headers:{"user-agent":"FultanFormAssistant/1.0 (+official-feed-reader)","accept":"application/rss+xml, application/atom+xml, application/xml, text/xml"}});
     if(!res.ok) throw new Error("HTTP "+res.status);
     const xml=await res.text(); const items=parseFeed(xml,s.name);
     for(const item of items){
       const key=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(item.link));
       const hash=[...new Uint8Array(key)].map(x=>x.toString(16).padStart(2,"0")).join("");
       const exists=await env.DB.prepare("SELECT id FROM forms WHERE source_url=?").bind(item.link).first();
       if(!exists){
         await env.DB.prepare("INSERT INTO forms(title,department,category,description,official_url,source_url,notification_date,status,verification_status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
          .bind(item.title,s.name,"Other",item.description,item.link,item.link,item.date||null,"pending","pending",new Date().toISOString(),new Date().toISOString()).run();
         found++;
       }
     }
     await env.DB.prepare("UPDATE sources SET last_checked=?,last_error=NULL WHERE id=?").bind(new Date().toISOString(),s.id).run(); scanned++;
   }catch(e){errors.push({source:s.name,error:String(e.message||e)});await env.DB.prepare("UPDATE sources SET last_checked=?,last_error=? WHERE id=?").bind(new Date().toISOString(),String(e.message||e).slice(0,300),s.id).run();}
 }
 await env.DB.prepare("INSERT INTO scan_logs(scanned_sources,new_items,errors,created_at) VALUES(?,?,?,?)").bind(scanned,found,JSON.stringify(errors),new Date().toISOString()).run();
 return {scanned,found,errors};
}
export default {
 async fetch(req,env){
  const url=new URL(req.url), path=url.pathname;
  if(req.method==="OPTIONS") return new Response(null,{headers:{"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,authorization"}});
  if(!env.DB) return json({error:"Backend database is not configured"},503);
  if(path==="/api/health") return json({ok:true,service:"Fultan Online Form Assistant API",schedule:"*/15 * * * *"});
  if(path==="/api/forms"&&req.method==="GET"){
    const q=clean(url.searchParams.get("q"),100), category=clean(url.searchParams.get("category"),60);
    let sql="SELECT id,title,department,category,description,official_url,application_start,last_date,fee,eligibility,status,verification_status,notification_date,updated_at FROM forms WHERE verification_status='verified'";
    const args=[]; if(category&&category!=="All"){sql+=" AND category=?";args.push(category);}
    if(q){sql+=" AND (title LIKE ? OR department LIKE ? OR eligibility LIKE ?)";args.push("%"+q+"%","%"+q+"%","%"+q+"%");}
    sql+=" ORDER BY COALESCE(notification_date,created_at) DESC LIMIT 300";
    const rows=await env.DB.prepare(sql).bind(...args).all();
    return json({forms:rows.results||[],lastChecked:(await env.DB.prepare("SELECT MAX(last_checked) AS t FROM sources").first())?.t||null});
  }
  if(path.startsWith("/api/admin/")){
    if(!authorized(req,env)) return json({error:"Unauthorized"},401);
    if(path==="/api/admin/forms"&&req.method==="POST"){
      const b=await req.json(); const title=clean(b.title,200), official=clean(b.official_url,1000);
      if(!title||!/^https:\/\//i.test(official)) return json({error:"Title and HTTPS official URL are required"},400);
      const now=new Date().toISOString();
      const r=await env.DB.prepare("INSERT INTO forms(title,department,category,description,official_url,application_start,last_date,fee,eligibility,status,verification_status,notification_date,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
       .bind(title,clean(b.department,120),clean(b.category,60)||"Other",clean(b.description,3000),official,b.application_start||null,b.last_date||null,clean(b.fee,100),clean(b.eligibility,1000),clean(b.status,30)||"upcoming","verified",b.notification_date||now,now,now).run();
      return json({ok:true,id:r.meta.last_row_id});
    }
    if(path==="/api/admin/verify"&&req.method==="POST"){
      const b=await req.json(); if(!b.id) return json({error:"Form id required"},400);
      await env.DB.prepare("UPDATE forms SET verification_status='verified',status=?,updated_at=? WHERE id=?").bind(clean(b.status,30)||"upcoming",new Date().toISOString(),b.id).run();
      return json({ok:true});
    }
    if(path==="/api/admin/sources"&&req.method==="POST"){
      const b=await req.json(); const name=clean(b.name,120), feed=clean(b.url,1000);
      if(!name||!/^https:\/\//i.test(feed)) return json({error:"Source name and HTTPS RSS/Atom URL required"},400);
      const r=await env.DB.prepare("INSERT INTO sources(name,url,enabled,created_at) VALUES(?,?,1,?)").bind(name,feed,new Date().toISOString()).run();
      return json({ok:true,id:r.meta.last_row_id});
    }
    if(path==="/api/admin/scan"&&req.method==="POST") return json(await scan(env));
    return json({error:"Admin endpoint not found"},404);
  }
  return json({error:"Not found"},404);
 },
 async scheduled(event,env,ctx){ctx.waitUntil(scan(env));}
};