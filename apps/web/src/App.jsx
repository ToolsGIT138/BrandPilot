import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity, BarChart3, Bot, CalendarDays, FileImage, Globe2, Instagram,
  LayoutDashboard, MessageSquare, Package, Plus, Search, Settings,
  ShieldCheck, Sparkles, Twitter, Music2, WandSparkles, ChevronDown,
  RefreshCw, X
} from 'lucide-react';

const API = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const channels = [['TikTok', Music2], ['Instagram', Instagram], ['X', Twitter], ['Threads', MessageSquare]];
function cookie(name) { return document.cookie.split(';').map(v => v.trim()).find(v => v.startsWith(name + '='))?.slice(name.length + 1) || ''; }

async function api(path, options = {}) {
  const response = await fetch(API + path, {
    ...options,
    credentials: 'include',
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.method === 'POST' && !['/auth/login','/auth/bootstrap'].includes(path) ? { 'X-CSRF-Token': decodeURIComponent(cookie('bp_csrf')) } : {}), ...options.headers }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload;
}

export default function App() {
  const [dashboard, setDashboard] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [products, setProducts] = useState([]);
  const [content, setContent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [modal, setModal] = useState('');
  const [productForm, setProductForm] = useState({ name: '', category: 'Jersey', description: '' });
  const [contentForm, setContentForm] = useState({ title: '', platform: 'TikTok', caption: '' });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [auth, setAuth] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ email: '', password: '', displayName: '', secret: '' });
  const [authBusy, setAuthBusy] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const [d, a, p, c] = await Promise.all([
        api('/dashboard'), api('/social-accounts'), api('/products'), api('/content')
      ]);
      setDashboard(d);
      setAccounts(a);
      setProducts(p);
      setContent(c);
    } catch (err) {
      setError(err.message || 'API belum terhubung. Periksa URL Worker dan konfigurasi CORS.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function submitAuth(event) {\n    event.preventDefault(); setAuthBusy(true); setError('');\n    try {\n      const route = authMode === 'bootstrap' ? '/auth/bootstrap' : '/auth/login';\n      const payload = authMode === 'bootstrap' ? { ...authForm } : { email: authForm.email, password: authForm.password };\n      await api(route, { method: 'POST', body: JSON.stringify(payload) });\n      setAuthForm({ email: '', password: '', displayName: '', secret: '' });\n      await load();\n    } catch (err) { setError(err.message); } finally { setAuthBusy(false); }\n  }\n\n  async function logout() { try { await api('/auth/logout', { method: 'POST', body: '{}' }); setAuth(null); setDashboard(null); } catch (err) { setError(err.message); } }\n\n  async function saveProduct(event) {
    event.preventDefault();
    setSaving(true); setNotice('');
    try {
      await api('/products', { method: 'POST', body: JSON.stringify(productForm) });
      setProductForm({ name: '', category: 'Jersey', description: '' });
      setModal('');
      setNotice('Produk berhasil disimpan.');
      await load(true);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  async function saveContent(event) {
    event.preventDefault();
    setSaving(true); setNotice('');
    try {
      await api('/content', { method: 'POST', body: JSON.stringify(contentForm) });
      setContentForm({ title: '', platform: 'TikTok', caption: '' });
      setModal('');
      setNotice('Draft berhasil dibuat dan menunggu proses approval manual.');
      await load(true);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="shell">
      <aside>
        <div className="logo"><b>✦</b><div><strong>BrandPilot <i>AI</i></strong><small>INTELLIGENCE WORKSPACE</small></div></div>
        <div className="workspace"><b>{(auth.workspace?.name || 'Brand').slice(0,2).toUpperCase()}</b><span><strong>{auth.workspace?.name || 'Workspace'}</strong><small>{auth.workspace?.role || 'Member'} access</small></span><ChevronDown size={14}/></div>
        <label>WORKSPACE</label>
        <nav>
          <a className="active"><LayoutDashboard/>Overview</a>
          <a><Bot/>AI Agents <em>SOON</em></a>
          <a><Search/>Research <em>SOON</em></a>
          <a><WandSparkles/>Creative Studio <em>SOON</em></a>
          <a href="#products"><Package/>Product Library</a>
          <a href="#content"><CalendarDays/>Content Calendar</a>
          <a><BarChart3/>Analytics <em>SOON</em></a>
        </nav>
        <label>CONNECTED CHANNELS</label>
        <div className="channels">{channels.map(([name, Icon]) => <div key={name}><Icon size={16}/>{name}<i/></div>)}</div>
        <div className="bottom"><Settings size={16}/> Settings</div>
      </aside>

      <main>
        <header><span>Workspace　/　<b>Overview</b></span><div className="header-user"><small>{auth.user?.displayName || auth.user?.email}</small><button onClick={logout}>Sign out</button></div></header>
        <section className="page">
          <div className="welcome">
            <div><small>✦ YOUR SOCIAL GROWTH COMMAND CENTER</small><h1>Welcome back, NJ Admin <i>✦</i></h1><p>Manage your brand operations from one workspace.</p></div>
            <div className="top-actions">
              <button className="secondary-action" onClick={() => load(true)} disabled={refreshing}><RefreshCw size={15}/>{refreshing ? 'Refreshing' : 'Refresh'}</button>
              <button onClick={() => setModal('product')}><Plus size={16}/> Add product</button>
            </div>
          </div>
          {error && <div className="error" role="alert">{error}</div>}
          {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={14}/></button></div>}

          <div className="hero">
            <small>✦ BRANDPILOT INTELLIGENCE</small>
            <h2>Build your brand.<br/><i>Let intelligence</i> do the work.</h2>
            <p>Your AI-powered workspace for research, content creation, and multi-platform growth.</p>
            <button onClick={() => setModal('content')}>Create a content draft　↗</button>
            <div className="orb"><Sparkles size={38}/></div>
          </div>

          <div className="section"><div><h3>Workspace overview</h3><p>Your brand operations at a glance</p></div><small>PRIVATE PILOT　⌄</small></div>
          <div className="metrics">
            {[
              [Globe2, 'Connected accounts', dashboard ? `${dashboard.connectedAccounts}/${dashboard.totalAccounts}` : '—', 'Social channels'],
              [Package, 'Products in library', dashboard?.productsCount ?? '—', 'Brand catalog'],
              [FileImage, 'Content drafts', dashboard?.contentDrafts ?? '—', 'Saved content'],
              [ShieldCheck, 'Awaiting approval', dashboard?.pendingApproval ?? '—', 'Manual approval']
            ].map(([Icon, title, value, note]) => <div className="metric" key={title}><Icon/><small>{title}</small><strong>{loading ? '…' : value}</strong><p>{note}</p></div>)}
          </div>

          <div className="columns">
            <div className="panel"><div className="panelhead"><div><h3>Social channels</h3><p>Account connection status</p></div><small>OAuth integration planned</small></div>
              {channels.map(([name, Icon]) => {
                const account = accounts.find(item => item.platform === name);
                const connected = account?.status === 'connected';
                return <div className="account" key={name}><Icon/><span><b>{name}</b><small>{connected ? (account.handle || 'Connected') : 'Account not connected'}</small></span><em className={connected ? 'connected' : ''}>● {connected ? 'Connected' : 'Not connected'}</em><button disabled title="OAuth is not implemented yet">Connect</button></div>;
              })}
            </div>
            <div className="panel activity"><Bot/><h3>Your AI team is next</h3><p>Agent orchestration, research automation, and AI content generation are planned for the next development phase.</p><button disabled>AI Agents · Coming soon</button></div>
          </div>

          <div className="panel products" id="products">
            <div className="panelhead"><div><h3>Product library</h3><p>Your products are the foundation of every campaign</p></div><button onClick={() => setModal('product')}><Plus size={14}/> Add product</button></div>
            {products.length ? products.map(product => <div className="product" key={product.id}><Package/><b>{product.name}</b><small>{product.category}</small></div>) :
              <div className="empty"><Package/><div><b>{loading ? 'Loading products…' : 'Your product library is waiting'}</b><p>Add your first NJ Sportswear product to start building campaigns.</p></div><button onClick={() => setModal('product')}>Add first product →</button></div>}
          </div>

          <div className="panel products" id="content">
            <div className="panelhead"><div><h3>Content calendar</h3><p>Drafts are saved first and require manual approval</p></div><button onClick={() => setModal('content')}><Plus size={14}/> New draft</button></div>
            {content.length ? content.map(item => <div className="product content-row" key={item.id}><CalendarDays/><b>{item.title}</b><small>{item.platform}</small><span className="status-pill">{item.status || 'draft'}</span></div>) :
              <div className="empty"><CalendarDays/><div><b>{loading ? 'Loading content…' : 'No content drafts yet'}</b><p>Create a draft to start planning your next post.</p></div><button onClick={() => setModal('content')}>Create draft →</button></div>}
          </div>
          <footer>BRANDPILOT AI　•　PRIVATE PILOT　•　ASIA/JAKARTA</footer>
        </section>
      </main>

      {modal && <div className="backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setModal(''); }}>
        {modal === 'product' ? <form onSubmit={saveProduct}>
          <div className="modal-title"><h2>Add a product</h2><button type="button" className="close-modal" onClick={() => setModal('')}><X size={17}/></button></div>
          <label>Product name *</label><input autoFocus required maxLength={120} value={productForm.name} onChange={event => setProductForm({ ...productForm, name: event.target.value })} placeholder="e.g. Jersey Home 2026/27"/>
          <label>Category</label><input maxLength={60} value={productForm.category} onChange={event => setProductForm({ ...productForm, category: event.target.value })}/>
          <label>Description</label><textarea rows="3" maxLength={1000} value={productForm.description} onChange={event => setProductForm({ ...productForm, description: event.target.value })} placeholder="Product details (optional)"/>
          <div><button type="button" className="secondary" onClick={() => setModal('')}>Cancel</button><button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save product'}</button></div>
        </form> : <form onSubmit={saveContent}>
          <div className="modal-title"><h2>Create content draft</h2><button type="button" className="close-modal" onClick={() => setModal('')}><X size={17}/></button></div>
          <label>Content title *</label><input autoFocus required maxLength={180} value={contentForm.title} onChange={event => setContentForm({ ...contentForm, title: event.target.value })} placeholder="e.g. Jersey styling ideas"/>
          <label>Platform</label><select value={contentForm.platform} onChange={event => setContentForm({ ...contentForm, platform: event.target.value })}>{['TikTok','Instagram','X','Threads','multi-platform'].map(platform => <option key={platform} value={platform}>{platform}</option>)}</select>
          <label>Caption / brief</label><textarea rows="4" maxLength={5000} value={contentForm.caption} onChange={event => setContentForm({ ...contentForm, caption: event.target.value })} placeholder="Write a caption or content brief…"/>
          <p>This will be saved as a draft. Publishing is not enabled; manual approval remains required.</p>
          <div><button type="button" className="secondary" onClick={() => setModal('')}>Cancel</button><button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save draft'}</button></div>
        </form>}
      </div>}
    </div>
  );
}
