# BrandPilot AI — Phase 1 Pilot

Dark dashboard foundation for the NJ Sportswear private pilot. Designed SaaS-ready with workspace/brand separation.

## Requirements
- Node.js 20+ (Node.js 24 is fine)
- npm
- VS Code

## Run on Windows
1. Extract this ZIP and open the folder in VS Code.
2. Open Terminal > New Terminal.
3. Run `npm install`
4. Run `npm run dev`
5. Open http://localhost:5173 (API: http://localhost:3001)

## Included
- Dark BrandPilot AI dashboard
- NJ Sportswear pilot workspace
- Product library starter (add product)
- Social account connection status placeholders
- Express API and local JSON persistence
- PostgreSQL SaaS-ready schema in `database/schema.sql`

Social Connect buttons are placeholders. No account is connected and no content is published. Real OAuth, platform permissions, approval queue and publishing adapters are later phases. All publishing is intended to require manual approval.


## Cloudflare deployment
See `README-CLOUDFLARE.md` for Cloudflare Pages + Workers + D1 deployment.
