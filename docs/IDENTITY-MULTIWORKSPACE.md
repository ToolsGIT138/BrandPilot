# Identity and Multi-Workspace Foundation (Phase 0.4)

## Status

This phase adds the D1 schema foundation only. It does **not** yet enable login, registration, invitations, workspace switching, or role enforcement in the API/UI. Existing pilot routes remain in their Phase 0.3 state until the authentication middleware is implemented and deployed in a coordinated release.

## Data model

- `users`: unique normalized email, account status, password-hash slot, verification and login timestamps.
- `workspace_members`: user-to-workspace membership and role (owner/admin/editor/analyst/member).
- `user_sessions`: hashed opaque session token, expiry and last-seen timestamp. Raw session tokens must never be stored.
- `workspace_invitations`: hashed invitation token, role, inviter, expiry and acceptance timestamp.
- `audit_logs`: workspace-scoped actor/action/resource history.

Existing `workspaces`, `brands`, `products`, `social_accounts` and `content_items` are preserved. The migration does not delete or rewrite NJ Sportswear pilot records.

## Apply migration

From the repository root:

```bash
npx wrangler d1 migrations apply brandpilot --config apps/worker/wrangler.toml --remote
```

Use `--local` for the local D1 database when testing locally.

## Required next implementation before public use

1. Implement secure login/logout/session validation using opaque random tokens, SHA-256 token hashes, HttpOnly + Secure + SameSite cookies, and bounded session expiry.
2. Implement an owner bootstrap flow protected by a one-time secret stored only as a Worker secret. Disable the bootstrap secret after the first owner is created.
3. Enforce membership and role checks on every workspace-scoped API request. Never trust a workspace or brand ID supplied by the browser without verifying membership.
4. Add invitation acceptance, email verification and password-reset flows with expiring single-use tokens.
5. Add CSRF protection for cookie-authenticated writes, rate limits for login/invites, and audit records for security-sensitive actions.
6. Add UI for sign-in, workspace selection, members and role management.
7. Add automated tests for cross-workspace isolation and role boundaries.

## Security note

This migration is not a substitute for authentication or authorization. Do not deploy this branch as a public SaaS release or store customer secrets until the required API enforcement and security tests are complete.
