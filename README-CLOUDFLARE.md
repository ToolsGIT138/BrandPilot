# BrandPilot AI — Cloudflare Pages + Workers + D1

BrandPilot AI currently runs as a **single-brand private pilot** for NJ Sportswear. The React/Vite frontend is hosted on Cloudflare Pages, the API on Cloudflare Workers, and pilot data in Cloudflare D1.

## Requirements
- Cloudflare account with Workers, Pages and D1 access
- Node.js 20+ and npm
- GitHub repository containing the complete project

## 1. Install and run locally

From the repository root:

```bash
npm install
npm run dev
```

Run the API locally in a second terminal:

```bash
npm run worker:dev
```

The Worker allows localhost/127.0.0.1 origins for local Vite development. If Vite uses a different port, the local origin is still accepted.

## 2. D1 database

The Worker configuration is in `apps/worker/wrangler.toml`. It currently references the existing `brandpilot` D1 database and its configured database ID. Do not create a second database unless you intend to migrate the pilot data.

Apply migrations from the repository root:

```bash
npx wrangler d1 migrations apply brandpilot --config apps/worker/wrangler.toml --remote
```

For a new environment, create a D1 database first, then replace `database_name` and `database_id` in the Worker configuration with the values Cloudflare returns.

## 3. Deploy Worker API

```bash
npx wrangler deploy --config apps/worker/wrangler.toml
```

Test `https://brandpilot-api.<your-subdomain>.workers.dev/api/health`.

## 4. Deploy frontend to Pages

Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.

- Root directory: repository root
- Framework preset: Vite
- Build command: `npm run build`
- Build output directory: `apps/web/dist`
- Environment variable: `VITE_API_BASE_URL=https://brandpilot-api.<your-subdomain>.workers.dev/api`

Use Node.js 20+ for the build environment. This is an npm workspace, so build from the repository root.

## 5. Configure CORS

Set `FRONTEND_ORIGIN` in `apps/worker/wrangler.toml` to the exact Pages origin. For a custom domain, use comma-separated origins, for example:

```toml
[vars]
FRONTEND_ORIGIN = "https://app.example.com,https://my-project.pages.dev"
```

Redeploy the Worker after changing this value. Credentialed CORS accepts only explicitly configured origins (plus localhost for development); add each preview origin explicitly when testing.

## 6. Apply the identity migrations

Apply migrations in order after reviewing the target database:

```bash
npx wrangler d1 migrations apply brandpilot --config apps/worker/wrangler.toml --remote
```

This applies the identity, CSRF-session and login-rate-limit tables (0002–0004). Existing NJ Sportswear records are retained.

## 7. Configure the one-time owner bootstrap secret

Generate a long random secret locally and add it to the Worker as a secret (do not commit it to Git):

```bash
npx wrangler secret put BOOTSTRAP_SECRET --config apps/worker/wrangler.toml
```

Then deploy the Worker and open the Pages app. Choose **First-time setup**, enter the secret, owner name, email, and a password of at least 12 characters. The bootstrap endpoint is disabled after the first user is created. Store the secret in a password manager; do not share it or put it in frontend environment variables.

After creating the owner, sign in normally. The API stores only a PBKDF2 password hash and a SHA-256 hash of each random session token. Sessions expire after seven days; write requests require a CSRF token. Login attempts are rate-limited by a hashed email/IP key.

**Cookie deployment note:** the session uses Secure, HttpOnly cookies and credentialed CORS. The default Pages and Workers hostnames are on different sites, and browsers may block cross-site cookies. For reliable production login, configure the Pages app and API on subdomains of the same custom registrable domain (for example, `app.example.com` and `api.example.com`), or proxy `/api/*` through the Pages origin. Set `FRONTEND_ORIGIN` to the exact frontend origin.

## 8. Phase 0.3 foundation changes

- Dashboard loads dashboard metrics, products, social accounts and content drafts together, with refresh and visible error states.
- Product creation supports name, category and description.
- Content Calendar lists saved content and can create a draft for TikTok, Instagram, X, Threads or multi-platform.
- API validates JSON content type, request size, required fields and supported platforms.
- API supports `GET /api/content`.
- API errors no longer return raw internal exception details to clients.
- New content is always stored as `draft` with `approval_mode='manual'`.

## Current limitations and security

Phase 0.4 adds initial owner bootstrap, sign-in/sign-out, expiring sessions, CSRF checks, login throttling, audit records and workspace-membership-based data scoping for the current API. This is an early private pilot implementation, not a production-certified SaaS identity system. There is no self-service signup, email verification, password reset, invitation acceptance, workspace switching, MFA, full member-management UI, automated security test suite or production incident monitoring yet. The first owner is attached to the configured pilot workspace. Do not onboard public customers until those flows, cross-workspace isolation tests, cookie deployment configuration, backups and operational controls are completed.

Social Connect buttons remain placeholders; OAuth and publishing for TikTok, Instagram, X and Threads are not implemented. AI generation, agent orchestration, scheduling, analytics and billing are future phases. There is no publishing endpoint. Manual approval remains the required workflow before any future publishing integration.
