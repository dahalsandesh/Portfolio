/**
 * Cloudflare Worker edge backend for dahalsandesh.com.np
 * - Free tier: 100k req/day, zero cold starts, global edge PoPs.
 * - Storage: free KV namespace `PORTFOLIO_KV` (inquiries, waves, duel stats).
 * - Optional secret: `WEBHOOK_URL` (Discord/Slack/Telegram instant alert on contact).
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
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers });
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

export default {
  async fetch(request, env) {
    const headers = corsHeaders(request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    // 1. Health & edge metadata
    if (path === '/api/health' && request.method === 'GET') {
      return json(
        {
          ok: true,
          service: 'dahalsandesh-portfolio-api',
          colo: request.cf?.colo || 'EDGE',
          country: request.cf?.country || 'unknown',
          kvBound: Boolean(env.PORTFOLIO_KV),
          ts: new Date().toISOString(),
        },
        200,
        headers,
      );
    }

    // 2. Visitor greeting stats (global waves counter)
    if (path === '/api/stats' && request.method === 'GET') {
      const waves = Number((env.PORTFOLIO_KV && (await env.PORTFOLIO_KV.get('stats:waves'))) || 0);
      return json({ ok: true, waves, colo: request.cf?.colo || 'EDGE' }, 200, headers);
    }

    if (path === '/api/stats/wave' && request.method === 'POST') {
      let waves = Number((env.PORTFOLIO_KV && (await env.PORTFOLIO_KV.get('stats:waves'))) || 0) + 1;
      if (env.PORTFOLIO_KV) {
        await env.PORTFOLIO_KV.put('stats:waves', String(waves));
      }
      return json({ ok: true, waves }, 200, headers);
    }

    // 3. Global Beat Sandesh (AI) scoreboard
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

    // 4. Contact form (honeypot + soft per-IP rate guard + KV storage + optional webhook)
    if (path === '/api/contact' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: 'Invalid JSON payload.' }, 400, headers);
      }

      // Silent honeypot trap for bots
      if (body.website) {
        return json({ ok: true, stored: false }, 200, headers);
      }

      const name = String(body.name || '').trim().slice(0, 100);
      const email = String(body.email || '').trim().slice(0, 160);
      const phone = String(body.phone || '').trim().slice(0, 40);
      const topic = String(body.topic || 'General Inquiry').trim().slice(0, 80);
      const message = String(body.message || '').trim().slice(0, 2000);

      if (!name || !email.includes('@') || message.length < 10) {
        return json(
          { ok: false, error: 'Please include your name, a valid email, and a short message (10+ chars).' },
          400,
          headers,
        );
      }

      // Soft per-IP rate guard: max 3 submissions per hour
      const ip = request.headers.get('CF-Connecting-IP') || 'anon';
      const rlKey = `rl:${ip}`;
      if (env.PORTFOLIO_KV) {
        const count = Number((await env.PORTFOLIO_KV.get(rlKey)) || 0);
        if (count >= 3) {
          return json({ ok: false, error: 'Too many messages sent recently. Please try again later or email directly.' }, 429, headers);
        }
        await env.PORTFOLIO_KV.put(rlKey, String(count + 1), { expirationTtl: 3600 });
      }

      const entry = {
        id: crypto.randomUUID(),
        name,
        email,
        ...(phone ? { phone } : {}),
        topic,
        message,
        country: request.cf?.country || 'unknown',
        colo: request.cf?.colo || 'EDGE',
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
            content: `New portfolio inquiry from **${name}** (${email}${phone ? ` · ${phone}` : ''}) [${entry.country}] — *${topic}*\n${message}`,
          }),
        }).catch(() => null);
      }

      return json({ ok: true, id: entry.id, stored: Boolean(env.PORTFOLIO_KV) }, 201, headers);
    }

    return json({ ok: false, error: 'Not found' }, 404, headers);
  },
};
