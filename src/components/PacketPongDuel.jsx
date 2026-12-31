import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Play, RotateCcw, Trophy } from 'lucide-react';
import { PORTFOLIO_API } from '../data/api.js';
import { sfx } from '../lib/sound.js';

const W = 680;
const H = 310;
const PADDLE_W = 12;
const PADDLE_H = 68;
const BALL_R = 8;

const TAUNTS = [
  'Too slow — Sandesh returns everything.',
  'Good rally! Still undefeated.',
  'Ball speed climbing… can you survive 15 hits?',
  'Close call — still zero missed returns.',
];

// Predict exact bounce intercept across top/bottom walls
function predictBotY(ball) {
  if (ball.vx <= 0) return { y: H / 2, points: [] };
  const targetX = W - 26 - PADDLE_W;
  let simX = ball.x;
  let simY = ball.y;
  let simVy = ball.vy;
  const pts = [{ x: simX, y: simY }];

  for (let guard = 0; guard < 12; guard += 1) {
    const dtToEnd = (targetX - simX) / ball.vx;
    const hitWallY = simVy > 0 ? H - BALL_R : BALL_R;
    const dtToWall = simVy === 0 ? Infinity : (hitWallY - simY) / simVy;
    if (dtToWall > 0 && dtToWall < dtToEnd) {
      simX += ball.vx * dtToWall;
      simY = hitWallY;
      simVy = -simVy;
      pts.push({ x: simX, y: simY });
    } else {
      simY += simVy * dtToEnd;
      pts.push({ x: targetX, y: simY });
      break;
    }
  }
  return { y: simY, points: pts };
}

