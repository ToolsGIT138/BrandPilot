const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const METHODS = 'GET, POST, OPTIONS';
const ALLOWED_HEADERS = 'Content-Type, Authorization, X-CSRF-Token';
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const PBKDF2_ITERATIONS = 310000;
const WRITE_ROLES = new Set(['owner', 'admin', 'editor']);

function getAllowedOrigin(request, env) {
  const requestOrigin = request.headers.get('Origin');
  if (!requestOrigin) return null;
  const configured = (env.FRONTEND_ORIGIN || '').split(',').map(function (v) { return v.trim(); }).filter(Boolean);
  if (configured.includes(requestOrigin) || /^https:\/\/[a-z0-9-]+\.pages\.dev$/.test(requestOrigin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestOrigin)) return requestOrigin;
  return null;
}
function json(data, status, origin) {
  const headers = new Headers(JSON_HEADERS);
  headers.set('cache-control', 'no-store');
  headers.set('x-content-type-options', 'nosniff');
  if (origin) {
    headers.set('access-control-allow-origin', origin);
    headers.set('access-control-allow-credentials', 'true');
    headers.set('vary', 'Origin');
  }
  return new Response(JSON.stringify(data), { status: status || 200, headers: headers });
}
function optionsResponse(origin) {
  if (!origin) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': METHODS,
    'access-control-allow-headers': ALLOWED_HEADERS,
    'access-control-allow-credentials': 'true',
    'access-control-max-age': '86400',
    'vary': 'Origin'
  }});
}
async function all(db, sql) {
  const args = Array.prototype.slice.call(arguments, 2);
  const statement = db.prepare(sql);
  const result = await statement.bind.apply(statement, args).all();
  return result.results || [];
}
function text(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength || 500) : '';
}
async function readJson(request) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) return { error: 'Content-Type must be application/json' };
  const length = Number(request.headers.get('content-length') || 0);
  if (length > 32000) return { error: 'Request body is too large' };
  const raw = await request.text();
  if (raw.length > 32000) return { error: 'Request body is too large' };
  try { return JSON.parse(raw); } catch (_) { return { error: 'Invalid JSON body' }; }
}
function cookieValue(request, name) {
  const cookies = request.headers.get('Cookie') || '';
  const item = cookies.split(';').map(function (v) { return v.trim(); }).find(function (v) { return v.startsWith(name + '='); });
  return item ? item.slice(name.length + 1) : '';
}
function toHex(bytes) { return Array.from(new Uint8Array(bytes)).map(function (v) { return v.toString(16).padStart(2, '0'); }).join(''); }
function fromHex(value) { return new Uint8Array((value.match(/.{1,2}/g) || []).map(function (v) { return parseInt(v, 16); })); }
function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode.apply(null, Array.from(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
async function sha256(value) {
  return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, key, 256);
  return 'pbkdf2$' + PBKDF2_ITERATIONS + '$' + toHex(salt) + '$' + toHex(bits);
}
async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  const algorithm = parts[0], rounds = Number(parts[1]), saltHex = parts[2], hashHex = parts[3];
  if (algorithm !== 'pbkdf2' || !Number.isInteger(rounds) || rounds < 100000 || rounds > 1000000 || !saltHex || !hashHex) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: fromHex(saltHex), iterations: rounds, hash: 'SHA-256' }, key, 256);
  const actual = toHex(bits);
  return actual.length === hashHex.length && Array.from(actual).reduce(function (n, ch, i) { return n | (ch.charCodeAt(0) ^ hashHex.charCodeAt(i)); }, 0) === 0;
}
function sessionCookie(value, maxAge) {
  return 'bp_session=' + value + '; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=' + maxAge;
}
function csrfCookie(value, maxAge) {
  return 'bp_csrf=' + value + '; Secure; SameSite=None; Path=/; Max-Age=' + maxAge;
}
function clearCookies() {
  return ['bp_session=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0', 'bp_csrf=; Secure; SameSite=None; Path=/; Max-Age=0'];
}
async function createSessionResponse(db, userId, workspaceId, origin, user) {
  const rawToken = randomToken();
  const csrfToken = randomToken();
  const sessionId = 'session_' + crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await db.prepare('INSERT INTO user_sessions (id, user_id, token_hash, csrf_token_hash, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(sessionId, userId, await sha256(rawToken), await sha256(csrfToken), expiresAt).run();
  const rows = await all(db, 'SELECT id, name FROM workspaces WHERE id = ?', workspaceId);
  const response = json({ ok: true, user: user, workspace: { id: rows[0] && rows[0].id, name: rows[0] && rows[0].name } }, 200, origin);
  response.headers.append('Set-Cookie', sessionCookie(rawToken, SESSION_SECONDS));
  response.headers.append('Set-Cookie', csrfCookie(csrfToken, SESSION_SECONDS));
  return response;
}
async function getSession(request, db) {
  const token = cookieValue(request, 'bp_session');
  if (!token) return null;
  const tokenHash = await sha256(token);
  const rows = await all(db,
    "SELECT s.id AS session_id, s.csrf_token_hash, u.id AS user_id, u.email, u.display_name, u.status AS user_status, m.workspace_id, m.role, w.name AS workspace_name FROM user_sessions s JOIN users u ON u.id = s.user_id JOIN workspace_members m ON m.user_id = u.id AND m.status = 'active' JOIN workspaces w ON w.id = m.workspace_id WHERE s.token_hash = ? AND julianday(s.expires_at) > julianday('now') AND u.status = 'active' ORDER BY m.created_at LIMIT 1",
    tokenHash
  );
  return rows[0] || null;
}
async function requireCsrf(request, session) {
  const cookie = cookieValue(request, 'bp_csrf');
  const header = request.headers.get('X-CSRF-Token') || '';
  if (!cookie || !header || cookie !== header) return false;
  return (await sha256(header)) === session.csrf_token_hash;
}
async function audit(db, workspaceId, userId, action, resourceType, resourceId) {
  await db.prepare('INSERT INTO audit_logs (id, workspace_id, actor_user_id, action, resource_type, resource_id) VALUES (?, ?, ?, ?, ?, ?)')
    .bind('audit_' + crypto.randomUUID(), workspaceId, userId, action, resourceType, resourceId || null).run();
}
const WORKSPACE_ID = function (env) { return env.PILOT_WORKSPACE_ID || 'ws_nj'; };
const PLATFORMS = new Set(['TikTok', 'Instagram', 'X', 'Threads', 'multi-platform']);

export default {
  async fetch(request, env) {
    const origin = getAllowedOrigin(request, env);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';
    if (request.method === 'OPTIONS') return optionsResponse(origin);
    if (request.headers.get('Origin') && !origin) return json({ error: 'Origin not allowed' }, 403);
    if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, origin);
    if (path === '/api/health' && request.method === 'GET') return json({ ok: true, service: 'BrandPilot API', database: env.DB ? 'configured' : 'missing' }, 200, origin);
    if (!env.DB) return json({ error: 'Database is not configured' }, 503, origin);

    try {
      if (path === '/api/auth/bootstrap' && request.method === 'POST') {
        if (!env.BOOTSTRAP_SECRET) return json({ error: 'Owner bootstrap is not configured. Set BOOTSTRAP_SECRET as a Worker secret.' }, 503, origin);
        const body = await readJson(request);
        if (body.error) return json({ error: body.error }, 400, origin);
        if (typeof body.secret !== 'string' || body.secret !== env.BOOTSTRAP_SECRET) return json({ error: 'Invalid bootstrap credentials' }, 403, origin);
        const existing = await all(env.DB, 'SELECT COUNT(*) AS count FROM users');
        if ((existing[0] && existing[0].count || 0) > 0) return json({ error: 'Owner bootstrap has already been completed' }, 409, origin);
        const email = text(body.email, 254).toLowerCase();
        const displayName = text(body.displayName, 100);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'A valid email is required' }, 400, origin);
        if (password.length < 12 || password.length > 128) return json({ error: 'Password must be 12–128 characters' }, 400, origin);
        if (!displayName) return json({ error: 'Display name is required' }, 400, origin);
        const workspaceId = WORKSPACE_ID(env);
        const workspaces = await all(env.DB, 'SELECT id FROM workspaces WHERE id = ?', workspaceId);
        if (!workspaces.length) return json({ error: 'Pilot workspace not found. Initialize the database first.' }, 503, origin);
        const userId = 'user_' + crypto.randomUUID();
        const passwordHash = await hashPassword(password);
        await env.DB.prepare("INSERT INTO users (id, email, display_name, password_hash, status, email_verified_at) VALUES (?, ?, ?, ?, 'active', datetime('now'))")
          .bind(userId, email, displayName, passwordHash).run();
        await env.DB.prepare("INSERT INTO workspace_members (id, workspace_id, user_id, role, status) VALUES (?, ?, ?, 'owner', 'active')")
          .bind('member_' + crypto.randomUUID(), workspaceId, userId).run();
        await audit(env.DB, workspaceId, userId, 'auth.owner_bootstrapped', 'user', userId);
        return createSessionResponse(env.DB, userId, workspaceId, origin, { id: userId, email: email, displayName: displayName, role: 'owner' });
      }

      if (path === '/api/auth/login' && request.method === 'POST') {
        const body = await readJson(request);
        if (body.error) return json({ error: body.error }, 400, origin);
        const email = text(body.email, 254).toLowerCase();
        const password = typeof body.password === 'string' ? body.password : '';
        const rateKey = await sha256(email + '|' + (request.headers.get('CF-Connecting-IP') || 'unknown'));
        await env.DB.prepare("INSERT INTO auth_rate_limits (key_hash, window_started_at, attempts) VALUES (?, datetime('now'), 1) ON CONFLICT(key_hash) DO UPDATE SET attempts = CASE WHEN julianday(window_started_at) < julianday('now', '-15 minutes') THEN 1 ELSE attempts + 1 END, window_started_at = CASE WHEN julianday(window_started_at) < julianday('now', '-15 minutes') THEN datetime('now') ELSE window_started_at END, updated_at = datetime('now')").bind(rateKey).run();
        const limits = await all(env.DB, 'SELECT attempts FROM auth_rate_limits WHERE key_hash = ?', rateKey);
        if (limits[0] && limits[0].attempts > 10) return json({ error: 'Terlalu banyak percobaan login. Coba lagi dalam 15 menit.' }, 429, origin);
        const users = await all(env.DB, "SELECT id, email, display_name, password_hash, status FROM users WHERE email = ?", email);
        const user = users[0];
        if (!user || user.status !== 'active' || !(await verifyPassword(password, user.password_hash))) return json({ error: 'Email atau password tidak valid' }, 401, origin);
        const memberships = await all(env.DB, "SELECT workspace_id, role FROM workspace_members WHERE user_id = ? AND status = 'active' ORDER BY created_at LIMIT 1", user.id);
        const membership = memberships[0];
        if (!membership) return json({ error: 'Akun belum memiliki workspace aktif' }, 403, origin);
        await env.DB.prepare('DELETE FROM auth_rate_limits WHERE key_hash = ?').bind(rateKey).run();
        await env.DB.prepare("UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").bind(user.id).run();
        await audit(env.DB, membership.workspace_id, user.id, 'auth.login', 'session', null);
        return createSessionResponse(env.DB, user.id, membership.workspace_id, origin, { id: user.id, email: user.email, displayName: user.display_name, role: membership.role });
      }

      const session = await getSession(request, env.DB);
      if (path === '/api/auth/me' && request.method === 'GET') {
        if (!session) return json({ error: 'Unauthenticated' }, 401, origin);
        return json({ user: { id: session.user_id, email: session.email, displayName: session.display_name }, workspace: { id: session.workspace_id, name: session.workspace_name, role: session.role } }, 200, origin);
      }
      if (path === '/api/auth/logout' && request.method === 'POST') {
        if (!session) return json({ ok: true }, 200, origin);
        if (!(await requireCsrf(request, session))) return json({ error: 'CSRF validation failed' }, 403, origin);
        await env.DB.prepare('DELETE FROM user_sessions WHERE id = ?').bind(session.session_id).run();
        const response = json({ ok: true }, 200, origin);
        clearCookies().forEach(function (cookie) { response.headers.append('Set-Cookie', cookie); });
        return response;
      }
      if (!session) return json({ error: 'Authentication required' }, 401, origin);
      if (request.method === 'POST' && !WRITE_ROLES.has(session.role)) return json({ error: 'Your workspace role is read-only' }, 403, origin);
      if (request.method === 'POST' && !(await requireCsrf(request, session))) return json({ error: 'CSRF validation failed' }, 403, origin);

      const workspaceId = session.workspace_id;
      const brands = await all(env.DB, 'SELECT id FROM brands WHERE workspace_id = ? ORDER BY created_at LIMIT 1', workspaceId);
      const brandId = brands[0] && brands[0].id;
      if (!brandId) return json({ error: 'No brand is configured in this workspace' }, 404, origin);

      if (path === '/api/dashboard' && request.method === 'GET') {
        const workspaces = await all(env.DB, 'SELECT * FROM workspaces WHERE id = ?', workspaceId);
        const brandRows = await all(env.DB, 'SELECT * FROM brands WHERE id = ? AND workspace_id = ?', brandId, workspaceId);
        if (!workspaces.length || !brandRows.length) return json({ error: 'Workspace is not initialized' }, 503, origin);
        const productCounts = await all(env.DB, 'SELECT COUNT(*) AS count FROM products WHERE brand_id = ?', brandId);
        const accounts = await all(env.DB, "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'connected' THEN 1 ELSE 0 END) AS connected FROM social_accounts WHERE brand_id = ?", brandId);
        const drafts = await all(env.DB, "SELECT COUNT(*) AS count FROM content_items WHERE brand_id = ? AND status = 'draft'", brandId);
        const pending = await all(env.DB, "SELECT COUNT(*) AS count FROM content_items WHERE brand_id = ? AND status = 'pending_approval'", brandId);
        return json({
          workspace: workspaces[0], brand: brandRows[0],
          productsCount: productCounts[0] && productCounts[0].count || 0,
          connectedAccounts: accounts[0] && accounts[0].connected || 0,
          totalAccounts: accounts[0] && accounts[0].total || 0,
          contentDrafts: drafts[0] && drafts[0].count || 0,
          pendingApproval: pending[0] && pending[0].count || 0
        }, 200, origin);
      }
      if (path === '/api/brands' && request.method === 'GET') return json(await all(env.DB, 'SELECT * FROM brands WHERE workspace_id = ? ORDER BY created_at', workspaceId), 200, origin);
      if (path === '/api/products' && request.method === 'GET') return json(await all(env.DB, 'SELECT * FROM products WHERE brand_id = ? ORDER BY created_at DESC LIMIT 100', brandId), 200, origin);
      if (path === '/api/social-accounts' && request.method === 'GET') return json(await all(env.DB, 'SELECT * FROM social_accounts WHERE brand_id = ? ORDER BY platform', brandId), 200, origin);
      if (path === '/api/content' && request.method === 'GET') return json(await all(env.DB, 'SELECT id, title, platform, caption, status, approval_mode, created_at FROM content_items WHERE brand_id = ? ORDER BY created_at DESC LIMIT 100', brandId), 200, origin);

      if (path === '/api/products' && request.method === 'POST') {
        const body = await readJson(request);
        if (body.error) return json({ error: body.error }, 400, origin);
        const name = text(body.name, 120);
        if (!name) return json({ error: 'Product name is required' }, 400, origin);
        const category = text(body.category, 60) || 'Jersey';
        const description = text(body.description, 1000);
        const id = 'prod_' + crypto.randomUUID();
        await env.DB.prepare('INSERT INTO products (id, workspace_id, brand_id, name, category, description) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(id, workspaceId, brandId, name, category, description).run();
        await audit(env.DB, workspaceId, session.user_id, 'product.created', 'product', id);
        return json({ id: id, workspaceId: workspaceId, brandId: brandId, name: name, category: category, description: description }, 201, origin);
      }
      if (path === '/api/content' && request.method === 'POST') {
        const body = await readJson(request);
        if (body.error) return json({ error: body.error }, 400, origin);
        const title = text(body.title, 180);
        if (!title) return json({ error: 'Content title is required' }, 400, origin);
        const platform = text(body.platform, 40) || 'multi-platform';
        if (!PLATFORMS.has(platform)) return json({ error: 'Unsupported platform' }, 400, origin);
        const caption = text(body.caption, 5000);
        const id = 'content_' + crypto.randomUUID();
        await env.DB.prepare("INSERT INTO content_items (id, workspace_id, brand_id, title, platform, caption, status, approval_mode) VALUES (?, ?, ?, ?, ?, ?, 'draft', 'manual')")
          .bind(id, workspaceId, brandId, title, platform, caption).run();
        await audit(env.DB, workspaceId, session.user_id, 'content.draft_created', 'content', id);
        return json({ id: id, workspaceId: workspaceId, brandId: brandId, title: title, platform: platform, caption: caption, status: 'draft', approvalMode: 'manual' }, 201, origin);
      }
      return json({ error: 'Not found' }, 404, origin);
    } catch (error) {
      console.error('BrandPilot API request failed:', error);
      return json({ error: 'Internal API error' }, 500, origin);
    }
  }
};
