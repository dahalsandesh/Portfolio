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

function isAuthorized(request, env) {
  if (!env.ADMIN_KEY) return false;
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  return safeEqual(token, env.ADMIN_KEY);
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

      if (!name || !email.includes('@') || message.length < 10) {
        return json(
          { ok: false, error: 'Please include your name, a valid email, and a short message (10+ chars).' },
          400,
          headers,
        );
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

      // Auto-reply hook (activates automatically once RESEND_API_KEY & AUTO_REPLY_FROM secrets are set)
      if (env.RESEND_API_KEY && env.AUTO_REPLY_FROM) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: env.AUTO_REPLY_FROM,
            to: [email],
            subject: `Thanks for reaching out, ${name}`,
            text: `Hi ${name},\n\nThanks for your message regarding "${topic}". I've received it and typically reply within 24 hours.\n\nBest regards,\nSandesh Dahal\nhttps://dahalsandesh.com.np`,
          }),
        }).catch(() => null);
      }

      return json({ ok: true, id: entry.id, stored: Boolean(env.PORTFOLIO_KV) }, 201, headers);
    }

    // 6. Private Admin APIs (Bearer ADMIN_KEY required)
    if (path.startsWith('/api/admin/')) {
      if (!isAuthorized(request, env)) {
        return json({ ok: false, error: 'Unauthorized' }, 401, headers);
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

      if (path === '/api/admin/analytics' && request.method === 'GET') {
        const visits = await listPrefixJson(env, 'visit:', 100);
        const byCountry = {};
        const byReferrer = {};
        const byDevice = {};
        const bySection = {};
        let totalTime = 0;
        let totalScroll = 0;

        for (const v of visits) {
          const c = v.country || 'Unknown';
          byCountry[c] = (byCountry[c] || 0) + 1;
          const r = v.referrer || 'Direct';
          byReferrer[r] = (byReferrer[r] || 0) + 1;
          const d = v.device || 'unknown';
          byDevice[d] = (byDevice[d] || 0) + 1;
          totalTime += Number(v.timeSpentSec) || 0;
          totalScroll += Number(v.maxScrollPct) || 0;
          for (const sec of v.sections || []) {
            bySection[sec] = (bySection[sec] || 0) + 1;
          }
        }

        return json(
          {
            ok: true,
            summary: {
              totalVisits: visits.length,
              uniqueCountries: Object.keys(byCountry).length,
              avgTimeSec: visits.length ? Math.round(totalTime / visits.length) : 0,
              avgScrollPct: visits.length ? Math.round(totalScroll / visits.length) : 0,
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
