import React, { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Inbox, Lock, LogOut, MailPlus, RefreshCw, Reply, ShieldCheck, Trash2, X } from 'lucide-react';
import { PORTFOLIO_API } from '../data/api.js';
import AdminMailComposer from './AdminMailComposer.jsx';

const TOKEN_KEY = 'sd_admin_jwt';
const fmtTime = (s) => (s ? new Date(s).toLocaleString() : '—');
const fmtDur = (sec) => {
  const n = Math.round(sec || 0);
  return n >= 60 ? `${Math.floor(n / 60)}m ${n % 60}s` : `${n}s`;
};

function TopCard({ title, map }) {
  const rows = Object.entries(map || {}).sort((a, b) => b[1] - a[1]).slice(0, 7);
  return (
    <div className="rounded-xl border border-[#191c22]/10 bg-white p-4">
      <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0f3866]">{title}</div>
      {rows.length ? (
        <div className="divide-y divide-[#191c22]/8 text-xs">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between py-1.5">
              <span className="truncate pr-2 text-[#464c56]">{k}</span>
              <strong className="font-mono-tech text-[#0f3866]">{v}</strong>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-xs text-[#5c626d]">No data yet</div>
      )}
    </div>
  );
}

export default function AdminModal({ open, onClose }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) || '');
  const [status, setStatus] = useState({ loading: true, configured: true, totpEnabled: false });
  const [tab, setTab] = useState('inbox'); // 'inbox' | 'analytics' | 'security'
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Forms
  const [email, setEmail] = useState('dahalsandesh55@gmail.com');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [setupKey, setSetupKey] = useState('');

  // Data
  const [inquiries, setInquiries] = useState([]);
  const [analytics, setAnalytics] = useState({ summary: {}, visits: [] });
  const [totpInfo, setTotpInfo] = useState({ totpEnabled: false, totpSecret: '', otpauth: '', qr: '' });
  const [verifyCode, setVerifyCode] = useState('');
  const [secMsg, setSecMsg] = useState('');
  const [replyKey, setReplyKey] = useState('');
  const [composeNew, setComposeNew] = useState(false);

  const authHdr = (tk = token) => ({ Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' });

  const renderQr = async (otpauth) => {
    if (!otpauth) return '';
    try {
      const QRCode = await import('qrcode');
      return await QRCode.toDataURL(otpauth, { width: 200, margin: 1, color: { dark: '#0f3866', light: '#ffffff' } });
    } catch {
      return '';
    }
  };

  const loadData = async (tk = token) => {
    if (!tk) return;
    setBusy(true);
    setError('');
    try {
      const [inqRes, anaRes, secRes] = await Promise.all([
        fetch(`${PORTFOLIO_API}/api/admin/inquiries`, { headers: authHdr(tk) }),
        fetch(`${PORTFOLIO_API}/api/admin/analytics`, { headers: authHdr(tk) }),
        fetch(`${PORTFOLIO_API}/api/admin/totp`, { headers: authHdr(tk) }),
      ]);
      if (inqRes.status === 401 || anaRes.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        setToken('');
        setBusy(false);
        return;
      }
      const inq = await inqRes.json();
      const ana = await anaRes.json();
      const sec = secRes.ok ? await secRes.json() : {};
      setInquiries(inq.inquiries || []);
      setAnalytics({ summary: ana.summary || {}, visits: ana.visits || [] });
      const qr = sec.otpauth ? await renderQr(sec.otpauth) : '';
      setTotpInfo({
        totpEnabled: Boolean(sec.totpEnabled),
        totpSecret: sec.totpSecret || '',
        otpauth: sec.otpauth || '',
        qr,
      });
    } catch {
      setError('Could not reach backend API.');
    }
    setBusy(false);
  };

  useEffect(() => {
    if (!open) return;
    fetch(`${PORTFOLIO_API}/api/admin/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ok) setStatus({ loading: false, configured: d.configured, totpEnabled: d.totpEnabled });
        else setStatus({ loading: false, configured: true, totpEnabled: false });
      })
      .catch(() => setStatus({ loading: false, configured: true, totpEnabled: false }));
    if (token) loadData(token);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleSetup = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`${PORTFOLIO_API}/api/admin/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setupKey, email, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Setup failed');
      sessionStorage.setItem(TOKEN_KEY, json.token);
      setToken(json.token);
      setStatus({ loading: false, configured: true, totpEnabled: false });
      setPassword('');
      setSetupKey('');
      setTab('security'); // Guide straight into optional Authenticator QR pairing!
      await loadData(json.token);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`${PORTFOLIO_API}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, totp }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Login failed');
      sessionStorage.setItem(TOKEN_KEY, json.token);
      setToken(json.token);
      setPassword('');
      setTotp('');
      await loadData(json.token);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const handleEnableTotp = async (e) => {
    e.preventDefault();
    setSecMsg('');
    setError('');
    try {
      const res = await fetch(`${PORTFOLIO_API}/api/admin/totp/enable`, {
        method: 'POST',
        headers: authHdr(),
        body: JSON.stringify({ code: verifyCode }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Invalid code');
      setSecMsg('Authenticator App 2FA is now ON. Future logins will ask for your 6-digit code.');
      setVerifyCode('');
      setTotpInfo({ totpEnabled: true, totpSecret: '', otpauth: '', qr: '' });
      setStatus((s) => ({ ...s, totpEnabled: true }));
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteInquiry = async (key) => {
    if (!window.confirm('Delete this inquiry?')) return;
    await fetch(`${PORTFOLIO_API}/api/admin/inquiries?key=${encodeURIComponent(key)}`, {
      method: 'DELETE',
      headers: authHdr(),
    });
    loadData();
  };

  const logout = () => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken('');
    setInquiries([]);
    setAnalytics({ summary: {}, visits: [] });
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#092442]/75 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-[#0f3866] bg-[#faf6ef] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0f3866] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Lock size={15} className="text-[#ffd166]" />
            <span>Private Admin</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {token && (
              <>
                {[
                  ['inbox', `Inbox (${inquiries.length})`, Inbox],
                  ['analytics', 'Analytics', BarChart3],
                  ['security', '2FA', ShieldCheck],
                ].map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { setTab(id); setError(''); setSecMsg(''); }}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      tab === id ? 'bg-[#c84422] text-white' : 'bg-white/10 text-white/85 hover:bg-white/20'
                    }`}
                  >
                    <Icon size={12} /> {label}
                  </button>
                ))}
                <button type="button" onClick={() => loadData()} className="rounded-full bg-white/10 p-1.5 hover:bg-white/20" aria-label="Refresh">
                  <RefreshCw size={13} className={busy ? 'animate-spin' : ''} />
                </button>
                <button type="button" onClick={logout} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20">
                  <LogOut size={12} /> Out
                </button>
              </>
            )}
            <button type="button" onClick={onClose} className="rounded-full p-1 hover:bg-white/15" aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {!token ? (
            status.loading ? (
              <div className="py-12 text-center text-sm text-[#5c626d]">Checking auth status…</div>
            ) : !status.configured ? (
              <form onSubmit={handleSetup} className="mx-auto max-w-md space-y-4 rounded-2xl border border-[#191c22]/10 bg-white p-6 shadow-sm">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#0f3866]">One-Time Admin Setup</h3>
                  <p className="mt-1 text-xs text-[#5c626d]">Create your email &amp; password once, then optionally pair Google Authenticator / Authy. This screen locks permanently after setup.</p>
                </div>
                <label className="block text-xs font-semibold text-[#464c56]">
                  One-time Setup Key (from <code className="font-mono-tech">~/.portfolio-admin-key</code>)
                  <input required type="password" value={setupKey} onChange={(e) => setSetupKey(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#191c22]/15 px-3 text-sm" />
                </label>
                <label className="block text-xs font-semibold text-[#464c56]">
                  Admin Email
                  <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#191c22]/15 px-3 text-sm" />
                </label>
                <label className="block text-xs font-semibold text-[#464c56]">
                  New Password (8+ chars)
                  <input required minLength={8} type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#191c22]/15 px-3 text-sm" />
                </label>
                {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}
                <button type="submit" disabled={busy} className="h-10 w-full rounded-full bg-[#0f3866] text-xs font-bold text-white hover:bg-[#092442] disabled:opacity-60">
                  {busy ? 'Saving…' : 'Create Admin Account'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="mx-auto max-w-sm space-y-4 rounded-2xl border border-[#191c22]/10 bg-white p-6 shadow-sm">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#0f3866]">Sign In</h3>
                  <p className="mt-1 text-xs text-[#5c626d]">Session expires automatically after 8 hours.</p>
                </div>
                <label className="block text-xs font-semibold text-[#464c56]">
                  Email
                  <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#191c22]/15 px-3 text-sm" autoComplete="username" />
                </label>
                <label className="block text-xs font-semibold text-[#464c56]">
                  Password
                  <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#191c22]/15 px-3 text-sm" autoComplete="current-password" />
                </label>
                {status.totpEnabled && (
                  <label className="block text-xs font-semibold text-[#464c56]">
                    Authenticator Code (6 digits)
                    <input required inputMode="numeric" maxLength={6} value={totp} onChange={(e) => setTotp(e.target.value)} placeholder="123456" className="mt-1 h-10 w-full rounded-lg border border-[#191c22]/15 px-3 font-mono-tech text-sm tracking-widest" autoComplete="one-time-code" />
                  </label>
                )}
                {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}
                <button type="submit" disabled={busy} className="h-10 w-full rounded-full bg-[#0f3866] text-xs font-bold text-white hover:bg-[#092442] disabled:opacity-60">
                  {busy ? 'Signing in…' : 'Sign In'}
                </button>
              </form>
            )
          ) : tab === 'inbox' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#5c626d]">
                  Sending as <span className="font-mono-tech text-[#0f3866]">hello@dahalsandesh.com.np</span>
                </div>
                <button
                  type="button"
                  onClick={() => { setComposeNew((v) => !v); setReplyKey(''); }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0f3866] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#092442]"
                >
                  <MailPlus size={13} /> New Email
                </button>
              </div>

              {composeNew && (
                <AdminMailComposer
                  token={token}
                  onCancel={() => setComposeNew(false)}
                  onSent={() => { setComposeNew(false); loadData(); }}
                />
              )}

              {inquiries.length === 0 ? (
                <div className="rounded-xl border border-[#191c22]/10 bg-white p-10 text-center text-sm text-[#5c626d]">
                  No contact messages yet.
                </div>
              ) : (
                inquiries.map((m) => (
                  <div key={m._key} className="rounded-xl border border-[#191c22]/10 bg-white p-4 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#191c22]/8 pb-2.5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-sm text-[#0f3866]">{m.name}</strong>
                          <span className="rounded-full bg-[#f2ebe0] px-2.5 py-0.5 text-[10px] font-bold text-[#0f3866]">{m.topic}</span>
                          {m.replies?.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <CheckCircle2 size={10} /> Replied ({m.replies.length})
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[#5c626d]">
                          {m.email}{m.phone ? ` · ${m.phone}` : ''}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => { setComposeNew(false); setReplyKey((k) => (k === m._key ? '' : m._key)); }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0f3866] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#092442]"
                        >
                          <Reply size={11} /> Reply
                        </button>
                        {m.phone && (
                          <a target="_blank" rel="noreferrer" href={`https://wa.me/${String(m.phone).replace(/[^0-9]/g, '')}`} className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100">
                            WhatsApp
                          </a>
                        )}
                        <button type="button" onClick={() => deleteInquiry(m._key)} className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100">
                          <Trash2 size={11} /> Delete
                        </button>
                      </div>
                    </div>
                    <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[#191c22]">{m.message}</p>
                    <div className="mt-2.5 font-mono-tech text-[10px] text-[#5c626d]">
                      {fmtTime(m.createdAt)} · {[m.city, m.country].filter(Boolean).join(', ')} ({m.colo})
                      {m.visit && ` · Ref: ${m.visit.referrer} · Spent: ${fmtDur(m.visit.timeSpentSec)} · Scroll: ${m.visit.maxScrollPct || 0}% · Viewed: ${(m.visit.sections || []).join(', ') || 'top'}`}
                    </div>

                    {m.replies?.length > 0 && (
                      <details className="mt-2.5 rounded-lg bg-[#faf6ef] px-3 py-2 text-xs">
                        <summary className="cursor-pointer font-semibold text-[#0f3866]">
                          View sent {m.replies.length === 1 ? 'reply' : `replies (${m.replies.length})`}
                        </summary>
                        <div className="mt-2 space-y-2 border-t border-[#191c22]/10 pt-2">
                          {m.replies.map((r) => (
                            <div key={r.id || r.sentAt}>
                              <div className="font-mono-tech text-[10px] text-[#5c626d]">{fmtTime(r.sentAt)} · {r.subject}</div>
                              <p className="mt-0.5 whitespace-pre-wrap text-[#191c22]">{r.text}</p>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}

                    {replyKey === m._key && (
                      <AdminMailComposer
                        token={token}
                        inquiry={m}
                        onCancel={() => setReplyKey('')}
                        onSent={() => { setReplyKey(''); loadData(); }}
                      />
                    )}
                  </div>
                ))
              )}
            </div>
          ) : tab === 'analytics' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  ['Visits', analytics.summary.totalVisits || 0],
                  ['Countries', analytics.summary.uniqueCountries || 0],
                  ['Avg Time', fmtDur(analytics.summary.avgTimeSec)],
                  ['Avg Scroll', `${analytics.summary.avgScrollPct || 0}%`],
                  ['Resumes', analytics.summary.resumeDownloads || 0],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-xl border border-[#191c22]/10 bg-white p-4">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#5c626d]">{label}</div>
                    <div className="mt-1 font-display text-2xl font-bold text-[#0f3866]">{val}</div>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <TopCard title="Top Countries" map={analytics.summary.byCountry} />
                <TopCard title="Traffic Sources" map={analytics.summary.byReferrer} />
                <TopCard title="Devices" map={analytics.summary.byDevice} />
                <TopCard title="Sections Viewed" map={analytics.summary.bySection} />
              </div>
              <div className="overflow-x-auto rounded-xl border border-[#191c22]/10 bg-white p-4">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0f3866]">Recent Visitors ({analytics.visits.length})</div>
                <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#191c22]/10 text-[10px] uppercase text-[#5c626d]">
                      <th className="py-2 pr-3">When</th>
                      <th className="py-2 pr-3">Location</th>
                      <th className="py-2 pr-3">Source</th>
                      <th className="py-2 pr-3">Device</th>
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 pr-3">Scroll</th>
                      <th className="py-2">Sections</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#191c22]/6">
                    {analytics.visits.map((v) => (
                      <tr key={v._key}>
                        <td className="py-2 pr-3 whitespace-nowrap">{fmtTime(v.createdAt)}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">{[v.city, v.country].filter(Boolean).join(', ') || 'Unknown'}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">{v.referrer || 'Direct'}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">{[v.device, v.os, v.browser].filter(Boolean).join(' · ')}</td>
                        <td className="py-2 pr-3 font-mono-tech">{fmtDur(v.timeSpentSec)}</td>
                        <td className="py-2 pr-3 font-mono-tech">{v.maxScrollPct || 0}%</td>
                        <td className="py-2 text-[#5c626d]">
                          {(v.sections || []).join(', ') || '—'}
                          {v.resumeDownloaded && <span className="ml-1.5 rounded bg-[#c84422]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#c84422]">PDF</span>}
                        </td>
                      </tr>
                    ))}
                    {analytics.visits.length === 0 && (
                      <tr><td colSpan={7} className="py-4 text-[#5c626d]">No visits recorded yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-[#191c22]/10 bg-white p-6">
              <div className="flex items-center gap-2 font-display text-lg font-bold text-[#0f3866]">
                <ShieldCheck size={18} className={totpInfo.totpEnabled ? 'text-emerald-600' : 'text-[#c84422]'} />
                Authenticator App (2FA)
              </div>
              {totpInfo.totpEnabled ? (
                <p className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
                  2FA is enabled. Every sign-in requires your password plus a 6-digit code from your authenticator app.
                </p>
              ) : (
                <form onSubmit={handleEnableTotp} className="space-y-4">
                  <p className="text-xs leading-relaxed text-[#464c56]">
                    Scan this QR code (generated 100% locally in your browser) with <strong>Google Authenticator</strong>, <strong>Authy</strong>, or <strong>Bitwarden</strong>, then enter the 6-digit code to lock 2FA ON:
                  </p>
                  {totpInfo.qr && (
                    <div className="flex justify-center">
                      <img src={totpInfo.qr} alt="TOTP QR Code" className="h-44 w-44 rounded-xl border border-[#191c22]/10 p-1" />
                    </div>
                  )}
                  {totpInfo.totpSecret && (
                    <div className="rounded-lg bg-[#f2ebe0] px-3 py-2 text-center font-mono-tech text-[11px] font-bold tracking-wider text-[#0f3866] select-all">
                      {totpInfo.totpSecret}
                    </div>
                  )}
                  <label className="block text-xs font-semibold text-[#464c56]">
                    Enter 6-digit verification code
                    <input required inputMode="numeric" maxLength={6} value={verifyCode} onChange={(e) => setVerifyCode(e.target.value)} placeholder="123456" className="mt-1 h-10 w-full rounded-lg border border-[#191c22]/15 px-3 font-mono-tech text-sm tracking-widest" />
                  </label>
                  <button type="submit" className="h-10 w-full rounded-full bg-[#0f3866] text-xs font-bold text-white hover:bg-[#092442]">
                    Verify &amp; Enable 2FA
                  </button>
                </form>
              )}
              {secMsg && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{secMsg}</p>}
              {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
