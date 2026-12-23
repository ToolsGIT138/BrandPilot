# BrandPilot AI — Final Pilot Blueprint

## Configuration
- Product: BrandPilot AI
- Pilot tenant: NJ Sportswear
- Dashboard: dark premium, charcoal + lime accent
- Publishing: manual approval required
- Platforms: TikTok, Instagram, X, Threads
- Default timezone: Asia/Jakarta
- Long-term: multi-tenant SaaS

## Architecture
- Web: React + Vite dashboard
- API: Node.js + Express
- Pilot persistence: local JSON file (zero setup)
- SaaS target database: PostgreSQL (`database/schema.sql`)
- Future async jobs: Redis + BullMQ
- Future media: Cloudflare R2 or S3-compatible storage
- Future AI orchestration: OpenAI API with separate research, strategy, creative, copywriter, QC and analytics workflows
- Platform connectors: independent adapters for TikTok, Instagram, X and Threads

## Folder structure
`apps/web` frontend; `apps/api` backend; `database` SQL schema; `docs` architecture notes.

## Security requirements before OAuth
Encrypt tokens at rest, never send tokens to browser, use OAuth state/PKCE where supported, validate webhook signatures, enforce workspace authorization per API request, add audit logs, rate limits and least-privilege scopes.

## Manual approval invariant
Generated content starts as draft. Publishing jobs must not be created until an authorized workspace user explicitly approves the content. This must be enforced server-side, not merely in UI.

## Roadmap
1. Phase 1: dashboard, workspace/brand model, starter product catalog (included).
2. Phase 2: PostgreSQL, authentication, brand profile, media storage.
3. Phase 3: OAuth connectors and account health.
4. Phase 4: competitor research and AI Content Studio.
5. Phase 5: manual approval queue, calendar and publishing scheduler.
6. Phase 6: analytics, multi-brand beta and SaaS billing.

## Pilot KPIs
Time saved per asset, AI cost per approved asset, generation acceptance rate, publish success rate, engagement, profile visits, product clicks and attributed sales.
