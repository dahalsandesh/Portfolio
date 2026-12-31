import React, { useEffect, useState } from 'react';
import { Cloud, CloudRain, CloudSun, Hand, MapPin, Sun, X } from 'lucide-react';
import { PORTFOLIO_API } from '../data/api.js';

const NOTES = [
  'Namaste from Kathmandu!',
  'Currently shipping enterprise workforce software (NDA).',
  'All tenants isolated. Sleep easy.',
  'Try the interactive Engineering Lab above!',
];

function weatherMeta(code) {
  if (code === undefined || code === null) return { text: '', Icon: Cloud };
  if (code === 0) return { text: 'Clear', Icon: Sun };
  if (code <= 3) return { text: 'Partly cloudy', Icon: CloudSun };
  if (code >= 51 && code <= 82) return { text: 'Rain', Icon: CloudRain };
  return { text: 'Cloudy', Icon: Cloud };
}

function greetingForHour(h) {
  if (h < 5) return 'Working late';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 22) return 'Good evening';
  return 'Late-night visit';
}

// Clean, refined Kathmandu live-weather & visitor greeting widget (zero awkward cartoon shapes).
export default function HimalayanCompanion() {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [noteIdx, setNoteIdx] = useState(0);
  const [waves, setWaves] = useState(() => Number(localStorage.getItem('sd_waves') || 0));
  const [ktm, setKtm] = useState(null);
  const [visitor, setVisitor] = useState(null);

  useEffect(() => {
    let active = true;
    fetch('https://api.open-meteo.com/v1/forecast?latitude=27.7172&longitude=85.3240&current=temperature_2m,weather_code')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.current) setKtm({ temp: Math.round(d.current.temperature_2m), code: d.current.weather_code });
      })
      .catch(() => {});

    fetch('https://ipapi.co/json/')
      .then((r) => (r.ok ? r.json() : null))
      .then(async (geo) => {
        if (!active) return;
        const tz = geo?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false }).format(new Date()));
        const timeStr = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date());
        let temp = null;
        let code = null;
        if (geo?.latitude && geo?.longitude) {
          try {
            const w = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${geo.latitude}&longitude=${geo.longitude}&current=temperature_2m,weather_code`).then((r) => (r.ok ? r.json() : null));
            if (w?.current) { temp = Math.round(w.current.temperature_2m); code = w.current.weather_code; }
          } catch { /* ignore */ }
        }
        if (active) setVisitor({ city: geo?.city || '', country: geo?.country_name || '', greeting: greetingForHour(hour), timeStr, temp, code });
      })
      .catch(() => {
        if (!active) return;
        const d = new Date();
        setVisitor({ city: '', country: '', greeting: greetingForHour(d.getHours()), timeStr: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }), temp: null, code: null });
      });

    fetch(`${PORTFOLIO_API}/api/stats`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && typeof d?.waves === 'number') {
          setWaves((prev) => Math.max(prev, d.waves));
        }
      })
      .catch(() => {});

    return () => { active = false; };
  }, []);

  if (dismissed) return null;

  const wave = () => {
    setNoteIdx((i) => (i + 1) % NOTES.length);
    setWaves((w) => {
      const next = w + 1;
      try { localStorage.setItem('sd_waves', String(next)); } catch { /* ignore */ }
      return next;
    });
    fetch(`${PORTFOLIO_API}/api/stats/wave`, { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (typeof d?.waves === 'number') setWaves(d.waves);
      })
      .catch(() => {});
  };

  const kW = weatherMeta(ktm?.code);
  const vW = weatherMeta(visitor?.code);
  const KIcon = kW.Icon;
  const VIcon = vW.Icon;

  return (
    <div className="fixed bottom-3 right-3 z-40 flex flex-col items-end gap-2 sm:bottom-4 sm:right-4">
      {open && (
        <div className="w-[min(18rem,calc(100vw-1.5rem))] rounded-2xl border border-[#171a21]/10 bg-[#fffcf6] p-4 text-xs shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-display text-base font-bold text-[#0f3866]">{visitor?.greeting || 'Namaste'}</div>
              {(visitor?.city || visitor?.country) && (
                <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#565d68]">
                  <MapPin size={10} className="text-[#c84422]" />
                  {[visitor.city, visitor.country].filter(Boolean).join(', ')}
                  {visitor.timeStr ? ` · ${visitor.timeStr}` : ''}
                </div>
              )}
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded p-0.5 text-[#565d68] hover:bg-[#f2ebe0]" aria-label="Minimize">
              <X size={14} />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl bg-[#f2ebe0]/75 p-2.5">
              <div className="text-[#565d68]">Kathmandu</div>
              <div className="mt-0.5 inline-flex items-center gap-1 font-bold text-[#0f3866]">
                <KIcon size={12} /> {ktm ? `${ktm.temp}°C · ${kW.text}` : '—'}
              </div>
            </div>
            <div className="rounded-xl bg-[#f2ebe0]/75 p-2.5">
              <div className="text-[#565d68]">Your city</div>
              <div className="mt-0.5 inline-flex items-center gap-1 font-bold text-[#1b5139]">
                <VIcon size={12} /> {visitor?.temp !== null && visitor?.temp !== undefined ? `${visitor.temp}°C` : visitor?.timeStr || '—'}
              </div>
            </div>
          </div>

          <p className="mt-3 rounded-xl bg-white px-3 py-2 text-[11px] text-[#171a21] ring-1 ring-[#171a21]/8">
            {NOTES[noteIdx]}
          </p>

          <div className="mt-3 flex items-center justify-between">
            <button type="button" onClick={wave} className="inline-flex items-center gap-1.5 rounded-full bg-[#c84422] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#a63518] active:scale-95">
              <Hand size={12} /> Say hi {waves > 0 ? `(${waves})` : ''}
            </button>
            <button type="button" onClick={() => setDismissed(true)} className="text-[10px] text-[#565d68] hover:underline">
              Hide
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#171a21]/12 bg-[#fffcf6]/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#0f3866] shadow-lg backdrop-blur transition hover:-translate-y-0.5 sm:gap-2 sm:px-3.5 sm:py-2 sm:text-xs"
        aria-label="Open Kathmandu live status"
      >
        <KIcon size={14} className="text-[#c84422]" />
        <span className="font-mono-tech text-[10px] sm:text-[11px]">{ktm ? `${ktm.temp}°C KTM` : 'KTM'}</span>
      </button>
    </div>
  );
}