export default function PacketPongDuel({ onScore, soundOn, showAlgo }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const sRef = useRef(null);
  const soundRef = useRef(soundOn);
  const algoRef = useRef(showAlgo);
  const [phase, setPhase] = useState('idle');
  const [hud, setHud] = useState({ you: 0, sandesh: 0, rally: 0, bestRally: 0, taunt: 'Move mouse, touch, or use ↑ ↓ arrows.' });

  useEffect(() => { soundRef.current = soundOn; }, [soundOn]);
  useEffect(() => { algoRef.current = showAlgo; }, [showAlgo]);

  const makeState = (start = false) => ({
    phase: start ? 'playing' : 'idle',
    tick: 0,
    shake: 0,
    youY: H / 2 - PADDLE_H / 2,
    botY: H / 2 - PADDLE_H / 2,
    ball: { x: W / 2, y: H / 2, vx: -5.0, vy: (Math.random() > 0.5 ? 1 : -1) * 2.8, speed: 5.2 },
    trail: [],
    sparks: [],
    youScore: 0,
    botScore: 0,
    rally: 0,
    bestRally: Number(localStorage.getItem('sd_pong_best') || 0),
    keys: { up: false, down: false },
  });

  useEffect(() => {
    const init = makeState(false);
    sRef.current = init;
    setHud((h) => ({ ...h, bestRally: init.bestRally }));
  }, []);

  const spawnSparks = (s, x, y, color, count = 12) => {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * 3.8;
      s.sparks.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1, color });
    }
  };

  const resetBall = (s) => {
    s.ball.x = W / 2;
    s.ball.y = H / 2;
    s.ball.speed = 5.2;
    s.ball.vx = -s.ball.speed;
    s.ball.vy = (Math.random() > 0.5 ? 1 : -1) * (2.2 + Math.random() * 1.8);
    s.trail = [];
    s.rally = 0;
  };

  const startGame = useCallback(() => {
    const next = makeState(true);
    sRef.current = next;
    setPhase('playing');
    setHud({ you: 0, sandesh: 0, rally: 0, bestRally: next.bestRally, taunt: 'First to 5. Keep the rally alive!' });
    if (soundRef.current) sfx.tap(false);
  }, []);

  const movePointer = (clientY) => {
    const canvas = canvasRef.current;
    const s = sRef.current;
    if (!canvas || !s) return;
    const rect = canvas.getBoundingClientRect();
    const y = ((clientY - rect.top) / rect.height) * H;
    s.youY = Math.max(8, Math.min(H - PADDLE_H - 8, y - PADDLE_H / 2));
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      const s = sRef.current;
      if (!s) return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') s.keys.up = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') s.keys.down = true;
    };
    const onKeyUp = (e) => {
      const s = sRef.current;
      if (!s) return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') s.keys.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') s.keys.down = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');

    const loop = () => {
      const s = sRef.current;
      if (!s) return;
      s.tick += 1;
      if (s.shake > 0) s.shake = Math.max(0, s.shake - 0.6);

      let pred = { y: H / 2, points: [] };

      if (s.phase === 'playing') {
        if (s.keys.up) s.youY = Math.max(8, s.youY - 7.5);
        if (s.keys.down) s.youY = Math.min(H - PADDLE_H - 8, s.youY + 7.5);

        s.trail.push({ x: s.ball.x, y: s.ball.y });
        if (s.trail.length > 12) s.trail.shift();

        s.ball.x += s.ball.vx;
        s.ball.y += s.ball.vy;

        if (s.ball.y - BALL_R < 0) {
          s.ball.y = BALL_R;
          s.ball.vy = Math.abs(s.ball.vy);
          spawnSparks(s, s.ball.x, 4, '#faf6ef', 6);
          if (soundRef.current) sfx.wall();
        } else if (s.ball.y + BALL_R > H) {
          s.ball.y = H - BALL_R;
          s.ball.vy = -Math.abs(s.ball.vy);
          spawnSparks(s, s.ball.x, H - 4, '#faf6ef', 6);
          if (soundRef.current) sfx.wall();
        }

        // Dramatic near-edge intercept: Sandesh drifts toward intercept slowly at first, snaps crisp in the final zone
        pred = predictBotY(s.ball);
        const offsetDramatic = Math.sin(s.tick * 0.09) * 18;
        const target = s.ball.vx > 0 && s.ball.x > W - 150 ? pred.y : pred.y + offsetDramatic;
        const clampedIntercept = Math.max(8, Math.min(H - PADDLE_H - 8, target - PADDLE_H / 2));
        const trackGain = s.ball.x > W - 120 ? 0.42 : 0.14;
        s.botY += (clampedIntercept - s.botY) * trackGain;
        if (s.ball.vx > 0 && s.ball.x > W - 95) {
          s.botY = Math.max(8, Math.min(H - PADDLE_H - 8, s.ball.y - PADDLE_H / 2));
        }

        // Visitor paddle hit (left)
        const youX = 26;
        if (
          s.ball.vx < 0 &&
          s.ball.x - BALL_R <= youX + PADDLE_W &&
          s.ball.x - BALL_R >= youX - 6 &&
          s.ball.y >= s.youY - 6 &&
          s.ball.y <= s.youY + PADDLE_H + 6
        ) {
          const hitPos = (s.ball.y - (s.youY + PADDLE_H / 2)) / (PADDLE_H / 2);
          s.ball.speed = Math.min(10.8, s.ball.speed + 0.35);
          s.ball.vx = s.ball.speed;
          s.ball.vy = hitPos * s.ball.speed * 0.72;
          s.ball.x = youX + PADDLE_W + BALL_R;
          s.rally += 1;
          s.shake = 3.5;
          spawnSparks(s, s.ball.x, s.ball.y, '#c84422', 14);
          if (soundRef.current) sfx.paddle(false);
          if (s.rally > s.bestRally) {
            s.bestRally = s.rally;
            try { localStorage.setItem('sd_pong_best', String(s.bestRally)); } catch { /* ignore */ }
          }
          setHud((h) => ({ ...h, rally: s.rally, bestRally: s.bestRally, taunt: s.rally >= 8 ? `Nice! ${s.rally}-hit rally!` : h.taunt }));
        }

        // Sandesh paddle hit (right)
        const botX = W - 26 - PADDLE_W;
        if (
          s.ball.vx > 0 &&
          s.ball.x + BALL_R >= botX &&
          s.ball.x + BALL_R <= botX + PADDLE_W + 6 &&
          s.ball.y >= s.botY - 8 &&
          s.ball.y <= s.botY + PADDLE_H + 8
        ) {
          const hitPos = (s.ball.y - (s.botY + PADDLE_H / 2)) / (PADDLE_H / 2);
          s.ball.speed = Math.min(10.8, s.ball.speed + 0.28);
          s.ball.vx = -s.ball.speed;
          s.ball.vy = Math.max(-6.2, Math.min(6.2, hitPos * s.ball.speed * 0.62 + (Math.random() - 0.5) * 1.4));
          s.ball.x = botX - BALL_R;
          s.shake = 3;
          spawnSparks(s, s.ball.x, s.ball.y, '#faf6ef', 12);
          if (soundRef.current) sfx.paddle(true);
        }

        if (s.ball.x < -16) {
          s.botScore += 1;
          s.shake = 7;
          spawnSparks(s, 14, Math.max(20, Math.min(H - 20, s.ball.y)), '#c84422', 22);
          if (soundRef.current) sfx.crash();
          const taunt = TAUNTS[s.botScore % TAUNTS.length];
          if (s.botScore >= 5) {
            s.phase = 'over';
            setPhase('over');
            setHud({ you: 0, sandesh: 5, rally: 0, bestRally: s.bestRally, taunt: 'Match point — Sandesh wins 5–0. Beat your best rally!' });
            fetch(`${PORTFOLIO_API}/api/duel`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ mode: 'dash', score: s.bestRally }),
            }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.ok && onScore) onScore(d); }).catch(() => {});
          } else {
            resetBall(s);
            setHud((h) => ({ ...h, you: 0, sandesh: s.botScore, rally: 0, bestRally: s.bestRally, taunt }));
          }
        }
      } else {
        s.youY = H / 2 - PADDLE_H / 2 + Math.sin(s.tick * 0.03) * 48;
        s.botY = H / 2 - PADDLE_H / 2 + Math.cos(s.tick * 0.03) * 48;
      }

      s.sparks = s.sparks.filter((sp) => {
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.life -= 0.04;
        return sp.life > 0;
      });

      ctx.save();
      if (s.shake > 0) ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);

      ctx.fillStyle = '#092442';
      ctx.fillRect(0, 0, W, H);

      // Center line
      ctx.strokeStyle = 'rgba(250,246,239,0.16)';
      ctx.setLineDash([8, 10]);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
      ctx.setLineDash([]);

      // Score watermark
      ctx.fillStyle = 'rgba(250,246,239,0.09)';
      ctx.font = '800 92px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(s.youScore), W / 2 - 95, H / 2);
      ctx.fillText(String(s.botScore), W / 2 + 95, H / 2);

      // Optional algorithm overlay: predicted multi-bounce trajectory
      if (algoRef.current && s.phase === 'playing' && pred.points.length >= 2) {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(255,209,102,0.75)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pred.points[0].x, pred.points[0].y);
        for (let i = 1; i < pred.points.length; i += 1) {
          ctx.lineTo(pred.points[i].x, pred.points[i].y);
        }
        ctx.stroke();
        const last = pred.points[pred.points.length - 1];
        ctx.fillStyle = '#ffd166';
        ctx.beginPath(); ctx.arc(last.x, last.y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,209,102,0.9)';
        ctx.font = 'bold 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`intercept_y=${Math.round(pred.y)}`, W - 46, Math.max(18, Math.min(H - 12, pred.y - 10)));
        ctx.restore();
      }

      // Ball trail
      s.trail.forEach((pt, idx) => {
        ctx.fillStyle = `rgba(250,246,239,${(idx / s.trail.length) * 0.45})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, BALL_R * (0.4 + 0.55 * (idx / s.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = '#faf6ef';
      ctx.beginPath(); ctx.arc(s.ball.x, s.ball.y, BALL_R, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#c84422';
      ctx.beginPath(); ctx.roundRect(26, s.youY, PADDLE_W, PADDLE_H, 6); ctx.fill();

      ctx.fillStyle = '#faf6ef';
      ctx.beginPath(); ctx.roundRect(W - 26 - PADDLE_W, s.botY, PADDLE_W, PADDLE_H, 6); ctx.fill();

      for (const sp of s.sparks) {
        ctx.globalAlpha = sp.life;
        ctx.fillStyle = sp.color;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.fillStyle = 'rgba(250,246,239,0.6)';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'left'; ctx.fillText('YOU', 22, 18);
      ctx.textAlign = 'right'; ctx.fillText('SANDESH', W - 22, 18);

      ctx.restore();
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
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
            <Flame size={13} className="text-[#c84422]" /> Rally: <span className="font-mono-tech font-bold text-[#171a21]">{hud.rally}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[#565d68]">
            <Trophy size={12} className="text-[#c84422]" /> Best: <span className="font-mono-tech font-semibold">{hud.bestRally}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={startGame}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#c84422] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#a63518]"
        >
          {phase === 'playing' ? <><RotateCcw size={12} /> Restart</> : <><Play size={12} /> {phase === 'over' ? 'Play Again' : 'Start Match'}</>}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl border-2 border-[#092442] bg-[#092442] shadow-xl">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onMouseMove={(e) => movePointer(e.clientY)}
          onTouchMove={(e) => { e.preventDefault(); if (e.touches[0]) movePointer(e.touches[0].clientY); }}
          onClick={() => { if (phase !== 'playing') startGame(); }}
          className="block h-auto w-full cursor-pointer select-none touch-none"
        />
        {phase === 'idle' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#092442]/30 p-3">
            <div className="max-w-[250px] rounded-xl border-2 border-[#0f3866] bg-[#faf6ef]/95 px-4 py-2.5 text-center text-[11px] shadow-xl sm:max-w-none sm:px-6 sm:py-4 sm:text-xs">
              <div className="font-display text-sm font-bold text-[#0f3866] sm:text-lg">Pong vs. Sandesh</div>
              <div className="mt-0.5 text-[#464c56] sm:mt-1">Tap to start · Drag finger or ↑ ↓. First to 5.</div>
            </div>
          </div>
        )}
        {phase === 'over' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#092442]/45 p-3">
            <div className="max-w-[250px] rounded-xl border-2 border-[#0f3866] bg-[#faf6ef]/95 px-4 py-2.5 text-center text-[11px] shadow-xl sm:max-w-none sm:px-6 sm:py-4 sm:text-xs">
              <div className="font-display text-sm font-bold text-[#c84422] sm:text-lg">Sandesh wins 5 – 0</div>
              <div className="mt-0.5 text-[#464c56] sm:mt-1">Best rally: <strong className="font-mono-tech">{hud.bestRally}</strong> · Tap to rematch!</div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[#565d68]">{hud.taunt}</span>
        {showAlgo && (
          <span className="font-mono-tech text-[10px] font-semibold text-[#0f3866]">
            Algo: mirrored wall-reflection intercept prediction
          </span>
        )}
      </div>
    </div>
  );
}
