# BrandPilot AI — Cloudflare Pages + Workers + D1

This edition hosts the React/Vite frontend on Pages, the API on Workers, and pilot data in D1.

## Requirements
- Cloudflare account with Workers, Pages and D1 access
- Node.js 20+ and npm on your computer
- GitHub repository containing the complete project

## 1. Upload project to GitHub
Push the complete project. Keep the repository root and all `apps/` folders intact.

## 2. Create D1
Run from the repository root:

```bash
npm install
npx wrangler login
npx wrangler d1 create brandpilot-db
```

Copy the returned `database_id` into `apps/worker/wrangler.toml`, replacing `REPLACE_WITH_D1_DATABASE_ID`.
Then apply the initial schema:

```bash
npx wrangler d1 migrations apply brandpilot-db --config apps/worker/wrangler.toml --remote
```

## 3. Deploy Worker API

```bash
npx wrangler deploy --config apps/worker/wrangler.toml
```

Test `https://brandpilot-api.<your-subdomain>.workers.dev/api/health`.

## 4. Deploy frontend to Pages
Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
- Root directory: `/` (repository root)
- Framework preset: Vite
- Build command: `npm run build`
- Build output directory: `apps/web/dist`
- Environment variable: `VITE_API_BASE_URL=https://brandpilot-api.<your-subdomain>.workers.dev/api`

Use Node.js 20+ for the build environment. Because this is an npm workspace, build from the repository root, not `apps/web`.

## 5. Configure CORS
After Pages creates the `*.pages.dev` URL, set `FRONTEND_ORIGIN` in `apps/worker/wrangler.toml` to that exact origin. For a custom domain, use comma-separated origins, e.g. `https://app.example.com,https://my-project.pages.dev`.
Redeploy the Worker after changing it:

```bash
npx wrangler deploy --config apps/worker/wrangler.toml
```

The Worker also accepts standard `*.pages.dev` origins to support Pages preview deployments.

## 6. Verify
- Open your Pages URL.
- Dashboard data should load from the Worker.
- Add a test product, refresh, and verify it persists.
- Check `/api/health` on the Worker URL.

## Current limitations and security
This is a Phase 1 pilot deployment. Social Connect buttons are placeholders; OAuth and publishing for TikTok, Instagram, X and Threads are not implemented. There is no user login or workspace authorization yet. Do not expose real private/customer data or use this as a public multi-tenant SaaS until authentication, authorization, rate limiting, audit logging and tenant isolation are implemented. Content creation stores new items as `draft` with `approval_mode='manual'`; no publishing endpoint exists yet. AI generation, scheduling, analytics and billing are later phases.
