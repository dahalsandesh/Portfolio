/**
 * Cloudflare Worker edge backend for dahalsandesh.com.np
 * - Free tier: 100k req/day, zero cold starts, global edge PoPs.
 * - Storage: free KV namespace `PORTFOLIO_KV` (inquiries, analytics, waves, duel stats).
 * - Required secret for /admin & /api/admin/*: `ADMIN_KEY`
 * - Optional secrets:
 *     `WEBHOOK_URL`      — Discord/Slack webhook alert on new contact form
 *     `RESEND_API_KEY`   — Resend API key for automated reply emails
 *     `AUTO_REPLY_FROM`  — e.g. "Sandesh Dahal <hello@dahalsandesh.com.np>"
 */

const ALLOWED_ORIGINS = [
  'https://dahalsandesh.com.np',
  'https://www.dahalsandesh.com.np',
  'http://127.0.0.1:5190',
  'http://localhost:5190',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
];

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allowOrigin =
    ALLOWED_ORIGINS.includes(origin) || origin.endsWith('.workers.dev')
      ? origin
      : 'https://dahalsandesh.com.np';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers });
}

function safeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const enc = new TextEncoder();
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function toBase64Url(bytes) {
  let str = '';
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=');
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function randomBase32(len = 20) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let out = '';
  for (const b of bytes) out += B32[b % 32];
  return out;
}

