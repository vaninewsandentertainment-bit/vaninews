# VANI NEWS – Fresh Full-stack News Portal

A new Hindi news website starter built with React + TypeScript and a Cloudflare Workers API, D1 database and R2 media storage.

## Included
- Responsive Hindi news homepage and article view
- Category navigation and search
- Admin login (JWT, PBKDF2 password hashing)
- First-admin setup protected by a one-time setup key
- Create, publish, draft and delete news
- R2 image upload (8 MB maximum)
- Per-article views with a 30-minute repeat-view window
- Basic analytics dashboard
- D1 schema and Cloudflare deployment configuration

## Architecture
- Frontend: Vite + React + TypeScript
- API: Cloudflare Workers (Web Crypto, D1, R2)
- Database: Cloudflare D1
- Media: Cloudflare R2
- Hosting: Cloudflare Pages (frontend) + Workers (API)

## 1. Requirements
Install Node.js 20+ and a GitHub account. Create a Cloudflare account.

## 2. Install locally
```bash
npm install
npm run dev
```
The frontend runs at http://localhost:5173. Until the API is deployed, news API requests will show an error.

## 3. Create Cloudflare resources
```bash
npx wrangler login
npx wrangler d1 create vani-news-db
npx wrangler r2 bucket create vani-news-media
```
Copy the D1 `database_id` from the command output into `wrangler.toml`.

Apply schema:
```bash
npx wrangler d1 execute vani-news-db --remote --file=./worker/schema.sql
```

Set secrets (use strong, unique random values):
```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put ADMIN_SETUP_KEY
```
For `JWT_SECRET`, use at least 32 random characters. Keep `ADMIN_SETUP_KEY` private and remove it after first admin setup.

Deploy API:
```bash
npm run deploy:api
```
The API URL will look like `https://vani-news-api.YOUR-SUBDOMAIN.workers.dev`.

## 4. Connect frontend to API
Create `.env.production`:
```env
VITE_API_URL=https://vani-news-api.YOUR-SUBDOMAIN.workers.dev
```
Set `SITE_ORIGIN` in `wrangler.toml` to your actual Pages URL, then deploy the Worker again:
```bash
npx wrangler deploy
```

## 5. Create the first admin
After deployment, send one POST request to:
`https://YOUR-WORKER/api/admin/setup`

Headers:
- `Content-Type: application/json`
- `X-Setup-Key: YOUR_ADMIN_SETUP_KEY`

Body:
```json
{
  "username": "your-admin-username",
  "password": "use-a-unique-password-at-least-12-characters"
}
```
After success, remove the setup secret:
```bash
npx wrangler secret delete ADMIN_SETUP_KEY
```
Do not share the setup key or admin password.

## 6. Deploy frontend to Cloudflare Pages
- Push this repository to GitHub.
- In Cloudflare Dashboard, open Workers & Pages → Create → Pages → Connect to Git.
- Select the GitHub repository.
- Build command: `npm run build`
- Build output directory: `dist`
- Add environment variable `VITE_API_URL` with your Worker API URL.
- Deploy.

## 7. Custom domain
Attach your domain to the Pages project (for example `www.vaninews.in`) and configure the API Worker route/subdomain. Update `SITE_ORIGIN` to the exact frontend origin. For a custom media domain, set `PUBLIC_MEDIA_BASE` to the public R2 custom domain.

## Important production checklist
Before public launch:
- Add a custom domain and HTTPS.
- Configure R2 public delivery through a custom domain or Cloudflare Worker route. The included `/media/` endpoint serves objects through the API Worker.
- Restrict CORS to the exact website origin.
- Add Cloudflare Turnstile/rate limiting to login and public endpoints.
- Add edit-news UI, reporter roles, audit logs, backup/restore, sitemap, robots.txt, canonical metadata, social sharing metadata and consent-compliant analytics.
- Configure D1 backups and R2 lifecycle/versioning as appropriate.
- Review privacy policy, terms, cookie/analytics disclosures and editorial corrections policy.
- The current dashboard's total visitors are not a full unique-site analytics product; it reports article view events recorded by this API. Use Cloudflare Web Analytics for site-wide traffic.

## API overview
Public:
- `GET /api/health`
- `GET /api/categories`
- `GET /api/news`
- `GET /api/news/:slug`

Admin:
- `POST /api/admin/setup` (one time, setup key)
- `POST /api/admin/login`
- `GET /api/admin/news`
- `POST /api/admin/news`
- `PUT /api/admin/news/:id`
- `DELETE /api/admin/news/:id`
- `POST /api/admin/upload`
- `GET /api/admin/analytics`

## Current scope
This is a deployable starter foundation, not a finished enterprise newsroom CMS. It does not yet include rich-text editing, multi-reporter approval workflow, scheduled publishing, password reset, detailed visitor analytics, automatic sitemap generation, or automated backups. Add and test those before relying on it for a high-volume production newsroom.
