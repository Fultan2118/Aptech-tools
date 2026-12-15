# APTECH Online Form Assistant — Backend Setup

## Prepared backend
- worker.js: Cloudflare Worker API and scheduled RSS/Atom scanner.
- schema.sql: D1 database schema.
- wrangler.toml: 15-minute Cron trigger and D1 binding template.

## Deployment steps
1. Create a Cloudflare D1 database named aptech-online-form-assistant.
2. Replace the placeholder database_id in wrangler.toml with the real D1 database ID.
3. Run: npx wrangler d1 execute aptech-online-form-assistant --remote --file=schema.sql
4. Deploy worker.js as the Worker configured in wrangler.toml.
5. Add a Worker secret named ADMIN_TOKEN with a strong random value. Do not put it in public HTML.
6. Add official RSS/Atom feed URLs using POST /api/admin/sources with Authorization: Bearer ADMIN_TOKEN.
7. Test GET /api/health and POST /api/admin/scan.

## API routes
- GET /api/health
- GET /api/forms (verified forms only)
- POST /api/admin/sources
- POST /api/admin/forms
- POST /api/admin/verify
- POST /api/admin/scan

## Important limitations
The 15-minute Cron scans only configured and accessible official RSS/Atom feeds. It cannot guarantee coverage of every government portal. Sites without an official feed/API require a separate supported source and manual verification. New discoveries remain pending until verified. Do not bypass login, CAPTCHA, access controls, or website restrictions.
