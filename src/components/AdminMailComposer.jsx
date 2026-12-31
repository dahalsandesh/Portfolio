import React, { useMemo, useState } from 'react';
import { Send, X } from 'lucide-react';
import { PORTFOLIO_API } from '../data/api.js';

const TEMPLATES = [
  {
    label: 'Thanks / Reviewing',
    make: (name, topic) =>
      `Hi ${name || 'there'},\n\nThank you for reaching out regarding ${topic || 'your inquiry'}. I've reviewed your note and will get back to you shortly with full details.\n\nLooking forward to connecting.`,
  },
  {
    label: 'Schedule Call',
    make: (name) =>
      `Hi ${name || 'there'},\n\nThanks for getting in touch! I'd be happy to jump on a quick 20-minute call to discuss this.\n\nCould you share a couple of times that work best for you (along with your timezone)? I'm based in Kathmandu (NPT) and flexible with US, EU, and APAC hours.`,
  },
  {
    label: 'Ask Details',
    make: (name, topic) =>
      `Hi ${name || 'there'},\n\nThanks for reaching out about ${topic || 'this project'}. To give you an accurate timeline and plan, could you share a bit more about:\n- Goals & key features\n- Target launch timeline\n- Any existing stack or references`,
  },
  {
    label: 'Not Available',
    make: (name) =>
      `Hi ${name || 'there'},\n\nThank you so much for thinking of me and reaching out. Unfortunately I'm fully committed right now and won't be able to take this on, though I'd be glad to stay in touch for future opportunities.`,
  },
];

export default function AdminMailComposer({
  token,
  inquiry = null,
  onSent,
  onCancel,
}) {
  const firstName = inquiry?.name ? inquiry.name.split(/\s+/)[0] : '';
  const [to, setTo] = useState(inquiry?.email || '');
  const [subject, setSubject] = useState(inquiry ? `Re: ${inquiry.topic}` : '');
  const [body, setBody] = useState(
    inquiry ? `Hi ${firstName},\n\n` : '',
  );
  const [opts, setOpts] = useState({
    signature: true,
    resume: false,
    socials: false,
    phone: false,
    bccSelf: true,
  });
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState({ type: '', msg: '' });

  const toggle = (key) => setOpts((o) => ({ ...o, [key]: !o[key] }));

  const footerText = useMemo(() => {
    const lines = [];
    if (opts.signature) {
      lines.push('Best regards,', 'Sandesh Dahal', 'Software Engineer & Systems Architect', 'https://dahalsandesh.com.np · hello@dahalsandesh.com.np');
    }
    if (opts.resume) {
      lines.push('Resume (PDF): https://dahalsandesh.com.np/assets/Resume_Sandesh_Dahal.pdf');
    }
    if (opts.socials) {
      lines.push('GitHub: https://github.com/dahalsandesh', 'LinkedIn: https://linkedin.com/in/sandesh-dahal-56b910255/');
    }
    if (opts.phone) {
      lines.push('WhatsApp / Mobile: +977 986-6878716');
    }
    return lines.join('\n');
  }, [opts]);

  const handleSend = async (e) => {
    e.preventDefault();
    const fullText = footerText ? `${body.trim()}\n\n--\n${footerText}` : body.trim();
    if (!to.includes('@') || !subject.trim() || !body.trim()) {
      setStatus({ type: 'err', msg: 'Please fill recipient email, subject, and message.' });
      return;
    }
    setSending(true);
    setStatus({ type: '', msg: '' });
    try {
      const res = await fetch(`${PORTFOLIO_API}/api/admin/send-email`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to,
          subject,
          text: fullText,
          bccSelf: opts.bccSelf,
          inquiryKey: inquiry?._key || '',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Failed to send email.');
      setStatus({ type: 'ok', msg: `Sent from hello@dahalsandesh.com.np to ${to}!` });
      if (onSent) setTimeout(() => onSent(), 700);
    } catch (err) {
      setStatus({ type: 'err', msg: err.message });
    }
    setSending(false);
  };

  return (
    <form onSubmit={handleSend} className="mt-3 space-y-3 rounded-xl border border-[#0f3866]/20 bg-[#faf6ef] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#0f3866]">
          {inquiry ? 'Reply from hello@dahalsandesh.com.np' : 'New Email from hello@dahalsandesh.com.np'}
        </div>
        <button type="button" onClick={onCancel} className="rounded p-1 text-[#5c626d] hover:bg-black/5" aria-label="Close composer">
          <X size={14} />
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <input
          type="email"
          required
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="Recipient email"
          className="h-9 w-full rounded-lg border border-[#191c22]/15 bg-white px-3 text-base focus:border-[#0f3866] focus:outline-none sm:text-xs"
        />
        <input
          type="text"
          required
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject"
          className="h-9 w-full rounded-lg border border-[#191c22]/15 bg-white px-3 text-base focus:border-[#0f3866] focus:outline-none sm:text-xs"
        />
      </div>

      {/* 1-click quick templates */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#5c626d]">Quick fill:</span>
        {TEMPLATES.map((t) => (
          <button
            key={t.label}
            type="button"
            onClick={() => setBody(t.make(firstName, inquiry?.topic))}
            className="rounded-full border border-[#0f3866]/20 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#0f3866] transition hover:border-[#c84422] hover:text-[#c84422]"
          >
            {t.label}
          </button>
        ))}
      </div>

      <textarea
        rows={5}
        required
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Write your reply…"
        className="w-full rounded-lg border border-[#191c22]/15 bg-white p-3 text-base leading-relaxed focus:border-[#0f3866] focus:outline-none sm:text-xs"
      />

      {/* Toggleable ready-made footers & BCC */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] font-medium text-[#464c56]">
        {[
          ['signature', 'Signature'],
          ['resume', 'Resume PDF'],
          ['socials', 'GitHub & LinkedIn'],
          ['phone', 'WhatsApp / Phone'],
          ['bccSelf', 'Copy me (hello@)'],
        ].map(([k, label]) => (
          <label key={k} className="inline-flex cursor-pointer items-center gap-1.5 select-none">
            <input type="checkbox" checked={opts[k]} onChange={() => toggle(k)} className="accent-[#0f3866]" />
            <span>{label}</span>
          </label>
        ))}
      </div>

      {footerText && (
        <pre className="whitespace-pre-wrap rounded-lg border border-dashed border-[#191c22]/15 bg-white/75 px-3 py-2 font-mono-tech text-[10px] text-[#5c626d]">
          {`--\n${footerText}`}
        </pre>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="submit"
          disabled={sending}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#c84422] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#a63518] disabled:opacity-60"
        >
          <Send size={12} /> {sending ? 'Sending…' : 'Send Email'}
        </button>
        {status.msg && (
          <span className={`text-xs font-semibold ${status.type === 'err' ? 'text-rose-700' : 'text-emerald-700'}`}>
            {status.msg}
          </span>
        )}
      </div>
    </form>
  );
}
