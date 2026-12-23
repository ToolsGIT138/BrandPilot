const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const METHODS = 'GET, POST, OPTIONS';
const ALLOWED_HEADERS = 'Content-Type, Authorization';

function getAllowedOrigin(request, env) {
  const requestOrigin = request.headers.get('Origin');
  if (!requestOrigin) return null;
  const configured = (env.FRONTEND_ORIGIN || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  if (configured.includes(requestOrigin) || /^https:\/\/[a-z0-9-]+\.pages\.dev$/.test(requestOrigin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\\d+)?$/.test(requestOrigin)) {
    return requestOrigin;
  }
  return null;
}

function json(data, status = 200, origin = null) {
  const headers = new Headers(JSON_HEADERS);
  headers.set('cache-control', 'no-store');
  headers.set('x-content-type-options', 'nosniff');
  if (origin) {
    headers.set('access-control-allow-origin', origin);
    headers.set('vary', 'Origin');
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function optionsResponse(origin) {
  if (!origin) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': METHODS,
      'access-control-allow-headers': ALLOWED_HEADERS,
      'access-control-max-age': '86400',
      'vary': 'Origin'
    }
  });
}

async function all(db, sql, ...args) {
  const result = await db.prepare(sql).bind(...args).all();
  return result.results || [];
}

function text(value, maxLength = 500) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

async function readJson(request) {
  if (!request.headers.get('content-type')?.includes('application/json')) {
    return { error: 'Content-Type must be application/json' };
  }
  const length = Number(request.headers.get('content-length') || 0);
  if (length > 32_000) return { error: 'Request body is too large' };
  const raw = await request.text();
  if (raw.length > 32_000) return { error: 'Request body is too large' };
  try {
    return JSON.parse(raw);
  } catch {
    return { error: 'Invalid JSON body' };
  }
}

const WORKSPACE_ID = (env) => env.PILOT_WORKSPACE_ID || 'ws_nj';
const BRAND_ID = (env) => env.PILOT_BRAND_ID || 'brand_nj';
const PLATFORMS = new Set(['TikTok', 'Instagram', 'X', 'Threads', 'multi-platform']);

export default {
  async fetch(request, env) {
    const origin = getAllowedOrigin(request, env);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';

    if (request.method === 'OPTIONS') return optionsResponse(origin);
    if (request.method !== 'GET' && request.method !== 'POST') {
      return json({ error: 'Method not allowed' }, 405, origin);
    }

    if (path === '/api/health' && request.method === 'GET') {
      return json({ ok: true, service: 'BrandPilot API', database: env.DB ? 'configured' : 'missing' }, 200, origin);
    }
    if (!env.DB) return json({ error: 'Database is not configured' }, 503, origin);

    const workspaceId = WORKSPACE_ID(env);
    const brandId = BRAND_ID(env);

    try {
      if (path === '/api/dashboard' && request.method === 'GET') {
        const [workspace] = await all(env.DB, 'SELECT * FROM workspaces WHERE id = ?', workspaceId);
        const [brand] = await all(env.DB, 'SELECT * FROM brands WHERE id = ? AND workspace_id = ?', brandId, workspaceId);
        if (!workspace || !brand) return json({ error: 'Pilot workspace is not initialized' }, 503, origin);

        const [products] = await all(env.DB, 'SELECT COUNT(*) AS count FROM products WHERE brand_id = ?', brandId);
        const [accounts] = await all(env.DB, "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'connected' THEN 1 ELSE 0 END) AS connected FROM social_accounts WHERE brand_id = ?", brandId);
        const [drafts] = await all(env.DB, "SELECT COUNT(*) AS count FROM content_items WHERE brand_id = ? AND status = 'draft'", brandId);
        const [pending] = await all(env.DB, "SELECT COUNT(*) AS count FROM content_items WHERE brand_id = ? AND status = 'pending_approval'", brandId);

        return json({
          workspace,
          brand,
          productsCount: products?.count || 0,
          connectedAccounts: accounts?.connected || 0,
          totalAccounts: accounts?.total || 0,
          contentDrafts: drafts?.count || 0,
          pendingApproval: pending?.count || 0
        }, 200, origin);
      }

      if (path === '/api/brands' && request.method === 'GET') {
        return json(await all(env.DB, 'SELECT * FROM brands WHERE workspace_id = ? ORDER BY created_at', workspaceId), 200, origin);
      }

      if (path === '/api/products' && request.method === 'GET') {
        return json(await all(env.DB, 'SELECT * FROM products WHERE brand_id = ? ORDER BY created_at DESC LIMIT 100', brandId), 200, origin);
      }

      if (path === '/api/social-accounts' && request.method === 'GET') {
        return json(await all(env.DB, 'SELECT * FROM social_accounts WHERE brand_id = ? ORDER BY platform', brandId), 200, origin);
      }

      if (path === '/api/content' && request.method === 'GET') {
        return json(await all(env.DB, 'SELECT id, title, platform, caption, status, approval_mode, created_at FROM content_items WHERE brand_id = ? ORDER BY created_at DESC LIMIT 100', brandId), 200, origin);
      }

      if (path === '/api/products' && request.method === 'POST') {
        const body = await readJson(request);
        if (body.error) return json({ error: body.error }, 400, origin);
        const name = text(body.name, 120);
        if (!name) return json({ error: 'Product name is required' }, 400, origin);
        const category = text(body.category, 60) || 'Jersey';
        const description = text(body.description, 1_000);
        const id = 'prod_' + crypto.randomUUID();
        await env.DB.prepare(
          'INSERT INTO products (id, workspace_id, brand_id, name, category, description) VALUES (?, ?, ?, ?, ?, ?)'
        ).bind(id, workspaceId, brandId, name, category, description).run();
        return json({ id, workspaceId, brandId, name, category, description }, 201, origin);
      }

      if (path === '/api/content' && request.method === 'POST') {
        const body = await readJson(request);
        if (body.error) return json({ error: body.error }, 400, origin);
        const title = text(body.title, 180);
        if (!title) return json({ error: 'Content title is required' }, 400, origin);
        const platform = text(body.platform, 40) || 'multi-platform';
        if (!PLATFORMS.has(platform)) return json({ error: 'Unsupported platform' }, 400, origin);
        const caption = text(body.caption, 5_000);
        const id = 'content_' + crypto.randomUUID();
        await env.DB.prepare(
          "INSERT INTO content_items (id, workspace_id, brand_id, title, platform, caption, status, approval_mode) VALUES (?, ?, ?, ?, ?, ?, 'draft', 'manual')"
        ).bind(id, workspaceId, brandId, title, platform, caption).run();
        return json({ id, workspaceId, brandId, title, platform, caption, status: 'draft', approvalMode: 'manual' }, 201, origin);
      }

      return json({ error: 'Not found' }, 404, origin);
    } catch (error) {
      console.error('BrandPilot API request failed:', error);
      return json({ error: 'Internal API error' }, 500, origin);
    }
  }
};
