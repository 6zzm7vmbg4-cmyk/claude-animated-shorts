// "History Roulette" opener, dark mechanical version: a riveted cast-iron slot machine in a gloomy workshop.
// Kalle pulls the lever, three reels spin (motion-blurred), stop left to right with a clunk, the third one creeps
// and nearly overshoots, then all three show the episode's symbol: a lamp row flickers on and a printed ticket with
// the field drops out of the slot. Pure SVG in the 1080x1920 design frame.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { Kalle } from "./Roulette";

const INK = "#120c14", FONT = "SlotsHand";
export const SYMBOLS = ["TIERE", "PANNE", "HOCHSTAPLER", "RÄTSEL", "KATASTROPHE", "REKORD"] as const;
const NS = SYMBOLS.length;
const CELL = 210; // reel cell height
export const REEL_STOP = [44, 60, 84]; // frames the three reels lock
export const SLOTS_FRAMES = 120;

const useFont = () => {
  const [ok, setOk] = useState(false);
  const [h] = useState(() => delayRender("slots font"));
  useEffect(() => {
    const ff = new FontFace(FONT, `url(${staticFile("molasses/kalam-700.woff2")}) format("woff2")`, { weight: "700" });
    ff.load().then((x) => { (document.fonts as unknown as { add: (x: FontFace) => void }).add(x); setOk(true); continueRender(h); })
      .catch(() => { setOk(true); continueRender(h); });
  }, [h]);
  return ok;
};

/** reel position in cells at frame f (start after the lever pull), its speed, and whether it has locked */
export const reel = (f: number, k: number, land: number) => {
  const f0 = 10, stop = REEL_STOP[k], turns = NS * (3 + k);
  const target = turns + land;
  if (f <= f0) return { p: 0, v: 0 };
  const u = Math.min(1, (f - f0) / (stop - f0));
  let p = target * (1 - (1 - u) ** (k === 2 ? 4.5 : 3)), v = target * ((k === 2 ? 4.5 : 3) * (1 - u) ** (k === 2 ? 3.5 : 2)) / (stop - f0);
  if (k === 2 && u > 0.8 && u < 1) p += 0.42 * Math.sin(((u - 0.8) / 0.2) * Math.PI); // creeps past the payline, falls back
  if (f > stop) { const b = f - stop; p = target - 0.08 * Math.exp(-b / 2.5) * Math.cos(b * 1.6); v = 0; } // clunk bounce
  return { p, v };
};

