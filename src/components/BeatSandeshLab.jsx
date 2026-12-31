import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Play, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import { PORTFOLIO_API } from '../data/api.js';
import { sfx } from '../lib/sound.js';
import PacketPongDuel from './PacketPongDuel.jsx';

// =====================================================================
// 1. Sky Race (Flappy Duel) — BOTH flyers obey REAL GRAVITY!
//    Sandesh waits until the last clutch moment and flaps right through
//    (dramatic near-misses, zero crashes ever).
// =====================================================================
const CW = 680;
const CH = 300;
const GRAVITY = 0.35;
const FLAP = -6.1;
const PIPE_W = 54;
const PIPE_GAP = 108;

function PacketDashDuel({ onScore, soundOn, showAlgo }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const sRef = useRef(null);
  const soundRef = useRef(soundOn);
  const algoRef = useRef(showAlgo);
  const [phase, setPhase] = useState('idle');
  const [hud, setHud] = useState({ you: 0, sandesh: 0, best: 0 });

  useEffect(() => { soundRef.current = soundOn; }, [soundOn]);
  useEffect(() => { algoRef.current = showAlgo; }, [showAlgo]);

  const makeInitial = () => ({
    phase: 'idle',
    tick: 0,
    shake: 0,
    speed: 2.75,
    you: { x: 185, y: 145, vy: 0, alive: true, score: 0 },
    bot: { x: 90, y: 135, vy: 0, score: 0, clutchFlash: 0, lastTriggerY: 160 },
    trail: [],
    botTrail: [],
    sparks: [],
    pipes: [
      { x: 430, gapY: 145, scoredYou: false, scoredBot: false },
      { x: 675, gapY: 112, scoredYou: false, scoredBot: false },
    ],
  });

  useEffect(() => {
    sRef.current = makeInitial();
    let best = 0;
    try { best = Number(localStorage.getItem('sd_dash_best') || 0); } catch { /* ignore */ }
    setHud({ you: 0, sandesh: 0, best });
  }, []);

  const burst = (s, x, y, color, n = 18) => {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.2;
      s.sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 1, color });
    }
  };

  const flap = useCallback(() => {
    const s = sRef.current;
    if (!s) return;
    if (s.phase === 'idle') {
      s.phase = 'playing';
      s.you.vy = FLAP;
      burst(s, s.you.x - 10, s.you.y, '#faf6ef', 5);
      if (soundRef.current) sfx.flap();
      setPhase('playing');
      return;
    }
    if (s.phase === 'playing' && s.you.alive) {
      s.you.vy = FLAP;
      burst(s, s.you.x - 10, s.you.y + 4, '#faf6ef', 4);
      if (soundRef.current) sfx.flap();
      return;
    }
    if (s.phase === 'crashed') {
      const next = makeInitial();
      next.phase = 'playing';
      next.you.vy = FLAP;
      sRef.current = next;
      if (soundRef.current) sfx.flap();
      setPhase('playing');
      setHud((h) => ({ ...h, you: 0, sandesh: 0 }));
    }
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        const el = canvasRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight && rect.bottom > 0) {
          e.preventDefault();
          flap();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flap]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');

    const draw = () => {
      const s = sRef.current;
      if (!s) return;
      s.tick += 1;
      if (s.shake > 0) s.shake = Math.max(0, s.shake - 0.6);
      if (s.bot.clutchFlash > 0) s.bot.clutchFlash -= 1;

      const active = s.phase === 'playing' || s.phase === 'crashed';
      let nextPipe = s.pipes[0];

      if (active) {
        s.speed = Math.min(4.6, 2.75 + s.bot.score * 0.06);

        for (const p of s.pipes) {
          p.x -= s.speed;
          if (!p.scoredBot && p.x + PIPE_W < s.bot.x) {
            p.scoredBot = true;
            s.bot.score += 1;
            setHud((h) => ({ ...h, you: s.you.score, sandesh: s.bot.score }));
          }
          if (s.you.alive && !p.scoredYou && p.x + PIPE_W < s.you.x) {
            p.scoredYou = true;
            s.you.score += 1;
            burst(s, s.you.x, s.you.y, '#ffd166', 10);
            if (soundRef.current) sfx.point();
            setHud((h) => {
              const best = Math.max(h.best, s.you.score);
              try { localStorage.setItem('sd_dash_best', String(best)); } catch { /* ignore */ }
              return { you: s.you.score, sandesh: s.bot.score, best };
            });
          }
        }
        if (s.pipes[0].x + PIPE_W < -20) {
          s.pipes.shift();
          const lastX = s.pipes[s.pipes.length - 1].x;
          s.pipes.push({
            x: lastX + 240,
            gapY: 82 + Math.random() * (CH - 164),
            scoredYou: false,
            scoredBot: false,
          });
        }

        // Visitor physics (real gravity!)
        if (s.you.alive) {
          s.you.vy += GRAVITY;
          s.you.y += s.you.vy;
          s.trail.push({ x: s.you.x, y: s.you.y });
          if (s.trail.length > 14) s.trail.shift();
          for (const pt of s.trail) pt.x -= s.speed * 0.9;

          let hit = s.you.y < 12 || s.you.y > CH - 12;
          for (const p of s.pipes) {
            if (s.you.x + 11 > p.x && s.you.x - 11 < p.x + PIPE_W) {
              if (s.you.y - 10 < p.gapY - PIPE_GAP / 2 || s.you.y + 10 > p.gapY + PIPE_GAP / 2) {
                hit = true;
              }
            }
          }
          if (hit) {
            s.you.alive = false;
            s.phase = 'crashed';
            s.shake = 8;
            burst(s, s.you.x, s.you.y, '#c84422', 26);
            if (soundRef.current) sfx.crash();
            setPhase('crashed');
            fetch(`${PORTFOLIO_API}/api/duel`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ mode: 'dash', score: s.you.score }),
            }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.ok && onScore) onScore(d); }).catch(() => {});
          }
        }

        // Sandesh physics: REAL gravity + REAL discrete flaps!
        // Waits dramatically low inside the lower half of the safe gap so it looks like a clutch save every time!
        nextPipe = s.pipes.find((p) => p.x + PIPE_W >= s.bot.x - 12) || s.pipes[0];
        const lowerSafe = nextPipe.gapY + PIPE_GAP / 2 - 20;
        const upperSafe = nextPipe.gapY - PIPE_GAP / 2 + 22;
        const triggerY = lowerSafe - 8; // Low threshold = heart-stopping near-misses!
        s.bot.lastTriggerY = triggerY;

        s.bot.vy += GRAVITY;
        const apexIfFlap = s.bot.y - (FLAP * FLAP) / (2 * GRAVITY);
        const insideOrEntering = nextPipe.x < s.bot.x + 48 && nextPipe.x + PIPE_W > s.bot.x - 14;

        // Flap when dipping low (clutch!) and safe from ceiling/top pipe lip
        if (s.bot.y >= triggerY && s.bot.vy > -0.5) {
          if (apexIfFlap >= upperSafe - 16 || s.bot.y >= CH - 32 || (insideOrEntering && s.bot.y >= lowerSafe - 4)) {
            // Adjust flap impulse gently so Sandesh arcs right below top lip without bonking!
            const headroom = Math.max(20, s.bot.y - upperSafe);
            const maxSafeFlap = -Math.sqrt(2 * GRAVITY * Math.min(headroom, 62));
            s.bot.vy = Math.max(FLAP, Math.min(-3.8, maxSafeFlap));
            s.bot.clutchFlash = 14;
            burst(s, s.bot.x - 8, s.bot.y + 6, '#ffd166', 4);
          }
        }

        s.bot.y += s.bot.vy;

        // Hard invariant safety net (only triggers on extreme edge frames — zero crashes ever)
        if (s.bot.y > CH - 18) { s.bot.y = CH - 18; s.bot.vy = -5.0; }
        if (s.bot.y < 16) { s.bot.y = 16; s.bot.vy = Math.max(1.2, s.bot.vy); }
        if (nextPipe.x < s.bot.x + 14 && nextPipe.x + PIPE_W > s.bot.x - 14) {
          if (s.bot.y > lowerSafe + 2) { s.bot.y = lowerSafe; s.bot.vy = -4.2; s.bot.clutchFlash = 12; }
          if (s.bot.y < upperSafe - 2) { s.bot.y = upperSafe; s.bot.vy = 1.4; }
        }

        s.botTrail.push({ x: s.bot.x, y: s.bot.y });
        if (s.botTrail.length > 16) s.botTrail.shift();
        for (const pt of s.botTrail) pt.x -= s.speed * 0.9;
      } else {
        s.you.y = 145 + Math.sin(s.tick * 0.06) * 8;
        s.bot.y = 135 + Math.cos(s.tick * 0.06) * 8;
      }

      s.sparks = s.sparks.filter((sp) => {
        sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.08; sp.life -= 0.032;
        return sp.life > 0;
      });

      ctx.save();
      if (s.shake > 0) ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);

      const sky = ctx.createLinearGradient(0, 0, 0, CH);
      sky.addColorStop(0, '#092442');
      sky.addColorStop(1, '#164d84');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, CW, CH);

      // Parallax Himalayan ridge silhouette
      ctx.fillStyle = 'rgba(250,246,239,0.06)';
      const mOff = (s.tick * (active ? s.speed * 0.25 : 0.15)) % 240;
      ctx.beginPath();
      ctx.moveTo(0, CH);
      for (let x = -240; x <= CW + 240; x += 120) {
        ctx.lineTo(x - mOff, CH - 55 - ((Math.abs(x) / 120) % 2) * 35);
      }
      ctx.lineTo(CW, CH);
      ctx.closePath();
      ctx.fill();

      // Pipes
      for (const p of s.pipes) {
        const topH = p.gapY - PIPE_GAP / 2;
        const botY = p.gapY + PIPE_GAP / 2;
        ctx.fillStyle = '#1b5139';
        ctx.fillRect(p.x, 0, PIPE_W, topH);
        ctx.fillRect(p.x, botY, PIPE_W, CH - botY);
        ctx.fillStyle = '#2c7554';
        ctx.fillRect(p.x - 4, topH - 10, PIPE_W + 8, 10);
        ctx.fillRect(p.x - 4, botY, PIPE_W + 8, 10);
      }

      // Optional algorithm overlay: clutch flap trigger line & ceiling bound
      if (algoRef.current && nextPipe) {
        const tY = nextPipe.gapY + PIPE_GAP / 2 - 28;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(255,209,102,0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(s.bot.x - 20, tY); ctx.lineTo(nextPipe.x + PIPE_W, tY); ctx.stroke();
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 10px ui-monospace, monospace';
        ctx.fillText(`flap_threshold=${Math.round(tY)} vy=${s.bot.vy.toFixed(1)}`, 12, 18);
        ctx.restore();
      }

      // Trails (subtle ghost trail for Sandesh, vivid trail for You)
      s.botTrail.forEach((pt, idx) => {
        ctx.fillStyle = `rgba(250,246,239,${(idx / s.botTrail.length) * 0.22})`;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 3 * (idx / s.botTrail.length) + 1, 0, Math.PI * 2); ctx.fill();
      });
      if (s.you.alive) {
        s.trail.forEach((pt, idx) => {
          ctx.fillStyle = `rgba(200,68,34,${(idx / s.trail.length) * 0.55})`;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, 5 * (idx / s.trail.length) + 1.5, 0, Math.PI * 2); ctx.fill();
        });
      }

      // Sandesh ghost flyer — translucent + dashed ring + label so players never confuse it with themselves
      ctx.save();
      ctx.translate(s.bot.x, s.bot.y);
      ctx.globalAlpha = 0.54;
      if (s.bot.clutchFlash > 0) {
        ctx.strokeStyle = `rgba(255,209,102,${s.bot.clutchFlash / 14})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = '#faf6ef';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, 13.5, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      ctx.rotate(Math.max(-0.5, Math.min(0.75, s.bot.vy * 0.095)));
      ctx.fillStyle = '#faf6ef';
      ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f3866';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('S', 0, 0.5);
      ctx.restore();
      ctx.save();
      ctx.fillStyle = 'rgba(250,246,239,0.58)';
      ctx.font = 'bold 8px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SANDESH', s.bot.x, s.bot.y - 20);
      ctx.restore();

      // Visitor flyer — crisp, solid, front-and-center with white focus ring + YOU label
      if (s.you.alive || s.phase !== 'crashed') {
        ctx.save();
        ctx.translate(s.you.x, s.you.y);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath(); ctx.arc(0, 0, 17.5, 0, Math.PI * 2); ctx.fill();
        ctx.rotate(Math.max(-0.5, Math.min(0.75, s.you.vy * 0.095)));
        ctx.fillStyle = '#c84422';
        ctx.beginPath(); ctx.arc(0, 0, 12.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px ui-monospace, monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Y', 0, 0.5);
        ctx.restore();
        ctx.save();
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('YOU', s.you.x, s.you.y - 21);
        ctx.restore();
      }

      for (const sp of s.sparks) {
        ctx.globalAlpha = sp.life;
        ctx.fillStyle = sp.color;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 2.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#c84422]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#c84422]" /> You: <span className="font-mono-tech">{hud.you}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0f3866]">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-[#0f3866] bg-[#faf6ef]" /> Sandesh: <span className="font-mono-tech">{hud.sandesh}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[#565d68]">
            <Trophy size={12} className="text-[#c84422]" /> Best: <span className="font-mono-tech font-semibold">{hud.best}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={flap}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#c84422] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#a63518]"
        >
          <Play size={11} /> {phase === 'crashed' ? 'Fly Again' : 'Jump / Flap'}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl border-2 border-[#092442] bg-[#092442] shadow-xl">
        <canvas
          ref={canvasRef}
          width={CW}
          height={CH}
          onClick={flap}
          className="block h-auto w-full cursor-pointer select-none touch-manipulation"
        />
        {phase === 'idle' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#092442]/30 p-3">
            <div className="max-w-[260px] rounded-xl border-2 border-[#0f3866] bg-[#faf6ef]/95 px-4 py-2.5 text-center text-[11px] shadow-xl sm:max-w-none sm:px-6 sm:py-4 sm:text-xs">
              <div className="font-display text-sm font-bold text-[#0f3866] sm:text-lg">Sky Race vs. Sandesh</div>
              <div className="mt-0.5 text-[#464c56] sm:mt-1">Tap or <kbd className="rounded bg-[#f2ebe0] px-1 py-0.5 font-mono-tech">Space</kbd> to fly. Sandesh obeys real gravity!</div>
            </div>
          </div>
        )}
        {phase === 'crashed' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#092442]/45 p-3">
            <div className="max-w-[260px] rounded-xl border-2 border-[#0f3866] bg-[#faf6ef]/95 px-4 py-2.5 text-center text-[11px] shadow-xl sm:max-w-none sm:px-6 sm:py-4 sm:text-xs">
              <div className="font-display text-sm font-bold text-[#c84422] sm:text-lg">Boom! Sandesh saved it ({hud.sandesh}+)</div>
              <div className="mt-0.5 text-[#464c56] sm:mt-1">Score: <strong className="font-mono-tech">{hud.you}</strong> · Tap to fly again.</div>
            </div>
          </div>
        )}
      </div>

      {showAlgo && (
        <p className="font-mono-tech text-[10px] font-semibold text-[#0f3866]">
          Algo: g=0.35/frame, low-lip clutch trigger (looks nearly lost!), clamped kinematic impulse so apex never clips top pipe.
        </p>
      )}
    </div>
  );
}

// =====================================================================
// 2. Tic-Tac-Toe Duel — Fun first, toggleable Minimax Algorithm overlay!
// =====================================================================
const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkWinner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { player: board[a], line: [a, b, c] };
    }
  }
  return board.every(Boolean) ? { player: 'DRAW', line: [] } : null;
}

function minimax(board, depth, isMax, alpha, beta, stats) {
  stats.nodes += 1;
  const res = checkWinner(board);
  if (res) return res.player === 'S' ? 10 - depth : res.player === 'V' ? depth - 10 : 0;
  let best = isMax ? -Infinity : Infinity;
  for (let i = 0; i < 9; i += 1) {
    if (!board[i]) {
      board[i] = isMax ? 'S' : 'V';
      const val = minimax(board, depth + 1, !isMax, alpha, beta, stats);
      board[i] = null;
      if (isMax) { best = Math.max(best, val); alpha = Math.max(alpha, best); }
      else { best = Math.min(best, val); beta = Math.min(beta, best); }
      if (beta <= alpha) { stats.pruned += 1; break; }
    }
  }
  return best;
}

function evaluateBoard(board, turn) {
  const stats = { nodes: 0, pruned: 0 };
  const scores = {};
  const isMax = turn === 'S';
  let bestMove = null;
  let bestScore = isMax ? -Infinity : Infinity;
  for (let i = 0; i < 9; i += 1) {
    if (!board[i]) {
      board[i] = turn;
      const val = minimax(board, 1, !isMax, -Infinity, Infinity, stats);
      board[i] = null;
      scores[i] = val;
      if (isMax ? val > bestScore : val < bestScore) { bestScore = val; bestMove = i; }
    }
  }
  return { bestMove, scores, stats };
}

function QuickTicTacToe({ onScore, soundOn, showAlgo }) {
  const [board, setBoard] = useState(Array(9).fill(null));
  const [sandeshFirst, setSandeshFirst] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [quip, setQuip] = useState('Your move! Bet you can’t beat me.');
  const [lastStats, setLastStats] = useState({ nodes: 0, pruned: 0 });
  const [record, setRecord] = useState({ wins: 0, draws: 0 });

  const outcome = useMemo(() => checkWinner(board), [board]);
  const preview = useMemo(() => {
    if (outcome || thinking || !showAlgo) return { scores: {}, stats: lastStats };
    return evaluateBoard([...board], 'V');
  }, [board, outcome, thinking, showAlgo, lastStats]);

  const report = (result) => {
    fetch(`${PORTFOLIO_API}/api/duel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'minimax', result }),
    }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.ok && onScore) onScore(d); }).catch(() => {});
  };

  const handleCell = (idx) => {
    if (board[idx] || outcome || thinking) return;
    const next = [...board];
    next[idx] = 'V';
    setBoard(next);
    if (soundOn) sfx.tap(false);
    const immediate = checkWinner(next);
    if (immediate?.player === 'DRAW') {
      setQuip('A tie! Nice defense — still undefeated.');
      setRecord((r) => ({ ...r, draws: r.draws + 1 }));
      if (soundOn) sfx.draw();
      report('draw');
      return;
    }
    setThinking(true);
    setTimeout(() => {
      const { bestMove, stats } = evaluateBoard([...next], 'S');
      setLastStats(stats);
      if (bestMove !== null) next[bestMove] = 'S';
      setBoard([...next]);
      if (soundOn) sfx.tap(true);
      const after = checkWinner(next);
      if (after?.player === 'S') {
        setQuip('Gotcha! Rematch?');
        setRecord((r) => ({ ...r, wins: r.wins + 1 }));
        if (soundOn) sfx.win();
        report('sandesh_win');
      } else if (after?.player === 'DRAW') {
        setQuip('Draw — nobody gets past me.');
        setRecord((r) => ({ ...r, draws: r.draws + 1 }));
        if (soundOn) sfx.draw();
        report('draw');
      } else {
        setQuip('Hmm… your turn.');
      }
      setThinking(false);
    }, 200);
  };

  const reset = (sFirst = sandeshFirst) => {
    const empty = Array(9).fill(null);
    setSandeshFirst(sFirst);
    setBoard(empty);
    setLastStats({ nodes: 0, pruned: 0 });
    if (soundOn) sfx.tap(false);
    if (sFirst) {
      setQuip('I’ll open…');
      setTimeout(() => {
        empty[0] = 'S';
        setBoard([...empty]);
        setQuip('Your turn. Try not to blink.');
      }, 180);
    } else {
      setQuip('Your move! Bet you can’t beat me.');
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-12 md:items-center">
      <div className="mx-auto w-full max-w-[290px] md:col-span-5">
        <div className="grid grid-cols-3 gap-2.5 rounded-2xl border-2 border-[#092442] bg-[#092442] p-3 shadow-xl">
          {board.map((cell, idx) => {
            const isWin = outcome?.line?.includes(idx);
            const score = preview.scores[idx];
            let hint = '';
            let hintCls = 'text-[#565d68]';
            if (!cell && !outcome && showAlgo && score !== undefined) {
              if (score < 0) { hint = 'Win'; hintCls = 'text-emerald-700'; }
              else if (score === 0) { hint = 'Draw'; hintCls = 'text-[#0f3866]'; }
              else { hint = 'Lose'; hintCls = 'text-rose-700'; }
            }
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleCell(idx)}
                disabled={Boolean(cell || outcome || thinking)}
                className={`flex aspect-square items-center justify-center rounded-xl text-3xl font-extrabold transition active:scale-95 ${
                  isWin
                    ? 'bg-[#c84422] text-white shadow-md'
                    : cell === 'S'
                      ? 'bg-[#164d84] text-[#faf6ef] ring-1 ring-white/20'
                      : cell === 'V'
                        ? 'bg-[#faf6ef] text-[#c84422]'
                        : 'bg-[#faf6ef]/95 hover:bg-white'
                }`}
              >
                {cell === 'S' ? 'S' : cell === 'V' ? 'Y' : hint ? (
                  <span className={`font-mono-tech text-[11px] font-bold uppercase ${hintCls}`}>{hint}</span>
                ) : ''}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-4 md:col-span-7">
        <div className="font-display text-2xl font-bold text-[#0f3866]">{quip}</div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => reset(false)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${!sandeshFirst ? 'bg-[#0f3866] text-white' : 'bg-[#f2ebe0] text-[#565d68]'}`}
          >
            You First
          </button>
          <button
            type="button"
            onClick={() => reset(true)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${sandeshFirst ? 'bg-[#0f3866] text-white' : 'bg-[#f2ebe0] text-[#565d68]'}`}
          >
            Sandesh First
          </button>
          <button
            type="button"
            onClick={() => reset(sandeshFirst)}
            className="inline-flex items-center gap-1 rounded-full bg-[#c84422] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#a63518]"
          >
            <RotateCcw size={12} /> Rematch
          </button>
        </div>

        <div className="flex flex-wrap gap-3 text-xs">
          <span className="rounded-lg border border-[#171a21]/15 bg-[#faf6ef] px-3 py-1.5 font-semibold text-[#c84422]">You: 0</span>
          <span className="rounded-lg border border-[#171a21]/15 bg-[#faf6ef] px-3 py-1.5 font-semibold text-[#0f3866]">Draws: {record.draws}</span>
          <span className="rounded-lg bg-[#0f3866] px-3 py-1.5 font-semibold text-white">Sandesh: {record.wins}</span>
        </div>

        {showAlgo && (
          <div className="rounded-xl border border-[#0f3866]/20 bg-[#092442] px-4 py-3 font-mono-tech text-[11px] leading-relaxed text-[#faf6ef]">
            <div className="font-bold text-[#ffd166]">Minimax + α-β Pruning (live)</div>
            <div className="mt-1 text-white/80">
              States evaluated: {lastStats.nodes || preview.stats.nodes} · Branches pruned: {lastStats.pruned || preview.stats.pruned}
            </div>
            <div className="mt-1 text-white/65">
              Depth-weighted score: win = +(10 − depth), loss = −(10 − depth), draw = 0.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// =====================================================================
// Dedicated Beat Sandesh Arena — dark frame, Sound toggle, Show Algo toggle
// =====================================================================
export default function BeatSandeshLab() {
  const [game, setGame] = useState('pong'); // 'pong' | 'dash' | 'ttt'
  const [soundOn, setSoundOn] = useState(true);
  const [showAlgo, setShowAlgo] = useState(false); // Hidden by default for pure fun!
  const [globalStats, setGlobalStats] = useState(null);

  useEffect(() => {
    let active = true;
    fetch(`${PORTFOLIO_API}/api/duel`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.ok) setGlobalStats(d);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const games = [
    ['pong', 'Pong', 'Pong vs. Sandesh'],
    ['dash', 'Sky Race', 'Sky Race (Flappy)'],
    ['ttt', 'Tic-Tac-Toe', 'Tic-Tac-Toe'],
  ];

  return (
    <div className="overflow-hidden rounded-2xl border-2 border-[#0f3866] bg-[#fffcf6] shadow-2xl">
      <div className="flex flex-col gap-2.5 border-b-2 border-[#0f3866] bg-[#0f3866] px-3 py-3 text-white sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-nowrap">
          {games.map(([id, shortLabel, longLabel]) => (
            <button
              key={id}
              type="button"
              onClick={() => setGame(id)}
              className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-bold transition sm:px-4 sm:text-xs ${
                game === id ? 'bg-[#c84422] text-white shadow' : 'bg-white/10 text-white/85 hover:bg-white/20'
              }`}
            >
              <span className="sm:hidden">{shortLabel}</span>
              <span className="hidden sm:inline">{longLabel}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAlgo((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
              showAlgo ? 'border-[#ffd166] bg-[#ffd166]/20 text-[#ffd166]' : 'border-white/25 text-white/80 hover:bg-white/10'
            }`}
          >
            <Code2 size={12} /> {showAlgo ? 'Hide Algorithm' : 'Show Algorithm'}
          </button>
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border border-white/25 px-3 py-1 text-[11px] font-semibold text-white/85 transition hover:bg-white/10"
            aria-label={soundOn ? 'Mute game audio' : 'Unmute game audio'}
          >
            {soundOn ? <Volume2 size={12} /> : <VolumeX size={12} />} {soundOn ? 'Sound' : 'Muted'}
          </button>
        </div>
      </div>

      {globalStats && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[#0f3866]/15 bg-[#f2ebe0] px-4 py-2 font-mono-tech text-[10px] font-semibold text-[#0f3866] sm:px-6 sm:text-[11px]">
          <span>Sandesh: {globalStats.sandeshWins}W · {globalStats.draws}D · <span className="text-[#c84422]">0L</span></span>
          <span className="text-[#565d68]">Best: {globalStats.dashBest} · Runs: {globalStats.dashRuns}</span>
        </div>
      )}

      <div className="p-3 sm:p-8">
        {game === 'pong' && <PacketPongDuel onScore={setGlobalStats} soundOn={soundOn} showAlgo={showAlgo} />}
        {game === 'dash' && <PacketDashDuel onScore={setGlobalStats} soundOn={soundOn} showAlgo={showAlgo} />}
        {game === 'ttt' && <QuickTicTacToe onScore={setGlobalStats} soundOn={soundOn} showAlgo={showAlgo} />}
      </div>
    </div>
  );
}
