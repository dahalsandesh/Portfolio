import { PORTFOLIO_API } from '../data/api.js';

let currentSessionId = '';

export function getSessionId() {
  if (!currentSessionId) {
    currentSessionId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  }
  return currentSessionId;
}

export function trackResumeDownload() {
  if (typeof window === 'undefined') return;
  const payload = JSON.stringify({ sessionId: getSessionId(), type: 'resume_download' });
  const url = `${PORTFOLIO_API}/api/analytics/event`;
  if (navigator.sendBeacon) {
    navigator.sendBeacon(url, new Blob([payload], { type: 'application/json' }));
  } else {
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {});
  }
}

// Privacy-friendly, zero-cookie first-party analytics (2 requests max per visit: load + pagehide)
export function initVisitorAnalytics() {
  if (typeof window === 'undefined') return () => {};
  const sid = getSessionId();
  const startedAt = Date.now();
  let maxScrollPct = 0;
  const seenSections = new Set();
  let pulsed = false;

  // 1. Initial visit log (location/device/browser/OS parsed at Cloudflare edge)
  fetch(`${PORTFOLIO_API}/api/analytics/visit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
      { threshold: 0.2 },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
  }

  const sendPulse = () => {
    if (pulsed) return;
    pulsed = true;
    const payload = JSON.stringify({
      sessionId: sid,
      timeSpentSec: Math.round((Date.now() - startedAt) / 1000),
      maxScrollPct,
      sections: [...seenSections],
    });
    const url = `${PORTFOLIO_API}/api/analytics/pulse`;
    if (navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([payload], { type: 'application/json' }));
    } else {
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {});
    }
  };

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') sendPulse();
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pagehide', sendPulse);
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('pagehide', sendPulse);
    document.removeEventListener('visibilitychange', onVisibility);
    if (observer) observer.disconnect();
  };
}
