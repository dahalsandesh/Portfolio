import React, { useMemo, useState } from 'react';
import { CheckCircle2, Cpu, Database, Layers, Play, ShieldAlert, ShieldCheck, Wand2, Zap } from 'lucide-react';

// --- 1. Concurrency / Double-Booking Simulator ---
function ConcurrencyLab() {
  const [strategy, setStrategy] = useState('atomic'); // 'naive' | 'atomic'
  const [running, setRunning] = useState(false);
  const [events, setEvents] = useState([]);

  const fireBurst = () => {
    setRunning(true);
    const results = [];
    let winnerAssigned = false;
    const baseMs = 12;

    for (let i = 1; i <= 8; i += 1) {
      const startMs = Math.round(Math.random() * 14);
      const dbMs = baseMs + Math.round(Math.random() * 28);
      let status;
      let note;

      if (strategy === 'naive') {
        // Check-then-insert race window: requests arriving before first commit all read "empty"
        if (startMs < 11) {
          status = 201;
          note = 'DOUBLE-BOOKED (stale read)';
        } else {
          status = 409;
          note = 'Saw committed row';
        }
      } else {
        if (!winnerAssigned) {
          winnerAssigned = true;
          status = 201;
          note = 'Exclusion lock acquired & committed';
        } else {
          status = 409;
          note = 'Blocked by EXCLUDE USING gist';
        }
      }
      results.push({ id: i, user: `client_${i}`, startMs, endMs: startMs + dbMs, status, note });
    }
    results.sort((a, b) => a.startMs - b.startMs);
    setTimeout(() => {
      setEvents(results);
      setRunning(false);
    }, 260);
  };

  const accepted = events.filter((e) => e.status === 201).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="grid w-full grid-cols-2 rounded-lg bg-[#f2ebe0] p-1 text-[11px] font-semibold sm:inline-flex sm:w-auto sm:text-xs">
          <button type="button" onClick={() => { setStrategy('naive'); setEvents([]); }} className={`rounded-md px-2.5 py-2 transition sm:px-3 sm:py-1.5 ${strategy === 'naive' ? 'bg-white text-rose-700 shadow-sm' : 'text-[#565d68]'}`}>
            <span className="sm:hidden">Naive Race</span>
            <span className="hidden sm:inline">Naive Check-Then-Insert</span>
          </button>
          <button type="button" onClick={() => { setStrategy('atomic'); setEvents([]); }} className={`rounded-md px-2.5 py-2 transition sm:px-3 sm:py-1.5 ${strategy === 'atomic' ? 'bg-[#0f3866] text-white shadow-sm' : 'text-[#565d68]'}`}>
            <span className="sm:hidden">Atomic Lock</span>
            <span className="hidden sm:inline">Atomic Postgres Lock</span>
          </button>
        </div>
        <button type="button" onClick={fireBurst} disabled={running} className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#c84422] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#a63518] disabled:opacity-60 sm:w-auto sm:py-2">
          <Play size={13} /> {running ? 'Simulating…' : 'Fire 8 Concurrent Requests'}
        </button>
      </div>

      {events.length > 0 ? (
        <div className="space-y-3">
          <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold ${accepted > 1 ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'}`}>
            <span>
              {accepted > 1
                ? `Race condition triggered: ${accepted} clients booked the SAME 17:00 court slot.`
                : 'Integrity preserved: exactly 1 client won the slot, 7 cleanly rejected with HTTP 409.'}
            </span>
            <span className="font-mono-tech">{accepted} × 201 · {events.length - accepted} × 409</span>
          </div>

          <div className="space-y-2 rounded-xl border border-[#171a21]/10 bg-[#092442] p-3.5 font-mono-tech text-[11px] text-[#faf6ef] sm:p-4">
            {events.map((ev) => (
              <div key={ev.id} className="grid grid-cols-12 items-center gap-x-2 gap-y-1">
                <span className="col-span-3 text-white/75 sm:col-span-2">{ev.user}</span>
                <div className="relative col-span-6 h-2.5 overflow-hidden rounded bg-white/10 sm:col-span-4">
                  <div
                    className={`absolute bottom-0 top-0 rounded ${ev.status === 201 ? (accepted > 1 ? 'bg-rose-500' : 'bg-emerald-400') : 'bg-amber-400/70'}`}
                    style={{ left: `${ev.startMs * 1.4}%`, width: `${Math.max(12, (ev.endMs - ev.startMs) * 1.3)}%` }}
                  />
                </div>
                <span className={`col-span-3 text-right font-bold sm:col-span-2 sm:text-left ${ev.status === 201 ? (accepted > 1 ? 'text-rose-400' : 'text-emerald-300') : 'text-amber-300'}`}>
                  {ev.status}
                </span>
                <span className="col-span-12 truncate text-[10px] text-white/60 sm:col-span-4 sm:text-right sm:text-[11px] sm:text-white/65">{ev.note}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <pre className="overflow-x-auto rounded-xl bg-[#092442] p-3.5 font-mono-tech text-[10px] leading-relaxed text-[#faf6ef] sm:p-4 sm:text-[11px]">
{strategy === 'atomic'
  ? `-- Zero race conditions even across multiple API containers
ALTER TABLE venue_bookings ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (court_id WITH =, tsrange(start_at, end_at, '[)') WITH &&)
  WHERE (status IN ('held', 'confirmed'));`
  : `// Broken under concurrency: two requests pass SELECT before either INSERT commits
const existing = await db.findOne({ courtId, slot: '17:00' });
if (!existing) await db.insert({ courtId, slot: '17:00', userId }); // RACE!`}
        </pre>
      )}
    </div>
  );
}

// --- 2. Multi-Worker Shift Constraint Solver ---
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SHIFTS = [
  { id: 'off', label: '—', hrs: 0, start: null, end: null, cls: 'bg-[#f2ebe0] text-[#565d68]' },
  { id: 'am', label: 'AM', hrs: 8, start: 6, end: 14, cls: 'bg-[#0f3866] text-white' },
  { id: 'pm', label: 'PM', hrs: 8, start: 14, end: 22, cls: 'bg-[#1b5139] text-white' },
  { id: 'nt', label: 'NT', hrs: 10, start: 22, end: 32, cls: 'bg-[#c84422] text-white' },
];
const STAFF = ['A. Roy', 'M. Patel', 'S. Lim'];

function ShiftSolverLab() {
  const [grid, setGrid] = useState([
    ['am', 'am', 'nt', 'am', 'pm', 'off', 'off'], // Intentional clopening NT->AM
    ['pm', 'pm', 'pm', 'pm', 'pm', 'pm', 'off'], // Intentional OT 48h
    ['off', 'nt', 'off', 'nt', 'off', 'nt', 'am'],
  ]);

  const cycle = (r, c) => {
    const order = SHIFTS.map((s) => s.id);
    setGrid((g) => g.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? order[(order.indexOf(v) + 1) % order.length] : v)) : row)));
  };

  const analysis = useMemo(() => {
    const conflicts = [];
    grid.forEach((row, r) => {
      const hrs = row.reduce((s, id) => s + SHIFTS.find((x) => x.id === id).hrs, 0);
      if (hrs > 40) conflicts.push(`${STAFF[r]}: Overtime (${hrs}h > 40h cap)`);
      for (let c = 1; c < 7; c += 1) {
        const prev = SHIFTS.find((x) => x.id === row[c - 1]);
        const curr = SHIFTS.find((x) => x.id === row[c]);
        if (prev.end && curr.start !== null && 24 + curr.start - prev.end < 11) {
          conflicts.push(`${STAFF[r]}: <11h rest gap (${DAYS[c - 1]} ${prev.label} → ${DAYS[c]} ${curr.label})`);
        }
      }
    });
    for (let c = 0; c < 7; c += 1) {
      if (!grid.some((row) => row[c] === 'nt')) conflicts.push(`${DAYS[c]}: Missing Night coverage`);
    }
    return conflicts;
  }, [grid]);

  const autoSolve = () => {
    setGrid([
      ['am', 'am', 'am', 'am', 'am', 'off', 'off'],
      ['pm', 'pm', 'pm', 'pm', 'off', 'nt', 'off'],
      ['nt', 'nt', 'nt', 'nt', 'nt', 'off', 'nt'],
    ].map((r, i) => (i === 2 ? ['nt', 'nt', 'off', 'nt', 'nt', 'off', 'off'] : i === 1 ? ['pm', 'pm', 'nt', 'off', 'pm', 'nt', 'off'] : ['am', 'am', 'pm', 'am', 'off', 'am', 'nt'])));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#565d68]">Click cells to toggle shifts — checks <strong>40h OT cap</strong>, <strong>11h rest gap</strong>, and <strong>daily Night coverage</strong>:</p>
        <button type="button" onClick={autoSolve} className="inline-flex items-center gap-1.5 rounded-full bg-[#1b5139] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90">
          <Wand2 size={13} /> Auto-Solve Schedule
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] border-separate border-spacing-1.5 text-xs">
          <thead>
            <tr className="text-[10px] font-semibold uppercase text-[#565d68]">
              <th className="text-left pl-1">Staff</th>
              {DAYS.map((d) => <th key={d} className="text-center">{d}</th>)}
              <th className="text-right pr-1">Hours</th>
            </tr>
          </thead>
          <tbody>
            {grid.map((row, r) => {
              const hrs = row.reduce((s, id) => s + SHIFTS.find((x) => x.id === id).hrs, 0);
              return (
                <tr key={STAFF[r]}>
                  <td className="pl-1 font-semibold text-[#0f3866]">{STAFF[r]}</td>
                  {row.map((cell, c) => {
                    const s = SHIFTS.find((x) => x.id === cell);
                    return (
                      <td key={c}>
                        <button type="button" onClick={() => cycle(r, c)} className={`h-9 w-full rounded-lg font-mono-tech text-[11px] font-bold transition hover:opacity-90 ${s.cls}`}>
                          {s.label}
                        </button>
                      </td>
                    );
                  })}
                  <td className={`pr-1 text-right font-mono-tech font-bold ${hrs > 40 ? 'text-rose-600' : 'text-[#1b5139]'}`}>{hrs}h</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className={`rounded-xl px-4 py-3 text-xs ${analysis.length === 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
        {analysis.length === 0 ? (
          <span className="inline-flex items-center gap-1.5 font-semibold"><CheckCircle2 size={14} /> All constraints satisfied — 0 overtime, valid rest gaps, full night coverage.</span>
        ) : (
          <div className="space-y-1">
            <div className="font-bold">{analysis.length} constraint violation{analysis.length > 1 ? 's' : ''}:</div>
            <ul className="list-disc pl-4 text-[11px]">{analysis.slice(0, 4).map((a) => <li key={a}>{a}</li>)}</ul>
          </div>
        )}
      </div>
    </div>
  );
}

// --- 3. Multi-Tenant RLS / Security Gate Simulator ---
function RlsSecurityLab() {
  const [scenario, setScenario] = useState('spoof');
  const data = {
    valid_a: {
      jwt: 'sub:usr_12  tenant:org_himal  role:admin',
      query: 'SELECT id, amount FROM payroll WHERE tenant_id = current_tenant();',
      allowed: true,
      result: '200 OK · Returned 4 rows strictly from org_himal.',
    },
    staff_b: {
      jwt: 'sub:usr_88  tenant:org_lumbini  role:staff',
      query: 'SELECT id, amount FROM payroll WHERE tenant_id = current_tenant();',
      allowed: false,
      result: '403 Forbidden · RBAC gate blocked payroll:read for role=staff.',
    },
    spoof: {
      jwt: 'sub:usr_88  tenant:org_lumbini  role:admin  [Header: x-tenant=org_himal]',
      query: "SELECT * FROM invoices WHERE tenant_id = 'org_himal';",
      allowed: false,
      result: '403 / 0 Rows · Untrusted header ignored; Postgres RLS enforced org_lumbini.',
    },
  }[scenario];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          ['valid_a', 'Valid Tenant A Admin'],
          ['staff_b', 'Tenant B Staff → Payroll'],
          ['spoof', 'Spoofed Cross-Tenant Header'],
        ].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setScenario(id)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${scenario === id ? 'bg-[#0f3866] text-white' : 'bg-[#f2ebe0] text-[#171a21] hover:bg-[#e7decb]'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {[
          ['1. JWT Verified', data.jwt, true],
          ['2. RBAC & RLS Gate', scenario === 'valid_a' ? 'Policy matched · org_himal' : 'Policy denied cross-scope / role', data.allowed],
          ['3. Response', data.result, data.allowed],
        ].map(([title, body, ok]) => (
          <div key={title} className={`rounded-xl border p-3.5 ${ok ? 'border-emerald-200 bg-emerald-50/70' : 'border-rose-200 bg-rose-50/70'}`}>
            <div className={`inline-flex items-center gap-1 text-[11px] font-bold ${ok ? 'text-emerald-800' : 'text-rose-800'}`}>
              {ok ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />} {title}
            </div>
            <p className="mt-1.5 font-mono-tech text-[10px] leading-relaxed text-[#171a21]">{body}</p>
          </div>
        ))}
      </div>

      <pre className="overflow-x-auto rounded-xl bg-[#092442] p-4 font-mono-tech text-[11px] leading-relaxed text-[#faf6ef]">
{`-- Transaction-scoped tenant context + hard Postgres RLS (zero middleware-only leaks)
BEGIN;
  SET LOCAL app.tenant_id = '${scenario === 'valid_a' ? 'org_himal' : 'org_lumbini'}';
  ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
  CREATE POLICY tenant_isolation ON invoices
    USING (tenant_id = current_setting('app.tenant_id', true));

-- Client query attempted:
${data.query}
COMMIT;`}
      </pre>
    </div>
  );
}

// --- 4. Real OBD-II Hex Frame Decoder (DriveCockpit) ---
const PID_PRESETS = [
  { label: 'RPM (0x0C)', hex: '41 0C 1F 40' },
  { label: 'Speed (0x0D)', hex: '41 0D 52' },
  { label: 'Coolant (0x05)', hex: '41 05 84' },
  { label: 'Voltage (0x42)', hex: '41 42 36 B0' },
];

function ObdHexLab() {
  const [hex, setHex] = useState('41 0C 1F 40');
  const parsed = useMemo(() => {
    const parts = hex.trim().toUpperCase().split(/\s+/);
    if (parts[0] !== '41' || parts.length < 3) return { ok: false, msg: 'Expected Mode 01 response starting with "41"' };
    const pid = parts[1];
    const a = parseInt(parts[2], 16);
    const b = parts[3] ? parseInt(parts[3], 16) : 0;
    if (Number.isNaN(a)) return { ok: false, msg: 'Invalid hex byte' };
    if (pid === '0C') return { ok: true, name: 'Engine RPM', formula: `((${a} × 256) + ${b}) ÷ 4`, val: `${(((a * 256) + b) / 4).toFixed(0)} RPM`, pct: Math.min(1, ((a * 256 + b) / 4) / 6500) };
    if (pid === '0D') return { ok: true, name: 'Vehicle Speed', formula: `A = ${a}`, val: `${a} km/h`, pct: Math.min(1, a / 200) };
    if (pid === '05') return { ok: true, name: 'Coolant Temp', formula: `${a} − 40`, val: `${a - 40} °C`, pct: Math.min(1, Math.max(0, (a - 40) / 130)) };
    if (pid === '42') return { ok: true, name: 'Control Module Voltage', formula: `((${a} × 256) + ${b}) ÷ 1000`, val: `${((a * 256 + b) / 1000).toFixed(2)} V`, pct: Math.min(1, (a * 256 + b) / 16000) };
    return { ok: false, msg: `PID 0x${pid} not in preset decoder (try 0C, 0D, 05, 42)` };
  }, [hex]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {PID_PRESETS.map((p) => (
          <button key={p.hex} type="button" onClick={() => setHex(p.hex)} className={`rounded-full px-3 py-1 font-mono-tech text-[11px] font-semibold ${hex === p.hex ? 'bg-[#0f3866] text-white' : 'bg-[#f2ebe0] text-[#171a21]'}`}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-12">
        <div className="space-y-2 md:col-span-6">
          <label className="block text-xs font-semibold text-[#565d68]">
            Raw ELM327 Hex Frame (editable)
            <input value={hex} onChange={(e) => setHex(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#171a21]/15 bg-[#092442] px-4 font-mono-tech text-sm font-bold text-[#faf6ef] focus:outline-none" />
          </label>
          <p className="text-[11px] text-[#565d68]">Edit bytes <code className="font-mono-tech">A</code> / <code className="font-mono-tech">B</code> live to verify bit-level PID decoding used inside <strong>DriveCockpit</strong>.</p>
        </div>
        <div className="flex flex-col justify-center rounded-xl bg-[#faf6ef] p-5 md:col-span-6">
          {parsed.ok ? (
            <>
              <div className="text-[11px] font-semibold uppercase text-[#565d68]">{parsed.name}</div>
              <div className="font-display mt-0.5 text-3xl font-bold text-[#0f3866]">{parsed.val}</div>
              <div className="mt-1 font-mono-tech text-[11px] text-[#565d68]">Formula: {parsed.formula}</div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#e6dfd2]">
                <div className={`h-full transition-all duration-300 ${parsed.pct > 0.85 ? 'bg-rose-600' : 'bg-[#c84422]'}`} style={{ width: `${parsed.pct * 100}%` }} />
              </div>
            </>
          ) : (
            <div className="text-xs font-semibold text-rose-700">{parsed.msg}</div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- 5. FEFO Batch Allocation Engine (PharmacyPulse) ---
const BATCHES = [
  { id: 'B-09', exp: 'Expired (-12d)', qty: 20, costPaisa: 1200, expired: true },
  { id: 'B-14', exp: '18 days left', qty: 15, costPaisa: 1250, expired: false },
  { id: 'B-21', exp: '95 days left', qty: 40, costPaisa: 1300, expired: false },
  { id: 'B-30', exp: '420 days left', qty: 60, costPaisa: 1350, expired: false },
];

function FefoAllocatorLab() {
  const [reqQty, setReqQty] = useState(30);
  const alloc = useMemo(() => {
    let rem = reqQty;
    let totalPaisa = 0;
    const rows = BATCHES.map((b) => {
      if (b.expired || rem <= 0) return { ...b, taken: 0 };
      const taken = Math.min(b.qty, rem);
      rem -= taken;
      totalPaisa += taken * b.costPaisa;
      return { ...b, taken };
    });
    return { rows, totalPaisa, shortage: rem };
  }, [reqQty]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-3 text-xs font-semibold">
          <span>Dispense Qty: <strong className="font-mono-tech text-[#0f3866]">{reqQty} units</strong></span>
          <input type="range" min="1" max="130" value={reqQty} onChange={(e) => setReqQty(Number(e.target.value))} className="w-40 accent-[#0f3866]" />
        </label>
        <div className="font-mono-tech text-xs font-bold text-[#1b5139]">
          COGS: NPR {(alloc.totalPaisa / 100).toFixed(2)} <span className="text-[10px] font-normal text-[#565d68]">({alloc.totalPaisa} paisa)</span>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-4">
        {alloc.rows.map((b) => (
          <div key={b.id} className={`rounded-xl border p-3 text-xs ${b.expired ? 'border-rose-200 bg-rose-50/70' : b.taken > 0 ? 'border-[#0f3866] bg-[#0f3866]/5' : 'border-[#171a21]/10 bg-[#faf6ef]'}`}>
            <div className="flex justify-between font-mono-tech font-bold">
              <span>{b.id}</span>
              <span className={b.expired ? 'text-rose-700' : 'text-[#565d68]'}>{b.expired ? 'SKIP' : `−${b.taken}`}</span>
            </div>
            <div className="mt-1 text-[10px] text-[#565d68]">{b.exp}</div>
            <div className="mt-1 font-mono-tech text-[10px]">Stock: {b.qty} · {(b.costPaisa / 100).toFixed(2)}</div>
          </div>
        ))}
      </div>

      {alloc.shortage > 0 && (
        <div className="rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
          Insufficient valid non-expired stock — short by {alloc.shortage} units (expired batch B-09 protected from dispensing).
        </div>
      )}

      <pre className="overflow-x-auto rounded-xl bg-[#092442] p-4 font-mono-tech text-[11px] leading-relaxed text-[#faf6ef]">
{`// Why integer paisa instead of JS floats:
// 0.1 + 0.2 === 0.30000000000000004  (ledger drift!)
// 10 + 20   === 30 paisa             (exact!)
// Atomic conditional deduction prevents negative stock under concurrent POS bills:
UPDATE batches SET qty = qty - $1 WHERE id = $2 AND qty >= $1 AND expires_at > NOW();`}
      </pre>
    </div>
  );
}

export default function InteractiveWorkbench() {
  const [tab, setTab] = useState('concurrency');
  const tabs = [
    ['concurrency', 'Race Conditions', Zap],
    ['shifts', 'Shift Solver', Layers],
    ['rls', 'Tenant Security', ShieldCheck],
    ['obd', 'OBD-II Hex Lab', Cpu],
    ['fefo', 'FEFO Allocator', Database],
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-[#171a21]/10 bg-white soft-shadow">
      <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto border-b border-[#171a21]/10 bg-[#f6f0e5] px-3 py-2.5 sm:flex-wrap sm:px-6">
        {tabs.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition sm:px-3.5 ${
              tab === id ? 'bg-white text-[#0f3866] shadow-sm ring-1 ring-[#171a21]/10' : 'text-[#565d68] hover:text-[#171a21]'
            }`}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      <div className="p-4 sm:p-8">
        {tab === 'concurrency' && <ConcurrencyLab />}
        {tab === 'shifts' && <ShiftSolverLab />}
        {tab === 'rls' && <RlsSecurityLab />}
        {tab === 'obd' && <ObdHexLab />}
        {tab === 'fefo' && <FefoAllocatorLab />}
      </div>
    </div>
  );
}