function base32ToBytes(b32) {
  const clean = b32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let val = 0;
  const out = [];
  for (const ch of clean) {
    val = (val << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

async function hashPassword(password, saltB64) {
  const salt = saltB64 ? fromBase64Url(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return { hash: toBase64Url(new Uint8Array(bits)), salt: toBase64Url(salt) };
}

async function totpCode(secretB32, counterOffset = 0) {
  const step = Math.floor(Date.now() / 30000) + counterOffset;
  const buf = new ArrayBuffer(8);
  const dv = new DataView(buf);
  dv.setUint32(4, step, false);
  const key = await crypto.subtle.importKey('raw', base32ToBytes(secretB32), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
  const off = sig[sig.length - 1] & 0x0f;
  const code = ((sig[off] & 0x7f) << 24) | ((sig[off + 1] & 0xff) << 16) | ((sig[off + 2] & 0xff) << 8) | (sig[off + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

async function verifyTotp(secretB32, token) {
  const clean = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  for (const offset of [-1, 0, 1]) {
    if (safeEqual(await totpCode(secretB32, offset), clean)) return true;
  }
  return false;
}

async function signSession(payload, env) {
  const secret = env.JWT_SECRET || env.ADMIN_KEY || '';
  if (!secret) throw new Error('Missing signing secret');
  const h = toBase64Url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const p = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${h}.${p}`)));
  return `${h}.${p}.${toBase64Url(sig)}`;
}

async function verifySession(token, env) {
  try {
    const secret = env.JWT_SECRET || env.ADMIN_KEY || '';
    if (!secret || !token || token.split('.').length !== 3) return null;
    const [h, p, s] = token.split('.');
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const expected = toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${h}.${p}`))));
    if (!safeEqual(s, expected)) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(p)));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

async function getAuthSession(request, env) {
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return null;
  // Support signed JWT sessions
  if (token.includes('.')) {
    return verifySession(token, env);
  }
  // Support legacy ADMIN_KEY only for CLI automation / one-time setup
  if (env.ADMIN_KEY && safeEqual(token, env.ADMIN_KEY)) {
    return { email: 'admin-key', role: 'admin', isLegacyKey: true };
  }
  return null;
}

function parseUA(ua = '') {
  const low = ua.toLowerCase();
  const device = /ipad|tablet/.test(low)
    ? 'tablet'
    : /mobi|android|iphone|ipod/.test(low)
      ? 'mobile'
      : 'desktop';
  let browser = 'Other';
  if (/edg\//.test(low)) browser = 'Edge';
  else if (/opr\/|opera/.test(low)) browser = 'Opera';
  else if (/firefox\//.test(low)) browser = 'Firefox';
  else if (/chrome\//.test(low)) browser = 'Chrome';
  else if (/safari\//.test(low)) browser = 'Safari';

  let os = 'Other';
  if (/windows/.test(low)) os = 'Windows';
  else if (/iphone|ipad|ipod/.test(low)) os = 'iOS';
  else if (/android/.test(low)) os = 'Android';
  else if (/mac os x|macintosh/.test(low)) os = 'macOS';
  else if (/linux/.test(low)) os = 'Linux';

  return { device, browser, os };
}

function cleanRef(ref = '') {
  if (!ref) return 'Direct';
  try {
    const host = new URL(ref).hostname.replace(/^www\./, '');
    if (host.includes('dahalsandesh')) return 'Internal';
    return host.slice(0, 60);
  } catch {
    return 'Direct';
  }
}

const DEFAULT_DUEL = {
  sandeshWins: 0,
  draws: 0,
  visitorWins: 0,
  dashRuns: 0,
  dashBest: 0,
};

async function readJsonKV(env, key, fallback) {
  if (!env.PORTFOLIO_KV) return fallback;
  const raw = await env.PORTFOLIO_KV.get(key);
  if (!raw) return fallback;
  try {
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

async function listPrefixJson(env, prefix, limit = 80) {
  if (!env.PORTFOLIO_KV) return [];
  const listed = await env.PORTFOLIO_KV.list({ prefix, limit: 1000 });
  const keys = listed.keys.sort((a, b) => (a.name < b.name ? 1 : -1)).slice(0, limit);
  const items = await Promise.all(
    keys.map(async (k) => {
      const raw = await env.PORTFOLIO_KV.get(k.name);
      if (!raw) return null;
      try {
        return { _key: k.name, ...JSON.parse(raw) };
      } catch {
        return null;
      }
    }),
  );
  return items.filter(Boolean);
}

const ADMIN_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Portfolio Admin — Sandesh Dahal</title>
  <style>
    :root { --bg:#faf6ef; --ink:#171a21; --blue:#0f3866; --red:#c84422; --green:#1b5139; --muted:#565d68; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family: system-ui, -apple-system, sans-serif; background:var(--bg); color:var(--ink); min-height:100vh; }
    header { background:var(--blue); color:#faf6ef; padding:18px 24px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; }
    header h1 { font-size:18px; letter-spacing:-0.01em; }
    .tabs button { background:rgba(255,255,255,.12); color:#fff; border:0; padding:7px 14px; border-radius:999px; font-size:12px; font-weight:600; cursor:pointer; margin-left:6px; }
    .tabs button.active { background:var(--red); }
    main { max-width:1100px; margin:0 auto; padding:24px; }
    .card { background:#fff; border:1px solid #171a2118; border-radius:14px; padding:18px; box-shadow:0 4px 16px rgba(15,56,102,.05); }
    .login { max-width:380px; margin:80px auto; text-align:center; }
    input { width:100%; padding:10px 12px; border-radius:10px; border:1px solid #cbd5e1; margin-top:12px; font-size:14px; }
    .btn { background:var(--blue); color:#fff; border:0; padding:10px 18px; border-radius:999px; font-size:13px; font-weight:600; cursor:pointer; margin-top:12px; }
    .btn-sm { background:#f2ebe0; color:var(--blue); border:0; padding:5px 10px; border-radius:8px; font-size:11px; font-weight:600; cursor:pointer; text-decoration:none; display:inline-block; }
    .btn-del { background:#fee2e2; color:#991b1b; }
    .kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:12px; margin-bottom:18px; }
    .kpi .label { font-size:11px; text-transform:uppercase; letter-spacing:.08em; color:var(--muted); font-weight:700; }
    .kpi .val { font-size:26px; font-weight:800; color:var(--blue); margin-top:4px; }
    .grid2 { display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:12px; margin-bottom:18px; }
    .bar-row { display:flex; justify-content:space-between; font-size:12px; padding:4px 0; border-bottom:1px solid #f1ece2; }
    .msg { margin-bottom:12px; }
    .msg-head { display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px; border-bottom:1px solid #f1ece2; padding-bottom:8px; margin-bottom:8px; }
    .tag { display:inline-block; background:#f2ebe0; color:var(--blue); padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; }
    .meta { font-size:11px; color:var(--muted); margin-top:8px; }
    table { width:100%; border-collapse:collapse; font-size:12px; }
    th, td { text-align:left; padding:8px 6px; border-bottom:1px solid #f1ece2; white-space:nowrap; }
    th { font-size:10px; text-transform:uppercase; color:var(--muted); letter-spacing:.06em; }
    .table-wrap { overflow-x:auto; }
    .err { color:#b91c1c; font-size:12px; margin-top:8px; }
    .hidden { display:none; }
  </style>
</head>
<body>
  <header>
    <h1>dahalsandesh.com.np — Admin</h1>
    <div class="tabs hidden" id="nav">
      <button id="t-inbox" class="active" onclick="showTab('inbox')">Contact Inbox</button>
      <button id="t-analytics" onclick="showTab('analytics')">Visitor Analytics</button>
      <button onclick="loadAll()">Refresh</button>
      <button onclick="logout()">Lock</button>
    </div>
  </header>
  <main>
    <div id="loginBox" class="card login">
      <h2 style="color:#0f3866;font-size:19px;">Admin Key Required</h2>
      <p style="font-size:12px;color:#565d68;margin-top:6px;">Stored only in this browser tab session.</p>
      <form onsubmit="event.preventDefault(); login();">
        <input id="keyInput" type="password" placeholder="Enter ADMIN_KEY" autocomplete="current-password" />
        <button class="btn" type="submit">Unlock Dashboard</button>
      </form>
      <div id="loginErr" class="err"></div>
    </div>

    <div id="app" class="hidden">
      <section id="sec-inbox"></section>
      <section id="sec-analytics" class="hidden"></section>
    </div>
  </main>
  <script>
    const getKey = () => sessionStorage.getItem('sd_admin_key') || '';
    const hdr = () => ({ Authorization: 'Bearer ' + getKey(), 'Content-Type': 'application/json' });
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const fmtTime = (s) => s ? new Date(s).toLocaleString() : '—';
    const fmtDur = (sec) => { sec = Math.round(sec || 0); return sec >= 60 ? Math.floor(sec/60)+'m '+(sec%60)+'s' : sec+'s'; };

    async function login() {
      const k = document.getElementById('keyInput').value.trim();
      if (!k) return;
      sessionStorage.setItem('sd_admin_key', k);
      document.getElementById('loginErr').textContent = '';
      const ok = await loadAll();
      if (!ok) {
        sessionStorage.removeItem('sd_admin_key');
        document.getElementById('loginErr').textContent = 'Invalid ADMIN_KEY.';
      }
    }
    function logout() {
      sessionStorage.removeItem('sd_admin_key');
      location.reload();
    }
    function showTab(name) {
      document.getElementById('sec-inbox').classList.toggle('hidden', name !== 'inbox');
      document.getElementById('sec-analytics').classList.toggle('hidden', name !== 'analytics');
      document.getElementById('t-inbox').classList.toggle('active', name === 'inbox');
      document.getElementById('t-analytics').classList.toggle('active', name === 'analytics');
    }
    async function delMsg(key) {
      if (!confirm('Delete this inquiry?')) return;
      await fetch('/api/admin/inquiries?key=' + encodeURIComponent(key), { method: 'DELETE', headers: hdr() });
      loadAll();
    }
    function topList(obj, title) {
      const rows = Object.entries(obj || {}).sort((a,b) => b[1]-a[1]).slice(0,8);
      return '<div class="card"><div style="font-size:12px;font-weight:700;color:#0f3866;margin-bottom:8px;">'+esc(title)+'</div>' +
        (rows.length ? rows.map(([k,v]) => '<div class="bar-row"><span>'+esc(k)+'</span><strong>'+v+'</strong></div>').join('') : '<div style="font-size:12px;color:#565d68;">No data yet</div>') +
        '</div>';
    }
    async function loadAll() {
      const [inqRes, anaRes] = await Promise.all([
        fetch('/api/admin/inquiries', { headers: hdr() }),
        fetch('/api/admin/analytics', { headers: hdr() }),
      ]);
      if (inqRes.status === 401 || anaRes.status === 401) return false;
      const inq = await inqRes.json();
      const ana = await anaRes.json();

      document.getElementById('loginBox').classList.add('hidden');
      document.getElementById('app').classList.remove('hidden');
      document.getElementById('nav').classList.remove('hidden');

      const inboxEl = document.getElementById('sec-inbox');
      const msgs = inq.inquiries || [];
      inboxEl.innerHTML = msgs.length ? msgs.map((m) => {
        const wa = m.phone ? '<a class="btn-sm" target="_blank" href="https://wa.me/'+esc(m.phone.replace(/[^0-9]/g,''))+'">WhatsApp</a> ' : '';
        const ctx = m.visit ? (' · Referrer: '+esc(m.visit.referrer)+' · Time: '+fmtDur(m.visit.timeSpentSec)+' · Sections: '+esc((m.visit.sections||[]).join(', ')||'top')) : '';
        return '<div class="card msg"><div class="msg-head"><div><strong>'+esc(m.name)+'</strong> <span class="tag">'+esc(m.topic)+'</span><div style="font-size:12px;color:#565d68;margin-top:2px;">'+esc(m.email)+(m.phone ? ' · '+esc(m.phone) : '')+'</div></div><div><a class="btn-sm" href="mailto:'+esc(m.email)+'?subject=Re:%20'+encodeURIComponent(m.topic)+'">Reply</a> '+wa+'<button class="btn-sm btn-del" onclick="delMsg('+JSON.stringify(m._key).replace(/"/g,'&quot;')+')">Delete</button></div></div><p style="font-size:13px;line-height:1.55;white-space:pre-wrap;">'+esc(m.message)+'</p><div class="meta">'+esc(fmtTime(m.createdAt))+' · '+esc(m.city||'')+' '+esc(m.country||'')+' ('+esc(m.colo||'')+')'+ctx+'</div></div>';
      }).join('') : '<div class="card" style="text-align:center;color:#565d68;padding:36px;">No contact messages yet.</div>';

      const s = ana.summary || {};
      const visits = ana.visits || [];
      document.getElementById('sec-analytics').innerHTML =
        '<div class="kpis">' +
          '<div class="card kpi"><div class="label">Total Visits</div><div class="val">'+(s.totalVisits||0)+'</div></div>' +
          '<div class="card kpi"><div class="label">Countries</div><div class="val">'+(s.uniqueCountries||0)+'</div></div>' +
          '<div class="card kpi"><div class="label">Avg Time Spent</div><div class="val">'+fmtDur(s.avgTimeSec)+'</div></div>' +
          '<div class="card kpi"><div class="label">Avg Scroll Depth</div><div class="val">'+(s.avgScrollPct||0)+'%</div></div>' +
        '</div>' +
        '<div class="grid2">' +
          topList(s.byCountry, 'Top Countries') +
          topList(s.byReferrer, 'Traffic Sources') +
          topList(s.byDevice, 'Devices') +
          topList(s.bySection, 'Sections Viewed') +
        '</div>' +
        '<div class="card table-wrap"><div style="font-size:12px;font-weight:700;color:#0f3866;margin-bottom:8px;">Recent Visitors ('+visits.length+')</div><table><thead><tr><th>When</th><th>Location</th><th>Referrer</th><th>Device</th><th>Time</th><th>Scroll</th><th>Sections</th></tr></thead><tbody>' +
        (visits.length ? visits.map((v) => '<tr><td>'+esc(fmtTime(v.createdAt))+'</td><td>'+esc([v.city,v.country].filter(Boolean).join(', ')||'Unknown')+'</td><td>'+esc(v.referrer||'Direct')+'</td><td>'+esc([v.device,v.os,v.browser].filter(Boolean).join(' · '))+'</td><td>'+fmtDur(v.timeSpentSec)+'</td><td>'+(v.maxScrollPct||0)+'%</td><td>'+esc((v.sections||[]).join(', ')||'—')+'</td></tr>').join('') : '<tr><td colspan="7" style="color:#565d68;">No visits recorded yet.</td></tr>') +
        '</tbody></table></div>';
      return true;
    }
    if (getKey()) loadAll();
  </script>
</body>
</html>`;

function escHtml(str = '') {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function buildEmailHtml({ eyebrow = '', heading = '', bodyHtml = '', ctaHtml = '', footerNote = '' }) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background:#f4efe6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#171a21;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4efe6;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5ddd0;box-shadow:0 8px 28px rgba(15,56,102,0.08);">
          <tr>
            <td style="background:#0f3866;padding:22px 28px;border-bottom:4px solid #c84422;">
              <div style="font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;color:#faf6ef;letter-spacing:-0.01em;">
                Sandesh Dahal
              </div>
              <div style="font-size:11px;color:#cbd5e1;margin-top:3px;letter-spacing:0.06em;text-transform:uppercase;">
                Software Engineer &amp; Systems Architect · Kathmandu
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              ${eyebrow ? `<div style="font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#c84422;margin-bottom:6px;">${escHtml(eyebrow)}</div>` : ''}
              ${heading ? `<h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;color:#0f3866;">${escHtml(heading)}</h1>` : ''}
              <div style="font-size:14.5px;line-height:1.65;color:#2c333f;">
                ${bodyHtml}
              </div>
              ${ctaHtml ? `<div style="margin-top:24px;">${ctaHtml}</div>` : ''}
            </td>
          </tr>
          <tr>
            <td style="background:#faf6ef;padding:18px 28px;border-top:1px solid #ebe4d8;font-size:12px;line-height:1.6;color:#5c626d;">
              ${footerNote ? `<div style="margin-bottom:8px;">${footerNote}</div>` : ''}
              <a href="https://dahalsandesh.com.np" style="color:#0f3866;text-decoration:none;font-weight:600;">dahalsandesh.com.np</a>
              &nbsp;·&nbsp;
              <a href="mailto:hello@dahalsandesh.com.np" style="color:#0f3866;text-decoration:none;">hello@dahalsandesh.com.np</a>
              &nbsp;·&nbsp;
              <a href="https://github.com/dahalsandesh" style="color:#5c626d;text-decoration:none;">GitHub</a>
              &nbsp;·&nbsp;
              <a href="https://linkedin.com/in/sandesh-dahal-56b910255/" style="color:#5c626d;text-decoration:none;">LinkedIn</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function textToEmailHtml(rawText = '') {
  const parts = String(rawText).split(/\n--\n/);
  const main = escHtml(parts[0] || '').replace(/\n/g, '<br />');
  const sig = parts[1]
    ? `<div style="margin-top:22px;padding-top:14px;border-top:1px solid #ebe4d8;font-size:12.5px;line-height:1.6;color:#5c626d;">${
        escHtml(parts.slice(1).join('\n--\n'))
          .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#0f3866;text-decoration:none;">$1</a>')
          .replace(/([a-zA-Z0-9._%+-]+@dahalsandesh\.com\.np)/g, '<a href="mailto:$1" style="color:#0f3866;text-decoration:none;">$1</a>')
          .replace(/\n/g, '<br />')
      }</div>`
    : '';
  return `<div>${main}</div>${sig}`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    // Built-in private admin UI (HTML)
    if ((path === '/admin' || path === '/admin.html') && request.method === 'GET') {
      return new Response(ADMIN_HTML, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    const headers = corsHeaders(request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    // 1. Health & edge metadata
    if (path === '/api/health' && request.method === 'GET') {
      return json(
        {
          ok: true,
          service: 'dahalsandesh-portfolio-api',
          colo: request.cf?.colo || 'EDGE',
          country: request.cf?.country || 'unknown',
          kvBound: Boolean(env.PORTFOLIO_KV),
          adminConfigured: Boolean(env.ADMIN_KEY),
          autoReplyConfigured: Boolean(env.RESEND_API_KEY && env.AUTO_REPLY_FROM),
          ts: new Date().toISOString(),
        },
        200,
        headers,
      );
    }

    // 2. First-party privacy-friendly visitor analytics (2 KV writes max per visit)
    if (path === '/api/analytics/visit' && request.method === 'POST') {
      let body = {};
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: 'Invalid JSON' }, 400, headers);
      }
      const sid = String(body.sessionId || crypto.randomUUID()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
      const ua = parseUA(request.headers.get('User-Agent') || '');
      const createdAt = new Date().toISOString();
      const visit = {
        sid,
        createdAt,
        lastSeenAt: createdAt,
        country: request.cf?.country || 'Unknown',
        city: request.cf?.city || '',
        region: request.cf?.region || '',
        timezone: request.cf?.timezone || String(body.tz || '').slice(0, 40),
        colo: request.cf?.colo || 'EDGE',
        referrer: cleanRef(String(body.referrer || '')),
        path: String(body.path || '/').slice(0, 80),
        ...ua,
        timeSpentSec: 0,
        maxScrollPct: 0,
        sections: [],
      };
      if (env.PORTFOLIO_KV) {
        const key = `visit:${createdAt}:${sid}`;
        await env.PORTFOLIO_KV.put(key, JSON.stringify(visit), { expirationTtl: 60 * 60 * 24 * 90 });
        await env.PORTFOLIO_KV.put(`vmap:${sid}`, key, { expirationTtl: 60 * 60 * 24 * 2 });
      }
      return json({ ok: true, sid }, 200, headers);
    }

    if (path === '/api/analytics/pulse' && request.method === 'POST') {
      let body = {};
      try {
        body = await request.json();
      } catch {
        return json({ ok: false }, 400, headers);
      }
      const sid = String(body.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
      if (!sid || !env.PORTFOLIO_KV) return json({ ok: true }, 200, headers);
      const visitKey = await env.PORTFOLIO_KV.get(`vmap:${sid}`);
      if (!visitKey) return json({ ok: true }, 200, headers);
      const raw = await env.PORTFOLIO_KV.get(visitKey);
      if (!raw) return json({ ok: true }, 200, headers);
      try {
        const v = JSON.parse(raw);
        v.timeSpentSec = Math.max(v.timeSpentSec || 0, Math.min(3600, Math.round(Number(body.timeSpentSec) || 0)));
        v.maxScrollPct = Math.max(v.maxScrollPct || 0, Math.min(100, Math.round(Number(body.maxScrollPct) || 0)));
        if (Array.isArray(body.sections)) {
          const merged = new Set([...(v.sections || []), ...body.sections.map((s) => String(s).slice(0, 24)).slice(0, 12)]);
          v.sections = [...merged];
        }
        v.lastSeenAt = new Date().toISOString();
        await env.PORTFOLIO_KV.put(visitKey, JSON.stringify(v), { expirationTtl: 60 * 60 * 24 * 90 });
      } catch { /* ignore */ }
      return json({ ok: true }, 200, headers);
    }

    // Track lightweight conversion events (e.g. direct Resume PDF downloads)
    if (path === '/api/analytics/event' && request.method === 'POST') {
      let body = {};
      try { body = await request.json(); } catch { return json({ ok: false }, 400, headers); }
      const type = String(body.type || '');
      if (type === 'resume_download' && env.PORTFOLIO_KV) {
        const count = Number((await env.PORTFOLIO_KV.get('stats:resume_downloads')) || 0) + 1;
        await env.PORTFOLIO_KV.put('stats:resume_downloads', String(count));
        const sid = String(body.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
        if (sid) {
          const visitKey = await env.PORTFOLIO_KV.get(`vmap:${sid}`);
          if (visitKey) {
            const raw = await env.PORTFOLIO_KV.get(visitKey);
            if (raw) {
              try {
                const v = JSON.parse(raw);
                v.resumeDownloaded = true;
                await env.PORTFOLIO_KV.put(visitKey, JSON.stringify(v), { expirationTtl: 60 * 60 * 24 * 90 });
              } catch { /* ignore */ }
            }
          }
        }
      }
      return json({ ok: true }, 200, headers);
    }

    // 3. Visitor greeting stats (global waves counter)
    if (path === '/api/stats' && request.method === 'GET') {
      const waves = Number((env.PORTFOLIO_KV && (await env.PORTFOLIO_KV.get('stats:waves'))) || 0);
      return json({ ok: true, waves, colo: request.cf?.colo || 'EDGE' }, 200, headers);
    }

    if (path === '/api/stats/wave' && request.method === 'POST') {
      const waves = Number((env.PORTFOLIO_KV && (await env.PORTFOLIO_KV.get('stats:waves'))) || 0) + 1;
      if (env.PORTFOLIO_KV) {
        await env.PORTFOLIO_KV.put('stats:waves', String(waves));
      }
      return json({ ok: true, waves }, 200, headers);
    }

    // 4. Global Beat Sandesh (AI) scoreboard
    if (path === '/api/duel' && request.method === 'GET') {
      const stats = await readJsonKV(env, 'duel:stats', DEFAULT_DUEL);
      return json({ ok: true, ...stats, visitorWins: 0 }, 200, headers);
    }

    if (path === '/api/duel' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: 'Invalid JSON payload.' }, 400, headers);
      }

      const mode = String(body.mode || '').toLowerCase();
      const result = String(body.result || '').toLowerCase();
      const stats = await readJsonKV(env, 'duel:stats', DEFAULT_DUEL);

      if (mode === 'minimax') {
        if (result === 'visitor_win') {
          return json(
            {
              ok: false,
              error: 'Integrity check failed: optimal Minimax cannot lose. Visitor wins stay locked at 0.',
              ...stats,
              visitorWins: 0,
            },
            403,
            headers,
          );
        }
        if (result === 'sandesh_win') stats.sandeshWins += 1;
        else if (result === 'draw') stats.draws += 1;
        else return json({ ok: false, error: 'Invalid minimax result.' }, 400, headers);
      } else if (mode === 'dash') {
        const score = Math.max(0, Math.min(999, Math.floor(Number(body.score) || 0)));
        stats.dashRuns += 1;
        if (score > stats.dashBest) stats.dashBest = score;
      } else {
        return json({ ok: false, error: 'Unknown duel mode.' }, 400, headers);
      }

      stats.visitorWins = 0;
      if (env.PORTFOLIO_KV) {
        await env.PORTFOLIO_KV.put('duel:stats', JSON.stringify(stats));
      }
      return json({ ok: true, ...stats }, 200, headers);
    }

    // 5. Contact form (links visitor session + honeypot + rate guard + KV + webhook + auto-reply ready)
    if (path === '/api/contact' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: 'Invalid JSON payload.' }, 400, headers);
      }

      if (body.website) {
        return json({ ok: true, stored: false }, 200, headers);
      }

      const name = String(body.name || '').trim().slice(0, 100);
      const email = String(body.email || '').trim().slice(0, 160);
      const phone = String(body.phone || '').trim().slice(0, 40);
      const topic = String(body.topic || 'General Inquiry').trim().slice(0, 80);
      const message = String(body.message || '').trim().slice(0, 2000);
      const sid = String(body.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);

      if (!name) {
        return json({ ok: false, error: 'Please include your name.' }, 400, headers);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ ok: false, error: 'Please enter a valid email address.' }, 400, headers);
      }
      if (message.length < 3) {
        return json({ ok: false, error: 'Please write a short message (at least 3 characters).' }, 400, headers);
      }

      const ip = request.headers.get('CF-Connecting-IP') || 'anon';
      const rlKey = `rl:${ip}`;
      if (env.PORTFOLIO_KV) {
        const count = Number((await env.PORTFOLIO_KV.get(rlKey)) || 0);
        if (count >= 3) {
          return json({ ok: false, error: 'Too many messages sent recently. Please try again later or email directly.' }, 429, headers);
        }
        await env.PORTFOLIO_KV.put(rlKey, String(count + 1), { expirationTtl: 3600 });
      }

      // Attach visitor context if sessionId is known
      let visitCtx = null;
      if (sid && env.PORTFOLIO_KV) {
        const vKey = await env.PORTFOLIO_KV.get(`vmap:${sid}`);
        if (vKey) {
          const vRaw = await env.PORTFOLIO_KV.get(vKey);
          if (vRaw) {
            try {
              const v = JSON.parse(vRaw);
              visitCtx = {
                referrer: v.referrer,
                timeSpentSec: v.timeSpentSec,
                maxScrollPct: v.maxScrollPct,
                sections: v.sections,
                device: v.device,
              };
            } catch { /* ignore */ }
          }
        }
      }

      const entry = {
        id: crypto.randomUUID(),
        name,
        email,
        ...(phone ? { phone } : {}),
        topic,
        message,
        country: request.cf?.country || 'unknown',
        city: request.cf?.city || '',
        colo: request.cf?.colo || 'EDGE',
        ...(visitCtx ? { visit: visitCtx } : {}),
        createdAt: new Date().toISOString(),
      };

      if (env.PORTFOLIO_KV) {
        await env.PORTFOLIO_KV.put(`msg:${entry.createdAt}:${entry.id}`, JSON.stringify(entry), {
          expirationTtl: 60 * 60 * 24 * 180,
        });
      }

      if (env.WEBHOOK_URL) {
        await fetch(env.WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: `New portfolio inquiry from **${name}** (${email}${phone ? ` · ${phone}` : ''}) [${[entry.city, entry.country].filter(Boolean).join(', ')}] — *${topic}*\n${message}`,
          }),
        }).catch(() => null);
      }

      // Resend email pipeline: instant notification to Sandesh + warm auto-reply to visitor
      if (env.RESEND_API_KEY && env.AUTO_REPLY_FROM) {
        const resendHeaders = {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        };
        const loc = [entry.city, entry.country].filter(Boolean).join(', ') || 'Unknown';
        const ctxLine = visitCtx
          ? `\nVisitor context: Ref=${visitCtx.referrer || 'Direct'} · Time=${visitCtx.timeSpentSec || 0}s · Scroll=${visitCtx.maxScrollPct || 0}% · Sections=${(visitCtx.sections || []).join(', ') || 'top'} · Device=${visitCtx.device || 'unknown'}`
          : '';
        const firstName = name.split(/\s+/)[0] || name;

        const ownerRows = [
          ['From', `${escHtml(name)} &lt;<a href="mailto:${escHtml(email)}" style="color:#0f3866;text-decoration:none;">${escHtml(email)}</a>&gt;`],
          ...(phone ? [['WhatsApp / Mobile', `<a href="https://wa.me/${escHtml(phone.replace(/[^0-9]/g, ''))}" style="color:#1b5139;text-decoration:none;font-weight:600;">${escHtml(phone)}</a>`]] : []),
          ['Topic', escHtml(topic)],
          ['Location', `${escHtml(loc)} (${escHtml(entry.colo)})`],
          ...(visitCtx ? [['Journey', `Ref: ${escHtml(visitCtx.referrer || 'Direct')} · ${Number(visitCtx.timeSpentSec) || 0}s · ${Number(visitCtx.maxScrollPct) || 0}% scroll · ${escHtml((visitCtx.sections || []).join(', ') || 'top')}`]] : []),
        ];
        const ownerHtml = buildEmailHtml({
          eyebrow: 'New Portfolio Inquiry',
          heading: `${topic} — ${name}`,
          bodyHtml: `
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;border-collapse:collapse;margin-bottom:18px;">
              ${ownerRows.map(([k, v]) => `<tr><td style="padding:5px 10px 5px 0;color:#5c626d;font-weight:600;width:130px;vertical-align:top;">${k}</td><td style="padding:5px 0;color:#171a21;">${v}</td></tr>`).join('')}
            </table>
            <div style="background:#faf6ef;border-left:3px solid #c84422;border-radius:0 10px 10px 0;padding:14px 16px;font-size:14px;line-height:1.6;color:#171a21;white-space:pre-wrap;">${escHtml(message)}</div>
          `,
          ctaHtml: `
            <a href="https://dahalsandesh.com.np/#admin" style="display:inline-block;background:#0f3866;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 20px;border-radius:999px;margin-right:8px;">Reply from hello@ (#admin)</a>
            ${phone ? `<a href="https://wa.me/${escHtml(phone.replace(/[^0-9]/g, ''))}" style="display:inline-block;background:#1b5139;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;border-radius:999px;">WhatsApp</a>` : ''}
          `,
          footerNote: 'Tip: Clicking Reply in Gmail answers the visitor directly.',
        });

        const visitorHtml = `<!doctype html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background:#f4efe6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#171a21;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4efe6;padding:32px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e5ddd0;box-shadow:0 10px 30px rgba(15,56,102,0.08);">
          <tr>
            <td style="padding:0;background:#0f3866;border-bottom:3px solid #c84422;">
              <img src="https://dahalsandesh.com.np/assets/images/contact-kathmandu.jpg" alt="Kathmandu twilight illustration" width="480" style="display:block;width:100%;height:132px;object-fit:cover;object-position:center 60%;border:0;" />
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:30px 28px 26px;text-align:center;">
              <div style="display:inline-block;background:#f2ebe0;color:#0f3866;font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:4px 10px;border-radius:999px;margin-bottom:14px;">
                Auto-Reply · Received
              </div>
              <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;color:#0f3866;">
                Got your message, ${escHtml(firstName)}.
              </h1>
              <p style="margin:10px auto 0;font-size:14.5px;line-height:1.55;color:#464c56;max-width:340px;">
                Thanks for reaching out. I’ll reply personally within <strong>24 hours</strong>.
              </p>
              <p style="margin:18px 0 0;font-size:12px;color:#5c626d;">
                <a href="https://dahalsandesh.com.np" style="color:#0f3866;text-decoration:underline;font-weight:600;">Visit portfolio</a>
                &nbsp;·&nbsp;
                <a href="https://dahalsandesh.com.np/assets/Resume_Sandesh_Dahal.pdf" style="color:#0f3866;text-decoration:underline;font-weight:600;">Download resume (PDF)</a>
              </p>
              <p style="margin:12px 0 0;font-size:11px;line-height:1.5;color:#7a828e;">
                Topic: ${escHtml(topic)} · Automated confirmation — feel free to reply directly to add details.
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="background:#faf6ef;padding:14px 20px;border-top:1px solid #ebe4d8;font-size:11px;color:#6b7280;">
              <strong style="color:#0f3866;">Sandesh Dahal</strong> · Kathmandu, Nepal<br />
              <a href="mailto:hello@dahalsandesh.com.np" style="color:#5c626d;text-decoration:none;">hello@dahalsandesh.com.np</a>
              &nbsp;·&nbsp;
              <a href="https://github.com/dahalsandesh" style="color:#5c626d;text-decoration:none;">GitHub</a>
              &nbsp;·&nbsp;
              <a href="https://linkedin.com/in/sandesh-dahal-56b910255/" style="color:#5c626d;text-decoration:none;">LinkedIn</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        await Promise.all([
          // 1) Branded HTML + text alert to Sandesh
          fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: resendHeaders,
            body: JSON.stringify({
              from: env.AUTO_REPLY_FROM,
              to: ['hello@dahalsandesh.com.np'],
              reply_to: email,
              subject: `[Portfolio] ${topic} — ${name}`,
              text: `New inquiry from dahalsandesh.com.np\n\nName: ${name}\nEmail: ${email}${phone ? `\nWhatsApp / Mobile: ${phone}` : ''}\nTopic: ${topic}\nLocation: ${loc} (${entry.colo})${ctxLine}\n\nMessage:\n${message}`,
              html: ownerHtml,
            }),
          }).catch(() => null),
          // 2) Branded HTML + text auto-reply to visitor
          fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: resendHeaders,
            body: JSON.stringify({
              from: env.AUTO_REPLY_FROM,
              to: [email],
              reply_to: 'hello@dahalsandesh.com.np',
              subject: `Got your message, ${firstName}`,
              text: `Hi ${firstName},\n\nGot your message (${topic}). I’ll reply personally within 24 hours.\n\nThis is an automated confirmation — feel free to reply directly to add details.\n\n— Sandesh Dahal\nhttps://dahalsandesh.com.np`,
              html: visitorHtml,
            }),
          }).catch(() => null),
        ]);
      }

      return json({ ok: true, id: entry.id, stored: Boolean(env.PORTFOLIO_KV) }, 201, headers);
    }

    // 6. Admin Auth + Private Admin APIs (Email/Password + TOTP Authenticator + signed 8h JWT)
    if (path === '/api/admin/status' && request.method === 'GET') {
      const cfg = await readJsonKV(env, 'auth:admin', null);
      return json({ ok: true, configured: Boolean(cfg?.email && cfg?.hash), totpEnabled: Boolean(cfg?.totpEnabled) }, 200, headers);
    }

    if (path === '/api/admin/setup' && request.method === 'POST') {
      const existing = await readJsonKV(env, 'auth:admin', null);
      if (existing?.email && existing?.hash) {
        return json({ ok: false, error: 'Admin account already configured.' }, 409, headers);
      }
      let body = {};
      try { body = await request.json(); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400, headers); }
      // Requires the one-time setup token (ADMIN_KEY) so random visitors cannot claim the admin account!
      if (!env.ADMIN_KEY || !safeEqual(String(body.setupKey || '').trim(), env.ADMIN_KEY)) {
        return json({ ok: false, error: 'Invalid one-time setup key.' }, 403, headers);
      }
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!email.includes('@') || password.length < 8) {
        return json({ ok: false, error: 'Use a valid email and a password of at least 8 characters.' }, 400, headers);
      }
      const { hash, salt } = await hashPassword(password);
      const totpSecret = randomBase32(20);
      await env.PORTFOLIO_KV.put('auth:admin', JSON.stringify({
        email,
        hash,
        salt,
        totpSecret,
        totpEnabled: false,
        createdAt: new Date().toISOString(),
      }));
      const session = await signSession({ email, role: 'admin', exp: Date.now() + 8 * 3600 * 1000 }, env);
      const otpauth = `otpauth://totp/${encodeURIComponent('Sandesh Portfolio')}:${encodeURIComponent(email)}?secret=${totpSecret}&issuer=${encodeURIComponent('Sandesh Portfolio')}`;
      return json({ ok: true, token: session, email, totpEnabled: false, totpSecret, otpauth }, 201, headers);
    }

    if (path === '/api/admin/login' && request.method === 'POST') {
      const ip = request.headers.get('CF-Connecting-IP') || 'anon';
      const rlKey = `auth_rl:${ip}`;
      if (env.PORTFOLIO_KV) {
        const tries = Number((await env.PORTFOLIO_KV.get(rlKey)) || 0);
        if (tries >= 5) {
          return json({ ok: false, error: 'Too many failed attempts. Wait 15 minutes and try again.' }, 429, headers);
        }
      }
      let body = {};
      try { body = await request.json(); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400, headers); }
      const cfg = await readJsonKV(env, 'auth:admin', null);
      if (!cfg?.email || !cfg?.hash) {
        return json({ ok: false, error: 'Admin account not set up yet.' }, 400, headers);
      }
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const { hash } = await hashPassword(password, cfg.salt);
      const passOk = safeEqual(email, cfg.email) && safeEqual(hash, cfg.hash);
      const totpOk = !cfg.totpEnabled || (await verifyTotp(cfg.totpSecret, body.totp));
      if (!passOk || !totpOk) {
        if (env.PORTFOLIO_KV) {
          const tries = Number((await env.PORTFOLIO_KV.get(rlKey)) || 0);
          await env.PORTFOLIO_KV.put(rlKey, String(tries + 1), { expirationTtl: 900 });
        }
        if (passOk && !totpOk) {
          return json({ ok: false, error: 'Invalid 6-digit authenticator code.', needTotp: true }, 401, headers);
        }
        return json({ ok: false, error: 'Invalid email or password.' }, 401, headers);
      }
      if (env.PORTFOLIO_KV) await env.PORTFOLIO_KV.delete(rlKey);
      const session = await signSession({ email: cfg.email, role: 'admin', exp: Date.now() + 8 * 3600 * 1000 }, env);
      return json({ ok: true, token: session, email: cfg.email, totpEnabled: Boolean(cfg.totpEnabled) }, 200, headers);
    }

    if (path.startsWith('/api/admin/')) {
      const session = await getAuthSession(request, env);
      if (!session) {
        return json({ ok: false, error: 'Unauthorized' }, 401, headers);
      }

      if (path === '/api/admin/totp' && request.method === 'GET') {
        const cfg = await readJsonKV(env, 'auth:admin', null);
        if (!cfg) return json({ ok: false, error: 'Not configured' }, 400, headers);
        const secret = cfg.totpSecret || randomBase32(20);
        if (!cfg.totpSecret && env.PORTFOLIO_KV) {
          cfg.totpSecret = secret;
          await env.PORTFOLIO_KV.put('auth:admin', JSON.stringify(cfg));
        }
        const otpauth = `otpauth://totp/${encodeURIComponent('Sandesh Portfolio')}:${encodeURIComponent(cfg.email)}?secret=${secret}&issuer=${encodeURIComponent('Sandesh Portfolio')}`;
        return json({ ok: true, email: cfg.email, totpEnabled: Boolean(cfg.totpEnabled), totpSecret: cfg.totpEnabled ? '' : secret, otpauth: cfg.totpEnabled ? '' : otpauth }, 200, headers);
      }

      if (path === '/api/admin/totp/enable' && request.method === 'POST') {
        let body = {};
        try { body = await request.json(); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400, headers); }
        const cfg = await readJsonKV(env, 'auth:admin', null);
        if (!cfg?.totpSecret) return json({ ok: false, error: 'No TOTP secret generated.' }, 400, headers);
        const valid = await verifyTotp(cfg.totpSecret, body.code);
        if (!valid) return json({ ok: false, error: 'Code did not match — check your device time and try again.' }, 400, headers);
        cfg.totpEnabled = true;
        await env.PORTFOLIO_KV.put('auth:admin', JSON.stringify(cfg));
        return json({ ok: true, totpEnabled: true }, 200, headers);
      }

      if (path === '/api/admin/inquiries' && request.method === 'GET') {
        const inquiries = await listPrefixJson(env, 'msg:', 100);
        return json({ ok: true, count: inquiries.length, inquiries }, 200, headers);
      }

      if (path === '/api/admin/inquiries' && request.method === 'DELETE') {
        const key = url.searchParams.get('key') || '';
        if (!key.startsWith('msg:')) return json({ ok: false, error: 'Invalid key' }, 400, headers);
        await env.PORTFOLIO_KV.delete(key);
        return json({ ok: true, deleted: key }, 200, headers);
      }

      // Send email or reply directly as hello@dahalsandesh.com.np via Resend
      if (path === '/api/admin/send-email' && request.method === 'POST') {
        if (!env.RESEND_API_KEY || !env.AUTO_REPLY_FROM) {
          return json({ ok: false, error: 'Resend secrets not configured on Worker.' }, 500, headers);
        }
        let body = {};
        try { body = await request.json(); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400, headers); }
        const to = String(body.to || '').trim();
        const subject = String(body.subject || '').trim().slice(0, 180);
        const text = String(body.text || '').trim().slice(0, 6000);
        const bccSelf = Boolean(body.bccSelf);
        const inquiryKey = String(body.inquiryKey || '');

        if (!to.includes('@') || !subject || !text) {
          return json({ ok: false, error: 'Recipient email, subject, and message are required.' }, 400, headers);
        }

        const html = buildEmailHtml({
          eyebrow: inquiryKey ? 'Reply' : 'Message',
          heading: subject,
          bodyHtml: textToEmailHtml(text),
        });

        const payload = {
          from: env.AUTO_REPLY_FROM,
          to: [to],
          reply_to: 'hello@dahalsandesh.com.np',
          subject,
          text,
          html,
          ...(bccSelf && to.toLowerCase() !== 'hello@dahalsandesh.com.np' ? { bcc: ['hello@dahalsandesh.com.np'] } : {}),
        };

        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) {
          return json({ ok: false, error: out.message || `Resend returned HTTP ${res.status}` }, 502, headers);
        }

        // Persist reply history on the inquiry record inside KV
        const sentAt = new Date().toISOString();
        if (inquiryKey && inquiryKey.startsWith('msg:') && env.PORTFOLIO_KV) {
          const raw = await env.PORTFOLIO_KV.get(inquiryKey);
          if (raw) {
            try {
              const record = JSON.parse(raw);
              record.replies = [...(record.replies || []), { id: out.id || crypto.randomUUID(), to, subject, text, sentAt }];
              record.repliedAt = sentAt;
              await env.PORTFOLIO_KV.put(inquiryKey, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 180 });
            } catch { /* ignore */ }
          }
        }

        return json({ ok: true, id: out.id || null, sentAt }, 200, headers);
      }

      if (path === '/api/admin/analytics' && request.method === 'GET') {
        const visits = await listPrefixJson(env, 'visit:', 100);
        const byCountry = {};
        const byReferrer = {};
        const byDevice = {};
        const bySection = {};
        let totalTime = 0;
        let engagedCount = 0;
        let totalScroll = 0;
        let scrollCount = 0;

        for (const v of visits) {
          const c = v.country || 'Unknown';
          byCountry[c] = (byCountry[c] || 0) + 1;
          const r = v.referrer || 'Direct';
          byReferrer[r] = (byReferrer[r] || 0) + 1;
          const d = v.device || 'unknown';
          byDevice[d] = (byDevice[d] || 0) + 1;
          const t = Number(v.timeSpentSec) || 0;
          if (t > 0) {
            totalTime += t;
            engagedCount += 1;
          }
          const sc = Number(v.maxScrollPct) || 0;
          if (sc > 0) {
            totalScroll += sc;
            scrollCount += 1;
          }
          for (const sec of v.sections || []) {
            bySection[sec] = (bySection[sec] || 0) + 1;
          }
        }

        const resumeDownloads = Number((env.PORTFOLIO_KV && (await env.PORTFOLIO_KV.get('stats:resume_downloads'))) || 0);
        return json(
          {
            ok: true,
            summary: {
              totalVisits: visits.length,
              engagedVisits: engagedCount,
              uniqueCountries: Object.keys(byCountry).length,
              avgTimeSec: engagedCount ? Math.round(totalTime / engagedCount) : 0,
              avgScrollPct: scrollCount ? Math.round(totalScroll / scrollCount) : 0,
              resumeDownloads,
              byCountry,
              byReferrer,
              byDevice,
              bySection,
            },
            visits: visits.slice(0, 60),
          },
          200,
          headers,
        );
      }
    }

    return json({ ok: false, error: 'Not found' }, 404, headers);
  },
};