/** symbol art, centred at (0,0), ~150 px */
const Icon: React.FC<{ i: number }> = ({ i }) => {
  const s = { stroke: INK, strokeWidth: 7, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  switch (i) {
    case 0: return (<g {...s}>{/* paw */}
      <ellipse cx={0} cy={22} rx={36} ry={30} fill="#c9a26a" />
      {[[-42, -18], [-15, -40], [15, -40], [42, -18]].map(([x, y], j) => <ellipse key={j} cx={x} cy={y} rx={14} ry={18} fill="#c9a26a" />)}</g>);
    case 1: return (<g {...s}>{/* banana peel lying flat, three flaps splayed */}
      <path d="M -6 -6 C -30 0 -62 20 -70 44 C -50 46 -26 30 -8 14 Z" fill="#e8c84a" />
      <path d="M 6 -6 C 30 0 62 20 72 42 C 52 46 26 30 8 14 Z" fill="#e0bc3e" />
      <path d="M -8 10 C -10 30 -6 48 4 58 C 14 44 14 28 10 10 Z" fill="#f0d45a" />
      <path d="M -10 -4 C -16 -30 -8 -50 6 -60 C 14 -46 16 -26 10 -4 Z" fill="#e8c84a" />
      <path d="M 2 -58 L 8 -74" stroke="#5a3a1e" strokeWidth={10} />
      <path d="M -40 28 C -30 22 -20 16 -12 10" stroke="#f8eec0" strokeWidth={5} fill="none" /></g>);
    case 2: return (<g {...s}>{/* top hat + domino mask */}
      <rect x={-34} y={-62} width={68} height={56} rx={6} fill="#2a2630" />
      <rect x={-54} y={-10} width={108} height={14} rx={7} fill="#2a2630" />
      <rect x={-34} y={-22} width={68} height={10} fill="#8a2a2a" stroke="none" />
      <path d="M -52 22 C -40 10 -12 14 0 24 C 12 14 40 10 52 22 C 50 44 16 46 0 34 C -16 46 -50 44 -52 22 Z" fill="#1c1a20" />
      <ellipse cx={-24} cy={28} rx={9} ry={6} fill="#e8e0c8" stroke="none" /><ellipse cx={24} cy={28} rx={9} ry={6} fill="#e8e0c8" stroke="none" /></g>);
    case 3: return (<g {...s}>{/* question mark */}
      <path d="M -34 -26 C -34 -60 34 -62 34 -26 C 34 0 6 6 6 30 L -10 30 C -10 0 16 -6 16 -26 C 16 -42 -16 -42 -16 -26 Z" fill="#9ab8c8" />
      <circle cx={-2} cy={52} r={11} fill="#9ab8c8" /></g>);
    case 4: return (<g {...s}>{/* bomb */}
      <circle cx={-6} cy={12} r={44} fill="#2a2630" />
      <rect x={14} y={-46} width={24} height={22} rx={4} fill="#5a5660" transform="rotate(35 26 -35)" />
      <path d="M 34 -48 C 44 -62 52 -60 58 -70" fill="none" stroke="#c9a26a" />
      <path d="M 58 -70 L 66 -86 L 62 -68 L 78 -74 L 62 -62 Z" fill="#f2a93b" strokeWidth={4} />
      <ellipse cx={-22} cy={-6} rx={10} ry={7} fill="#6a6670" stroke="none" /></g>);
    default: return (<g {...s}>{/* trophy */}
      <path d="M -36 -50 L 36 -50 L 30 0 C 26 18 -26 18 -30 0 Z" fill="#c9a23a" />
      <path d="M -36 -40 C -64 -40 -62 -4 -30 -2 M 36 -40 C 64 -40 62 -4 30 -2" fill="none" />
      <rect x={-8} y={14} width={16} height={22} fill="#a8842a" /><rect x={-30} y={36} width={60} height={16} rx={3} fill="#5a3a22" /></g>);
  }
};

const Reel: React.FC<{ x: number; y: number; w: number; h: number; p: number; v: number; id: number; lit: boolean }> = ({ x, y, w, h, p, v, id, lit }) => {
  const blur = Math.min(22, v * 9);
  const base = Math.floor(p), frac = p - base;
  const cy = y + h / 2;
  return (
    <g>
      <defs>
        <clipPath id={`win${id}`}><rect x={x} y={y} width={w} height={h} rx={14} /></clipPath>
        <filter id={`mb${id}`} x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation={`0 ${blur}`} /></filter>
        <linearGradient id={`cyl${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity={0.85} /><stop offset="0.28" stopColor="#000" stopOpacity={0.1} />
          <stop offset="0.5" stopColor="#fff" stopOpacity={0.06} /><stop offset="0.72" stopColor="#000" stopOpacity={0.1} />
          <stop offset="1" stopColor="#000" stopOpacity={0.85} />
        </linearGradient>
      </defs>
      <g clipPath={`url(#win${id})`}>
        <rect x={x} y={y} width={w} height={h} fill={lit ? "#efe2c2" : "#d8ccb0"} />
        <g filter={blur > 0.5 ? `url(#mb${id})` : undefined}>
          {[-2, -1, 0, 1, 2].map((d) => {
            const idx = (((base + d) % NS) + NS) % NS, yy = cy + (d - frac) * -CELL * -1;
            // cells move DOWN as p grows: cell (base + d) sits at cy - (d - frac) * CELL
            const yc = cy - (d - frac) * CELL;
            void yy;
            return (
              <g key={d} transform={`translate(${x + w / 2} ${yc - 14})`}>
                <Icon i={idx} />
                <text y={92} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={SYMBOLS[idx].length > 8 ? 26 : 30} fill="#3a2a2a">{SYMBOLS[idx]}</text>
                <line x1={-w / 2} x2={w / 2} y1={CELL / 2 + 14} y2={CELL / 2 + 14} stroke="#a89878" strokeWidth={4} />
              </g>
            );
          })}
        </g>
        <rect x={x} y={y} width={w} height={h} fill={`url(#cyl${id})`} />
      </g>
      <rect x={x} y={y} width={w} height={h} rx={14} fill="none" stroke={INK} strokeWidth={12} />
    </g>
  );
};

const Bolt: React.FC<{ x: number; y: number; r?: number }> = ({ x, y, r = 11 }) => (
  <g><circle cx={x} cy={y} r={r} fill="#5a5048" stroke={INK} strokeWidth={4} /><circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.35} fill="#8a8070" /></g>
);
const gearPath = (r: number, teeth: number, d = 18) => {
  let s = "";
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * Math.PI * 2, a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2, R = i % 2 ? r : r + d;
    s += `${i ? "L" : "M"} ${R * Math.cos(a0)} ${R * Math.sin(a0)} L ${R * Math.cos(a1)} ${R * Math.sin(a1)} `;
  }
  return s + "Z";
};

export const SlotsIntro: React.FC<{ land?: number }> = ({ land = 1 }) => {
  const f = useCurrentFrame();
  const ready = useFont();
  if (!ready) return null;
  const R = [0, 1, 2].map((k) => reel(f, k, land));
  const done = f >= REEL_STOP[2] + 2;
  const pull = f < 4 ? f / 4 : f < 10 ? 1 : Math.max(0, 1 - (f - 10) / 8); // lever down, then springs back
  const spin = R.reduce((a, r) => a + r.p, 0);
  const flick = (n: number) => (Math.sin(f * 1.7 + n * 3.1) > 0.75 ? 0.25 : 1); // flickering old bulbs
  const MX0 = 70, MX1 = 770, rx = [118, 343, 568], ry = 690, rw = 190, rh = 440;
  return (
    <AbsoluteFill style={{ background: "#0b0f12" }}>
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        <defs>
          <radialGradient id="lamp" cx="0.42" cy="0.32" r="0.75"><stop offset="0" stopColor="#3a3a30" /><stop offset="0.45" stopColor="#1a1d1e" /><stop offset="1" stopColor="#07090b" /></radialGradient>
          <linearGradient id="iron" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#2a2d30" /><stop offset="0.45" stopColor="#4a4a46" /><stop offset="1" stopColor="#1e2124" /></linearGradient>
          <linearGradient id="brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b89a50" /><stop offset="1" stopColor="#6a5426" /></linearGradient>
          <radialGradient id="vig" cx="0.45" cy="0.45" r="0.75"><stop offset="0.55" stopColor="#000" stopOpacity={0} /><stop offset="1" stopColor="#000" stopOpacity={0.8} /></radialGradient>
        </defs>
        <rect width={1080} height={1920} fill="url(#lamp)" />
        {/* riveted iron wall panels */}
        {[0, 1, 2, 3].map((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={c * 360 + 6} y={r * 480 + 6} width={348} height={468} fill="none" stroke="#202528" strokeWidth={8} />))}
        {/* turning gears behind the machine */}
        <g transform={`translate(860 520) rotate(${spin * 9})`}><path d={gearPath(150, 16, 24)} fill="#2c2a26" stroke={INK} strokeWidth={8} /><circle r={40} fill="#1a1816" stroke={INK} strokeWidth={6} /></g>
        <g transform={`translate(1010 300) rotate(${-spin * 14})`}><path d={gearPath(95, 11, 20)} fill="#3a3228" stroke={INK} strokeWidth={8} /><circle r={26} fill="#1a1816" stroke={INK} strokeWidth={6} /></g>
        {/* lamp cone + dust */}
        <path d="M 460 -20 L 80 1700 L 900 1700 Z" fill="rgba(255,236,190,0.07)" />
        {Array.from({ length: 34 }, (_, i) => { const x = 140 + ((i * 173) % 760), y = (i * 277 + f * (0.6 + (i % 3) * 0.3)) % 1700; return <circle key={i} cx={x + 10 * Math.sin(f * 0.05 + i)} cy={y} r={2 + (i % 3)} fill="#e8dcb8" opacity={0.25} />; })}
        {/* floor */}
        <rect x={0} y={1640} width={1080} height={280} fill="#141210" />
        <ellipse cx={430} cy={1650} rx={420} ry={40} fill="#000" opacity={0.6} />
        {/* cabinet */}
        <path d={`M ${MX0} 420 L ${MX1} 420 L ${MX1 + 20} 1640 L ${MX0 - 20} 1640 Z`} fill="url(#iron)" stroke={INK} strokeWidth={12} strokeLinejoin="round" />
        <rect x={MX0 + 20} y={620} width={MX1 - MX0 - 40} height={580} rx={22} fill="#1a1c1e" stroke={INK} strokeWidth={10} />
        <rect x={MX0 + 30} y={630} width={MX1 - MX0 - 60} height={560} rx={18} fill="none" stroke="url(#brass)" strokeWidth={10} />
        {/* rust streaks */}
        {[160, 330, 610, 700].map((x, i) => <path key={i} d={`M ${x} 1210 C ${x + 6} 1300 ${x - 6} 1380 ${x + 2} ${1440 + i * 30}`} stroke="#6a3a1e" strokeWidth={10 + (i % 2) * 6} opacity={0.5} fill="none" strokeLinecap="round" />)}
        {/* top sign with bulbs */}
        <path d={`M ${MX0 - 10} 430 L ${MX0 + 40} 250 L ${MX1 - 40} 250 L ${MX1 + 10} 430 Z`} fill="#2a2124" stroke={INK} strokeWidth={12} strokeLinejoin="round" />
        {Array.from({ length: 14 }, (_, i) => { const t = i / 13, x = MX0 + 40 + t * (MX1 - MX0 - 80); const on = done ? (Math.floor(f / 3) + i) % 2 === 0 : flick(i) > 0.5 && i % 4 !== 1;
          return <circle key={i} cx={x} cy={272} r={12} fill={on ? "#ffd27a" : "#4a3a2a"} stroke={INK} strokeWidth={4} />; })}
        <text x={(MX0 + MX1) / 2} y={385} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={76} fill="#e8c46a" stroke={INK} strokeWidth={8} paintOrder="stroke">GESCHICHTS-ROULETTE</text>
        {/* reels */}
        {R.map((r, k) => <Reel key={k} id={k} x={rx[k]} y={ry} w={rw} h={rh} p={r.p} v={r.v} lit={done} />)}
        {/* payline + side arrows */}
        <line x1={MX0 + 30} x2={MX1 - 30} y1={ry + rh / 2 - 14} y2={ry + rh / 2 - 14} stroke="#c0392b" strokeWidth={6} opacity={0.85} />
        <path d={`M ${MX0 + 4} ${ry + rh / 2 - 40} L ${MX0 + 40} ${ry + rh / 2 - 14} L ${MX0 + 4} ${ry + rh / 2 + 12} Z`} fill="#c0392b" stroke={INK} strokeWidth={6} />
        <path d={`M ${MX1 - 4} ${ry + rh / 2 - 40} L ${MX1 - 40} ${ry + rh / 2 - 14} L ${MX1 - 4} ${ry + rh / 2 + 12} Z`} fill="#c0392b" stroke={INK} strokeWidth={6} />
        {/* bolts around the reel window */}
        {Array.from({ length: 8 }, (_, i) => <Bolt key={i} x={MX0 + 40 + i * ((MX1 - MX0 - 80) / 7)} y={605} />)}
        {Array.from({ length: 8 }, (_, i) => <Bolt key={i} x={MX0 + 40 + i * ((MX1 - MX0 - 80) / 7)} y={1220} />)}
        {/* ticket slot + coin tray */}
        <rect x={250} y={1300} width={330} height={26} rx={8} fill="#050505" stroke="url(#brass)" strokeWidth={8} />
        <path d={`M 170 1500 L 660 1500 L 630 1580 L 200 1580 Z`} fill="#2a2420" stroke={INK} strokeWidth={10} strokeLinejoin="round" />
        {done && (() => { const k = Math.min(1, (f - REEL_STOP[2] - 4) / 12), y = 1300 + 230 * (1 - (1 - Math.max(0, k)) ** 2);
          return k > 0 ? (
            <g>
              <clipPath id="tk"><rect x={240} y={1313} width={350} height={500} /></clipPath>
              <g clipPath="url(#tk)">
                <g transform={`rotate(${-3 * k} 415 ${y - 100})`}>
                  <rect x={268} y={y - 200} width={294} height={200} rx={6} fill="#efe4c8" stroke={INK} strokeWidth={7} />
                  <line x1={285} x2={545} y1={y - 165} y2={y - 165} stroke="#a89878" strokeWidth={3} strokeDasharray="10 8" />
                  <text x={415} y={y - 70} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={76} fill="#8a1f1f">{SYMBOLS[land]}</text>
                  <text x={415} y={y - 25} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={24} fill="#5a4a3a">FOLGE 1</text>
                </g>
              </g>
            </g>
          ) : null; })()}
        {/* lever on the right side */}
        <rect x={MX1 + 6} y={880} width={70} height={140} rx={16} fill="#3a3430" stroke={INK} strokeWidth={9} />
        <g transform={`rotate(${-8 + 150 * pull} ${MX1 + 41} 950)`}>
          <rect x={MX1 + 31} y={650} width={20} height={300} rx={10} fill="#8a8a84" stroke={INK} strokeWidth={7} />
          <circle cx={MX1 + 41} cy={640} r={42} fill="#8a1f1f" stroke={INK} strokeWidth={9} />
          <circle cx={MX1 + 28} cy={626} r={12} fill="#d85a4a" />
        </g>
        <circle cx={MX1 + 41} cy={950} r={22} fill="#5a5048" stroke={INK} strokeWidth={7} />
        {/* Kalle, in the gloom, rim-lit */}
        <g transform="translate(940 1640) scale(0.86) translate(-940 -1640)" style={{ filter: "brightness(0.82) saturate(0.85)" }}>
          <Kalle x={975} y={1390} push={pull} eyes={done ? "wide" : "lid"} />
        </g>
        <rect width={1080} height={1920} fill="url(#vig)" />
      </svg>
    </AbsoluteFill>
  );
};
