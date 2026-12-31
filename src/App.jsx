import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, Check, ChevronDown, Copy, Download, ExternalLink, Github, Linkedin, Mail, Menu, Send, X } from 'lucide-react';
import { EXPERIENCE, PROFILE, PROJECTS, STACK } from './data/profile.js';
import InteractiveWorkbench from './components/InteractiveWorkbench.jsx';
import HimalayaMural from './components/HimalayaMural.jsx';
import HimalayanCompanion from './components/HimalayanCompanion.jsx';
import Reveal from './components/Reveal.jsx';
import { PORTFOLIO_API } from './data/api.js';
import { getSessionId, initVisitorAnalytics, trackResumeDownload } from './lib/analytics.js';

const AdminModal = lazy(() => import('./components/AdminModal.jsx'));

const CONTACT_API = PORTFOLIO_API;

export default function App() {
  const [hasMuralImg, setHasMuralImg] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [ktmTime, setKtmTime] = useState('');
  const [scrollY, setScrollY] = useState(0);
  const [progress, setProgress] = useState(0);
  const [form, setForm] = useState({ name: '', email: '', phone: '', topic: 'Senior Engineering Role', message: '', website: '' });
  const [formState, setFormState] = useState({ status: 'idle', note: '' });
  const [adminOpen, setAdminOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAllProjects, setShowAllProjects] = useState(false);
  const [expandedExp, setExpandedExp] = useState({});
  const footTapsRef = useRef({ count: 0, ts: 0 });

  useEffect(() => initVisitorAnalytics(), []);

  // Hidden admin triggers: Ctrl/Cmd+Shift+A, #admin URL hash, or 5 quick taps on footer copyright
  useEffect(() => {
    const checkHash = () => {
      if (window.location.hash === '#admin') setAdminOpen(true);
    };
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAdminOpen((v) => !v);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('hashchange', checkHash);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const handleFooterTap = () => {
    const now = Date.now();
    if (now - footTapsRef.current.ts > 2000) footTapsRef.current = { count: 1, ts: now };
    else footTapsRef.current.count += 1;
    if (footTapsRef.current.count >= 5) {
      footTapsRef.current = { count: 0, ts: 0 };
      setAdminOpen(true);
    }
  };

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        const y = window.scrollY || 0;
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        setScrollY(y);
        setProgress(Math.min(100, (y / max) * 100));
        raf = 0;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const test = new Image();
    test.onload = () => setHasMuralImg(true);
    test.onerror = () => setHasMuralImg(false);
    test.src = PROFILE.mural;
  }, []);

  useEffect(() => {
    const tick = () => {
      try {
        setKtmTime(
          new Intl.DateTimeFormat('en-US', {
            timeZone: PROFILE.timezone,
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          }).format(new Date()),
        );
      } catch {
        setKtmTime('');
      }
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(PROFILE.email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 1800);
    } catch { /* ignore */ }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormState({ status: 'error', note: 'Please enter your name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setFormState({ status: 'error', note: 'Please enter a valid email address.' });
      return;
    }
    if (form.message.trim().length < 3) {
      setFormState({ status: 'error', note: 'Please write a short message (at least 3 characters).' });
      return;
    }
    if (!CONTACT_API) {
      setFormState({
        status: 'sent',
        note: 'Preview mode: form validated cleanly. Connect the Cloudflare Worker endpoint to receive live submissions.',
      });
      return;
    }
    try {
      setFormState({ status: 'sending', note: '' });
      const res = await fetch(`${CONTACT_API.replace(/\/+$/, '')}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, sessionId: getSessionId() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Could not send message.');
      setFormState({ status: 'sent', note: 'Thank you — message received. I reply promptly.' });
      setForm({ name: '', email: '', phone: '', topic: 'Senior Engineering Role', message: '', website: '' });
    } catch (err) {
      setFormState({ status: 'error', note: err.message || 'Network error — please email directly.' });
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#faf6ef] text-[#171a21]">
      {/* Thin scroll-reading progress indicator */}
      <div
        className="fixed left-0 top-0 z-50 h-[3px] bg-[#c84422] transition-[width] duration-75"
        style={{ width: `${progress}%` }}
      />

      {/* Full-bleed Painted Himalayan Hero — full viewport on both mobile and desktop */}
      <section className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden bg-[#0f3866] text-[#faf6ef] md:max-h-[960px]">
        {hasMuralImg ? (
          <img
            src={PROFILE.mural}
            alt="Hand-painted Nepali gouache Himalayan landscape illustration"
            onError={() => setHasMuralImg(false)}
            className="absolute inset-0 h-[112%] w-full object-cover object-center will-change-transform"
            style={{ transform: `translate3d(0, ${Math.min(90, scrollY * 0.22)}px, 0) scale(${1 + Math.min(0.06, scrollY * 0.00008)})` }}
          />
        ) : (
          <div className="absolute inset-0"><HimalayaMural /></div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#092442]/55 via-[#092442]/10 to-[#092442]/30" />

        <header className="relative z-30 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4 sm:px-6 sm:py-5 lg:px-10">
          <a href="#" className="font-display text-lg font-bold tracking-tight text-white drop-shadow transition hover:opacity-90">
            Sandesh Dahal
          </a>
          <nav className="flex items-center gap-3 text-sm font-medium text-white drop-shadow sm:gap-6">
            <a href="#work" className="hidden transition hover:opacity-80 sm:inline">Work</a>
            <a href="#interactive" className="hidden transition hover:opacity-80 sm:inline">Lab</a>
            <a href="#experience" className="hidden transition hover:opacity-80 sm:inline">Experience</a>
            <a href="#arena" className="hidden transition hover:opacity-80 sm:inline">Arena</a>
            <a href="#contact" className="rounded-full bg-[#d94f2a] px-3.5 py-1.5 text-xs font-semibold text-white shadow transition hover:bg-[#b63d1e] sm:px-4">
              Contact
            </a>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#092442]/75 text-white ring-1 ring-white/25 backdrop-blur sm:hidden"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </nav>
        </header>

        {/* Mobile thumb-friendly navigation sheet */}
        {menuOpen && (
          <div className="fixed inset-0 z-50 flex flex-col bg-[#092442]/98 p-6 text-[#faf6ef] backdrop-blur-md sm:hidden">
            <div className="flex items-center justify-between">
              <span className="font-display text-xl font-bold">Sandesh Dahal</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10"
                aria-label="Close menu"
              >
                <X size={20} />
              </button>
            </div>
            <div className="mt-8 flex flex-col divide-y divide-white/10 text-lg font-semibold">
              {[
                ['#about', 'About'],
                ['#work', 'Selected Work'],
                ['#interactive', 'Engineering Lab'],
                ['#experience', 'Experience'],
                ['#contact', 'Contact'],
                ['#arena', 'Play Arcade'],
              ].map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between py-4 transition hover:text-[#ffd166]"
                >
                  <span>{label}</span>
                  <ArrowUpRight size={18} className="text-white/50" />
                </a>
              ))}
            </div>
            <div className="mt-auto space-y-3 pt-4">
              <div className="rounded-xl bg-white/10 px-4 py-2.5 text-xs text-white/85">
                Kathmandu, Nepal{ktmTime ? ` · ${ktmTime}` : ''} · Virtuosway / EeposIT (US)
              </div>
              <a
                href={PROFILE.resumePath}
                download
                onClick={() => { trackResumeDownload(); setMenuOpen(false); }}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#c84422] text-sm font-bold text-white"
              >
                <Download size={16} /> Download Resume (PDF)
              </a>
            </div>
          </div>
        )}

        <div
          className="relative z-10 mx-auto my-auto max-w-2xl px-4 py-6 text-center will-change-transform sm:px-6 sm:py-8"
          style={{
            transform: `translate3d(0, ${Math.min(56, scrollY * -0.1)}px, 0)`,
            opacity: Math.max(0.15, 1 - scrollY / 720),
          }}
        >
          <div className="rounded-xl bg-[#c84422]/92 px-5 py-6 text-white shadow-2xl backdrop-blur-[2px] sm:px-10 sm:py-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/90 sm:text-[11px] sm:tracking-[0.22em]">
              Kathmandu{ktmTime ? ` · ${ktmTime}` : ''} · Virtuosway / EeposIT (US)
            </p>
            <h1 className="font-display mt-2.5 text-[28px] font-bold leading-[1.08] tracking-tight sm:text-5xl">
              Software built for real operations.
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-white/90">
              3+ years shipping North American workforce software (NDA), dairy &amp; pharmacy ERPs, multi-tenant HRMS, and offline Android apps.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <a href="#interactive" className="inline-flex items-center gap-1.5 rounded-full bg-[#092442] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#06182c] sm:text-sm">
                Try live demos <ArrowUpRight size={15} />
              </a>
              <a href={PROFILE.resumePath} download onClick={trackResumeDownload} className="inline-flex items-center gap-1.5 rounded-full border border-white/75 px-5 py-2 text-xs font-semibold text-white transition hover:bg-white/15 sm:text-sm">
                <Download size={14} /> Resume
              </a>
            </div>
          </div>
        </div>
        <div className="relative z-10 flex h-14 items-center justify-center pb-5 md:h-14">
          <a
            href="#about"
            aria-label="Scroll down to about section"
            className="flex flex-col items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/90 drop-shadow transition hover:text-white"
            style={{ opacity: Math.max(0, 1 - scrollY / 160) }}
          >
            <span>Scroll</span>
            <ChevronDown size={15} className="animate-bounce" />
          </a>
        </div>
      </section>

      <main id="about" className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-10">
        {/* Clean Open Editorial Intro (no heavy boxed borders) */}
        <Reveal>
        <section className="grid items-center gap-8 border-b border-[#191c22]/10 py-12 md:grid-cols-12 md:gap-10 md:py-24">
          <div className="md:col-span-4">
            <img
              src={PROFILE.portrait}
              alt="Sandesh Dahal"
              className="mx-auto aspect-[4/4.2] w-full max-w-[260px] rounded-2xl object-cover object-top shadow-lg md:mx-0 md:max-w-[300px]"
            />
          </div>
          <div className="space-y-5 md:col-span-8">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d94f2a]">About</p>
            <h2 className="font-display text-3xl font-bold leading-tight text-[#0f3866] sm:text-4xl">
              I’m Sandesh — a full-stack engineer focused on systems that stay calm under load.
            </h2>
            <p className="max-w-2xl text-base leading-relaxed text-[#464c56]">
              Currently working at <strong>Virtuosway Software</strong> (subsidiary of <strong>EeposIT</strong>, US) on enterprise workforce management software (under NDA). Previously built <strong>KishanCare Dairy &amp; ERP</strong> and a full multi-tenant <strong>HRMS suite</strong> — alongside independent SaaS and Android/hardware systems like <strong>PharmacyPulse</strong> and <strong>DriveCockpit</strong>.
            </p>
            <div className="flex flex-wrap items-center gap-5 pt-2 text-sm font-semibold text-[#0f3866]">
              <a href={PROFILE.github} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-[#d94f2a]">
                <Github size={16} /> GitHub
              </a>
              <a href={PROFILE.linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-[#d94f2a]">
                <Linkedin size={16} /> LinkedIn
              </a>
              <button type="button" onClick={copyEmail} className="inline-flex items-center gap-1.5 text-[#5c626d] hover:text-[#0f3866]">
                {copiedEmail ? <Check size={15} className="text-emerald-700" /> : <Copy size={15} />}
                {copiedEmail ? 'Copied email' : PROFILE.email}
              </button>
            </div>
          </div>
        </section>
        </Reveal>

        {/* Selected Work — clean editorial grid */}
        <section id="work" className="border-b border-[#191c22]/10 py-16 md:py-24">
          <Reveal>
          <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d94f2a]">Selected Work</p>
              <h2 className="font-display mt-2 text-3xl font-bold text-[#0f3866] sm:text-4xl">Flagship systems</h2>
            </div>
            <p className="max-w-sm text-sm text-[#5c626d]">Click any project to read the architecture and implementation notes.</p>
          </div>
          </Reveal>

          <div className="grid gap-6 md:grid-cols-2 md:gap-8">
            {PROJECTS.map((project, idx) => (
              <Reveal
                key={project.id}
                delay={(idx % 2) * 80}
                className={`${idx === 0 ? 'md:col-span-2' : ''} ${!showAllProjects && idx >= 3 ? 'hidden md:block' : ''}`}
              >
              <article
                onClick={() => setSelectedProject(project)}
                className={`group h-full cursor-pointer overflow-hidden rounded-2xl border border-[#191c22]/10 bg-white transition duration-300 hover:-translate-y-1 hover:shadow-xl soft-shadow ${idx === 0 ? 'md:grid md:grid-cols-12' : ''}`}
              >
                {project.image ? (
                  <div className={`overflow-hidden bg-[#f2ebe0] ${idx === 0 ? 'md:col-span-5' : 'h-48'}`}>
                    <img src={project.image} alt={project.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                  </div>
                ) : (
                  <div className={`flex flex-col justify-between bg-gradient-to-br p-6 text-white ${idx === 0 ? 'md:col-span-5 min-h-[210px]' : 'h-48'} ${project.bannerTone || 'from-[#0f3866] to-[#092442]'}`}>
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.2em] text-white/75">
                      {project.bannerLabel || project.kicker}
                    </span>
                    <div>
                      <div className="font-display text-2xl font-bold leading-tight text-white sm:text-3xl">{project.name}</div>
                      {project.bannerMeta && (
                        <div className="mt-1.5 text-[11px] text-white/75">{project.bannerMeta}</div>
                      )}
                    </div>
                  </div>
                )}
                <div className={`p-6 sm:p-7 ${idx === 0 ? 'flex flex-col justify-center md:col-span-7 md:p-9' : ''}`}>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#d94f2a]">{project.kicker}</div>
                  <h3 className="font-display mt-1.5 text-2xl font-bold text-[#0f3866] group-hover:text-[#d94f2a]">{project.name}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#464c56]">{project.summary}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {project.tags.slice(0, 5).map((tag) => (
                      <span key={tag} className="rounded-md bg-[#f6f0e5] px-2.5 py-0.5 text-[11px] font-medium text-[#191c22]">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
              </Reveal>
            ))}
          </div>

          {PROJECTS.length > 3 && (
            <div className="mt-7 text-center md:hidden">
              <button
                type="button"
                onClick={() => setShowAllProjects((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0f3866]/25 bg-white px-5 py-2.5 text-xs font-bold text-[#0f3866] shadow-sm transition active:scale-95"
              >
                {showAllProjects ? 'Show fewer projects' : `Show ${PROJECTS.length - 3} more projects`}
                <ChevronDown size={14} className={`transition ${showAllProjects ? 'rotate-180' : ''}`} />
              </button>
            </div>
          )}
        </section>

        {/* Interactive Demos */}
        <section id="interactive" className="border-b border-[#191c22]/10 py-16 md:py-24">
          <Reveal>
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d94f2a]">Engineering Lab</p>
            <h2 className="font-display mt-2 text-3xl font-bold text-[#0f3866] sm:text-4xl">Real systems problems, interactive</h2>
            <p className="mt-2 text-sm text-[#5c626d]">Test concurrency locks, multi-worker shift constraint solving, PostgreSQL RLS security gates, raw ELM327 hex parsing, and integer-paisa FEFO inventory allocation.</p>
          </div>
          <InteractiveWorkbench />
          </Reveal>
        </section>

        {/* Experience — clean open hairline timeline */}
        <section id="experience" className="border-b border-[#191c22]/10 py-16 md:py-24">
          <div className="mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d94f2a]">Experience</p>
            <h2 className="font-display mt-2 text-3xl font-bold text-[#0f3866] sm:text-4xl">Where I’ve contributed</h2>
          </div>

          <div className="divide-y divide-[#191c22]/10">
            {EXPERIENCE.map((item, idx) => (
              <Reveal key={item.company} delay={idx * 90}>
              <div className={`grid gap-6 md:grid-cols-12 ${idx === 0 ? 'pb-10' : 'pt-10'}`}>
                <div className="md:col-span-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#d94f2a]">{item.period}</div>
                  <h3 className="font-display mt-1 text-2xl font-bold text-[#0f3866]">{item.company}</h3>
                  <div className="mt-0.5 text-sm font-medium text-[#5c626d]">{item.parent}</div>
                  {item.note && <div className="mt-1 text-xs text-[#5c626d]/80">{item.note}</div>}
                </div>
                <div className="space-y-4 md:col-span-8">
                  <div className="text-lg font-bold text-[#191c22]">{item.role}</div>
                  <p className="text-sm leading-relaxed text-[#464c56]">{item.summary}</p>
                  <button
                    type="button"
                    onClick={() => setExpandedExp((prev) => ({ ...prev, [item.company]: !prev[item.company] }))}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0f3866] md:hidden"
                  >
                    {expandedExp[item.company] ? 'Hide highlights' : `Show highlights (${item.highlights.length})`}
                    <ChevronDown size={13} className={`transition ${expandedExp[item.company] ? 'rotate-180' : ''}`} />
                  </button>
                  <ul className={`space-y-2 text-sm leading-relaxed text-[#191c22] ${expandedExp[item.company] ? 'block' : 'hidden md:block'}`}>
                    {item.highlights.map((h) => (
                      <li key={h} className="flex gap-3">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d94f2a]" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                  {item.links?.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {item.links.map((link) => (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-[#0f3866]/20 bg-[#fffcf6] px-3 py-1 text-xs font-semibold text-[#0f3866] transition hover:border-[#d94f2a] hover:text-[#d94f2a]"
                        >
                          {link.label} <ArrowUpRight size={12} />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              </Reveal>
            ))}
          </div>

          {PROJECTS.length > 3 && (
            <div className="mt-7 text-center md:hidden">
              <button
                type="button"
                onClick={() => setShowAllProjects((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0f3866]/25 bg-white px-5 py-2.5 text-xs font-bold text-[#0f3866] shadow-sm transition active:scale-95"
              >
                {showAllProjects ? 'Show fewer projects' : `Show ${PROJECTS.length - 3} more projects`}
                <ChevronDown size={14} className={`transition ${showAllProjects ? 'rotate-180' : ''}`} />
              </button>
            </div>
          )}
        </section>

        {/* Capabilities strip */}
        <section className="grid gap-8 border-b border-[#191c22]/10 py-14 sm:grid-cols-2 lg:grid-cols-4">
          {STACK.map((s) => (
            <div key={s.label}>
              <div className="text-xs font-bold uppercase tracking-wider text-[#d94f2a]">{s.label}</div>
              <p className="mt-2 text-sm leading-relaxed text-[#464c56]">{s.items}</p>
            </div>
          ))}
        </section>

        {/* Contact Section — clean stacked banner on mobile (art unobstructed!), panoramic overlay on sm+ */}
        <section id="contact" className="space-y-10 border-b border-[#191c22]/10 py-14 md:space-y-12 md:py-24">
          <Reveal>
            <div className="overflow-hidden rounded-2xl border-2 border-[#0f3866] bg-[#0f3866] shadow-xl sm:relative sm:rounded-3xl">
              <img
                src="./assets/images/contact-kathmandu.jpg"
                alt="Twilight Himalayan gouache illustration with a glowing vermilion lantern and a paper airplane flying toward distant mountain town lights"
                className="h-[175px] w-full object-cover object-[center_62%] sm:h-[270px] sm:object-[center_58%]"
              />
              <div className="pointer-events-none hidden sm:absolute sm:inset-0 sm:block sm:bg-gradient-to-r sm:from-[#092442]/88 sm:via-[#092442]/55 sm:to-transparent" />
              <div className="bg-[#092442] px-5 py-5 sm:absolute sm:inset-0 sm:flex sm:flex-col sm:justify-center sm:bg-transparent sm:px-12 sm:py-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ffd166] sm:text-xs">Contact</p>
                <h2 className="font-display mt-1.5 max-w-lg text-2xl font-bold leading-tight text-white sm:mt-2 sm:text-4xl">
                  Let’s talk about your next system.
                </h2>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-white/85 sm:mt-2.5 sm:text-sm">
                  Open to senior engineering roles, consulting, and commissioned client builds.
                </p>
              </div>
            </div>
          </Reveal>

          <div className="grid items-start gap-10 md:grid-cols-12">
            <div className="order-2 space-y-5 md:order-1 md:col-span-4 md:pt-12">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#d94f2a]">Direct Email</div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <a href={`mailto:${PROFILE.email}`} className="inline-flex items-center gap-2 text-sm font-semibold text-[#0f3866] hover:text-[#d94f2a]">
                    <Mail size={16} /> {PROFILE.email}
                  </a>
                  <button
                    type="button"
                    onClick={copyEmail}
                    className="inline-flex items-center gap-1 rounded-md border border-[#191c22]/15 bg-white px-2 py-0.5 text-[11px] font-medium text-[#5c626d] transition hover:border-[#0f3866] hover:text-[#0f3866]"
                    aria-label="Copy email address"
                  >
                    {copiedEmail ? <><Check size={11} className="text-emerald-600" /> Copied</> : <><Copy size={11} /> Copy</>}
                  </button>
                </div>
              </div>

              <ul className="space-y-2 border-t border-[#191c22]/10 pt-4 text-xs text-[#464c56]">
                <li className="flex items-start gap-2">
                  <Check size={14} className="mt-0.5 shrink-0 text-[#1b5139]" />
                  <span>Typically replies within 24 hours</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={14} className="mt-0.5 shrink-0 text-[#1b5139]" />
                  <span>NDA-friendly — experienced with enterprise clients</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={14} className="mt-0.5 shrink-0 text-[#1b5139]" />
                  <span>Kathmandu, Nepal ({ktmTime || 'NPT'}) · flexible overlap with US, EU &amp; APAC</span>
                </li>
              </ul>

              <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold text-[#0f3866]">
                <a href={PROFILE.github} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-[#d94f2a]">
                  <Github size={15} /> GitHub
                </a>
                <a href={PROFILE.linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-[#d94f2a]">
                  <Linkedin size={15} /> LinkedIn
                </a>
              </div>
            </div>

            <div className="relative order-1 pt-12 md:order-2 md:col-span-8 md:pt-12">
              <div className="relative">
                {/* Transparent hand-painted Himalayan red panda resting cleanly on the form edge */}
                <img
                  src="./assets/images/panda-peek.png"
                  alt="Friendly Himalayan red panda waving hello"
                  className="pointer-events-none absolute bottom-[calc(100%-5px)] right-4 z-10 w-[112px] select-none sm:bottom-[calc(100%-6px)] sm:right-8 md:w-[156px]"
                />
                <form onSubmit={handleSubmit} className="relative space-y-4 rounded-2xl border border-[#191c22]/10 bg-white p-5 soft-shadow sm:p-8">
            <input type="text" name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))} className="hidden" />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#464c56]">
                Name
                <input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="mt-1.5 h-11 w-full rounded-lg border border-[#191c22]/15 bg-[#faf6ef]/50 px-3 text-base focus:border-[#0f3866] focus:bg-white focus:outline-none sm:h-10 sm:text-sm" />
              </label>
              <label className="block text-xs font-semibold text-[#464c56]">
                Email
                <input type="email" required value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="mt-1.5 h-11 w-full rounded-lg border border-[#191c22]/15 bg-[#faf6ef]/50 px-3 text-base focus:border-[#0f3866] focus:bg-white focus:outline-none sm:h-10 sm:text-sm" />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#464c56]">
                WhatsApp / Mobile <span className="font-normal text-[#5c626d]">(optional)</span>
                <input type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+977 98XXXXXXXX" className="mt-1.5 h-11 w-full rounded-lg border border-[#191c22]/15 bg-[#faf6ef]/50 px-3 text-base focus:border-[#0f3866] focus:bg-white focus:outline-none sm:h-10 sm:text-sm" />
              </label>
              <label className="block text-xs font-semibold text-[#464c56]">
                Topic
                <select value={form.topic} onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))} className="mt-1.5 h-11 w-full rounded-lg border border-[#191c22]/15 bg-[#faf6ef]/50 px-3 text-base focus:border-[#0f3866] focus:bg-white focus:outline-none sm:h-10 sm:text-sm">
                  <option>Senior Engineering Role</option>
                  <option>Architecture / Contract Consulting</option>
                  <option>Production Bug Fix</option>
                  <option>General Hello</option>
                </select>
              </label>
            </div>
            <label className="block text-xs font-semibold text-[#464c56]">
              Message
              <textarea rows={4} required value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} placeholder="A short note about what you’re building or hiring for…" className="mt-1.5 w-full rounded-lg border border-[#191c22]/15 bg-[#faf6ef]/50 p-3 text-base focus:border-[#0f3866] focus:bg-white focus:outline-none sm:text-sm" />
            </label>
            <button type="submit" disabled={formState.status === 'sending'} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0f3866] text-sm font-semibold text-white transition hover:bg-[#092442] disabled:opacity-60">
              <Send size={15} /> {formState.status === 'sending' ? 'Sending…' : 'Send Message'}
            </button>
            {formState.note && (
              <p className={`rounded-lg p-3 text-xs font-medium ${formState.status === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>
                {formState.note}
              </p>
            )}
              </form>
              </div>
            </div>
          </div>
        </section>

        {/* Play Arcade link card — all games now live in one dedicated real-time arcade app */}
        <section id="arena" className="py-16 md:py-24">
          <Reveal>
            <div className="overflow-hidden rounded-3xl border border-[#191c22]/10 bg-[#0f1714] p-6 text-white shadow-xl sm:p-10">
              <div className="grid items-center gap-8 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">Side Project · Real-Time Systems</p>
                  <h2 className="font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
                    All my games now live in Play Arcade
                  </h2>
                  <p className="max-w-xl text-sm leading-relaxed text-zinc-300">
                    Instead of crowding this portfolio, I moved everything into a dedicated zero-signup arcade — <strong className="text-white">31 retro CRT &amp; party games</strong> including alpha-beta Minimax <strong className="text-white">Tic-Tac-Toe &amp; Bagchal</strong>, plus <strong className="text-white">10–30+ player WebSocket rooms</strong> powered by Cloudflare Durable Objects.
                  </p>
                  <a
                    href="https://play.dahalsandesh.com.np"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-full bg-[#d94f2a] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#c04221]"
                  >
                    Open Play Arcade <ArrowUpRight size={16} />
                  </a>
                </div>
                <div className="grid grid-cols-4 gap-2.5 sm:gap-3 lg:col-span-5">
                  {[
                    ['block-drop', 'Block Drop'],
                    ['space-defender', 'Space Defender'],
                    ['bagchal', 'Bagchal'],
                    ['retro-pong', 'Retro Pong'],
                  ].map(([slug, label]) => (
                    <a
                      key={slug}
                      href="https://play.dahalsandesh.com.np"
                      target="_blank"
                      rel="noreferrer"
                      className="group overflow-hidden rounded-2xl border border-white/10 bg-black/30 transition hover:-translate-y-1 hover:ring-2 hover:ring-emerald-400"
                      title={label}
                    >
                      <img src={`/arcade/${slug}.webp`} alt={label} className="aspect-square w-full object-cover" loading="lazy" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-[#191c22]/10 bg-[#f2ebe0] pb-20 pt-7 text-center text-xs text-[#5c626d] sm:py-7">
        <span onClick={handleFooterTap} className="select-none">© {new Date().getFullYear()} {PROFILE.name}</span> · Kathmandu, Nepal
      </footer>

      {adminOpen && (
        <Suspense fallback={null}>
          <AdminModal open={adminOpen} onClose={() => { setAdminOpen(false); if (window.location.hash === '#admin') history.replaceState(null, '', window.location.pathname); }} />
        </Suspense>
      )}

      {/* Subtle single scroll-to-top button once past hero (never collides with text on mobile) */}
      {scrollY > 520 && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-4 right-4 z-40 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#171a21]/15 bg-[#fffcf6]/90 text-[#0f3866] shadow-md backdrop-blur transition hover:-translate-y-0.5 sm:left-4 sm:right-auto sm:h-10 sm:w-10"
          aria-label="Back to top"
        >
          <ArrowUp size={15} />
        </button>
      )}

      <HimalayanCompanion />

      {/* Case Study Drawer/Modal */}
      {selectedProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#092442]/70 p-4 backdrop-blur-sm" onClick={() => setSelectedProject(null)}>
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-8" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#d94f2a]">{selectedProject.kicker}</div>
                <h3 className="font-display mt-1 text-2xl font-bold text-[#0f3866] sm:text-3xl">{selectedProject.name}</h3>
              </div>
              <button type="button" onClick={() => setSelectedProject(null)} className="rounded-full p-2 text-[#5c626d] hover:bg-[#f2ebe0]" aria-label="Close"><X size={18} /></button>
            </div>
            {selectedProject.image && (
              <img src={selectedProject.image} alt={selectedProject.name} className="mt-5 w-full rounded-xl object-cover" />
            )}
            <p className="mt-5 text-sm leading-relaxed text-[#464c56]">{selectedProject.summary}</p>
            <div className="mt-4 rounded-xl bg-[#faf6ef] p-4 text-sm leading-relaxed text-[#191c22]">
              <strong className="text-[#0f3866]">Architecture: </strong>{selectedProject.architecture}
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {selectedProject.tags.map((t) => (
                <span key={t} className="rounded-md bg-[#f2ebe0] px-2.5 py-1 text-xs font-medium text-[#191c22]">{t}</span>
              ))}
            </div>
            {(selectedProject.liveUrl || selectedProject.repoUrl) && (
              <div className="mt-6 flex flex-wrap gap-3 border-t border-[#191c22]/10 pt-5">
                {selectedProject.liveUrl && (
                  <a href={selectedProject.liveUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-[#d94f2a] px-5 py-2 text-xs font-semibold text-white hover:bg-[#b63d1e]">
                    <ExternalLink size={14} /> Open Live
                  </a>
                )}
                {selectedProject.repoUrl && (
                  <a href={selectedProject.repoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-[#0f3866]/25 px-5 py-2 text-xs font-semibold text-[#0f3866]">
                    <Github size={14} /> Source Code
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
