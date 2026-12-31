import { PORTFOLIO_API } from '../data/api.js';

let currentSessionId = '';

export function getSessionId() {
  if (!currentSessionId) {
    currentSessionId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  }
  return currentSessionId;
}

// Use text/plain Blob with sendBeacon so browsers NEVER trigger a CORS preflight
// (application/json preflights get cancelled during pagehide/tab unload!)
function postBeacon(url, obj) {
  const payload = JSON.stringify(obj);
  if (navigator.sendBeacon) {
    const ok = navigator.sendBeacon(url, new Blob([payload], { type: 'text/plain;charset=UTF-8' }));
    if (ok) return;
  }
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}

export function trackResumeDownload() {
  if (typeof window === 'undefined') return;
  postBeacon(`${PORTFOLIO_API}/api/analytics/event`, {
    sessionId: getSessionId(),
    type: 'resume_download',
  });
}

// Privacy-friendly, zero-cookie first-party analytics with accurate active engaged time
export function initVisitorAnalytics() {
  if (typeof window === 'undefined') return () => {};
  const sid = getSessionId();
  let activeMs = 0;
  let visibleSince = document.visibilityState === 'visible' ? Date.now() : 0;
  let maxScrollPct = 0;
  const seenSections = new Set();
  let lastSentKey = '';

  const getActiveSec = () => {
    const extra = visibleSince ? Date.now() - visibleSince : 0;
    return Math.min(3600, Math.round((activeMs + extra) / 1000));
  };

  // 1. Initial visit log (location/device/browser/OS parsed at Cloudflare edge)
  fetch(`${PORTFOLIO_API}/api/analytics/visit`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({
      sessionId: sid,
      referrer: document.referrer || '',
      path: window.location.pathname || '/',
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    }),
    keepalive: true,
  }).catch(() => {});

  const onScroll = () => {
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.round(((window.scrollY || 0) / max) * 100));
    if (pct > maxScrollPct) maxScrollPct = pct;
  };

  // Track which major sections the visitor actually viewed
  const ids = ['about', 'work', 'interactive', 'experience', 'contact', 'arena'];
  let observer = null;
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.target.id) seenSections.add(e.target.id);
        }
      },
      { threshold: 0.15 },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
  }

  const sendPulse = (force = false) => {
    onScroll();
    const timeSpentSec = getActiveSec();
    const sections = [...seenSections];
    const sig = `${Math.floor(timeSpentSec / 5)}-${maxScrollPct}-${sections.length}`;
    if (!force && sig === lastSentKey) return;
    if (timeSpentSec < 1 && maxScrollPct === 0 && sections.length === 0) return;
    lastSentKey = sig;
    postBeacon(`${PORTFOLIO_API}/api/analytics/pulse`, {
      sessionId: sid,
      timeSpentSec,
      maxScrollPct,
      sections,
    });
  };

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      if (visibleSince) {
        activeMs += Date.now() - visibleSince;
        visibleSince = 0;
      }
      sendPulse(true);
    } else if (!visibleSince) {
      visibleSince = Date.now();
    }
  };

  const onPageHide = () => {
    if (visibleSince) {
      activeMs += Date.now() - visibleSince;
      visibleSince = 0;
    }
    sendPulse(true);
  };

  // Capture initial scroll position & send first heartbeat at 10s (handles mobile swipe-close!)
  const initTimer = setTimeout(() => { onScroll(); sendPulse(false); }, 10000);
  const beatTimer = setInterval(() => {
    if (document.visibilityState === 'visible') sendPulse(false);
  }, 30000);

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pagehide', onPageHide);
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    clearTimeout(initTimer);
    clearInterval(beatTimer);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('pagehide', onPageHide);
    document.removeEventListener('visibilitychange', onVisibility);
    if (observer) observer.disconnect();
  };
}
