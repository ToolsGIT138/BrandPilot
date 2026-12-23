const response = (data, status, origin) => new Response(JSON.stringify(data), {status: status || 200, headers: {'content-type':'application/json; charset=utf-8','access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'Content-Type, Authorization','vary':'Origin'}});
function allowedOrigin(req, env) { const o=req.headers.get('Origin')||''; const allowed=(env.FRONTEND_ORIGIN||'').split(',').map(x=>x.trim()).filter(Boolean); return allowed.includes(o)||/^https:\/\/[a-z0-9-]+\.pages\.dev$/.test(o) ? o : 'null'; }
async function all(db, sql, ...args) { const r=await db.prepare(sql).bind(...args).all(); return r.results||[]; }
export default { async fetch(req, env) {
 const origin=allowedOrigin(req,env); const url=new URL(req.url); const path=url.pathname.replace(/\/$/,'')||'/';
 if(req.method==='OPTIONS') return new Response(null,{status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'Content-Type, Authorization','access-control-max-age':'86400','vary':'Origin'}});
 if(path==='/api/health'&&req.method==='GET') return response({ok:true,service:'BrandPilot API',database:'D1'},200,origin);
 if(!env.DB) return response({error:'D1 binding DB is not configured'},500,origin);
 try {
  if(path==='/api/dashboard'&&req.method==='GET') {
   const [workspace]=await all(env.DB,'SELECT * FROM workspaces WHERE id=?','ws_nj'); const [brand]=await all(env.DB,'SELECT * FROM brands WHERE id=?','brand_nj');
   const [p]=await all(env.DB,'SELECT COUNT(*) count FROM products WHERE brand_id=?','brand_nj'); const [a]=await all(env.DB,"SELECT COUNT(*) total, SUM(CASE WHEN status='connected' THEN 1 ELSE 0 END) connected FROM social_accounts WHERE brand_id=?",'brand_nj');
   const [d]=await all(env.DB,"SELECT COUNT(*) count FROM content_items WHERE brand_id=? AND status='draft'",'brand_nj'); const [q]=await all(env.DB,"SELECT COUNT(*) count FROM content_items WHERE brand_id=? AND status='pending_approval'",'brand_nj');
   return response({workspace,brand,productsCount:p?.count||0,connectedAccounts:a?.connected||0,totalAccounts:a?.total||0,contentDrafts:d?.count||0,pendingApproval:q?.count||0},200,origin);
  }
  if(path==='/api/brands'&&req.method==='GET') return response(await all(env.DB,'SELECT * FROM brands ORDER BY created_at'),200,origin);
  if(path==='/api/products'&&req.method==='GET') return response(await all(env.DB,'SELECT * FROM products WHERE brand_id=? ORDER BY created_at DESC','brand_nj'),200,origin);
  if(path==='/api/social-accounts'&&req.method==='GET') return response(await all(env.DB,'SELECT * FROM social_accounts WHERE brand_id=? ORDER BY platform','brand_nj'),200,origin);
  if(path==='/api/products'&&req.method==='POST') { const b=await req.json(); const name=typeof b.name==='string'?b.name.trim():''; if(!name)return response({error:'Product name is required'},400,origin); const id='prod_'+crypto.randomUUID(); const category=typeof b.category==='string'?b.category:'Jersey'; const description=typeof b.description==='string'?b.description:''; await env.DB.prepare('INSERT INTO products(id,workspace_id,brand_id,name,category,description) VALUES(?,?,?,?,?,?)').bind(id,'ws_nj','brand_nj',name,category,description).run(); return response({id,workspaceId:'ws_nj',brandId:'brand_nj',name,category,description},201,origin); }
  if(path==='/api/content'&&req.method==='POST') { const b=await req.json(); const title=typeof b.title==='string'?b.title.trim():''; if(!title)return response({error:'Content title is required'},400,origin); const id='content_'+crypto.randomUUID(); const platform=typeof b.platform==='string'?b.platform:'multi-platform'; const caption=typeof b.caption==='string'?b.caption:''; await env.DB.prepare("INSERT INTO content_items(id,workspace_id,brand_id,title,platform,caption,status,approval_mode) VALUES(?,?,?,?,?,?,'draft','manual')").bind(id,'ws_nj','brand_nj',title,platform,caption).run(); return response({id,workspaceId:'ws_nj',brandId:'brand_nj',title,platform,caption,status:'draft',approvalMode:'manual'},201,origin); }
  return response({error:'Not found'},404,origin);
 } catch(e) { return response({error:'Internal API error',detail:e?.message||'Unknown error'},500,origin); }
}};
