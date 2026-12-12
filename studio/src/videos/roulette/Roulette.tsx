// "History Roulette" opener: Kalle the croupier pigeon spins a six-field wheel; it ticks, slows, the pointer wobbles
// between two fields and lands on the episode's field (LAND). Pure SVG in the 1080x1920 design frame, our own
// flat-ink cartoon look (plum outlines, deadpan lidded eyes), hand-lettered labels (Kalam). Reusable as the first
// ~3 s of every episode: <RouletteIntro land={k} />.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";

const INK = "#241726", FONT = "RouletteHand";
export const FIELDS = [
  { label: "ANIMALS", col: "#e2453c" },
  { label: "FAIL", col: "#f2a93b" },
  { label: "CON ARTIST", col: "#7b5ac9" },
  { label: "MYSTERY", col: "#2f8f8a" },
  { label: "DISASTER", col: "#c0392b" },
  { label: "RECORD", col: "#3f6fb5" },
];
const N = FIELDS.length, SEG = 360 / N;
export const SPIN_END = 78; // frame the wheel stops
/** wheel angle (deg) at frame f: fast start, long ease-out, a tiny back-wobble before it settles on field `land` */
export const wheelAngle = (f: number, land: number) => {
  const target = 360 * 5 - land * SEG; // field `land` centred under the top pointer
  const u = Math.min(1, Math.max(0, f / SPIN_END));
  const ease = 1 - (1 - u) ** 3.2;
  const wob = u > 0.82 ? 5 * Math.sin((u - 0.82) * 40) * (1 - u) * 5 : 0;
  return target * ease + wob;
};

const useFont = () => {
  const [ok, setOk] = useState(false);
  const [h] = useState(() => delayRender("roulette font"));
  useEffect(() => {
    const ff = new FontFace(FONT, `url(${staticFile("molasses/kalam-700.woff2")}) format("woff2")`, { weight: "700" });
    ff.load().then((x) => { (document.fonts as unknown as { add: (x: FontFace) => void }).add(x); setOk(true); continueRender(h); })
      .catch(() => { setOk(true); continueRender(h); });
  }, [h]);
  return ok;
};

const pt = (cx: number, cy: number, r: number, deg: number) => [cx + r * Math.sin((deg * Math.PI) / 180), cy - r * Math.cos((deg * Math.PI) / 180)];
const sector = (cx: number, cy: number, r: number, a0: number, a1: number) => {
  const [x0, y0] = pt(cx, cy, r, a0), [x1, y1] = pt(cx, cy, r, a1);
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1} Z`;
};

/** the wheel, centred at (cx, cy) */
const Wheel: React.FC<{ cx: number; cy: number; r: number; angle: number; lit: number; f: number }> = ({ cx, cy, r, angle, lit, f }) => (
  <g>
    <ellipse cx={cx} cy={cy + r + 70} rx={r * 0.95} ry={38} fill="rgba(30,10,40,0.35)" />
    {/* stand */}
    <path d={`M ${cx - 70} ${cy + r - 20} L ${cx - 120} ${cy + r + 70} L ${cx + 120} ${cy + r + 70} L ${cx + 70} ${cy + r - 20} Z`} fill="#8a5a34" stroke={INK} strokeWidth={10} strokeLinejoin="round" />
    <circle cx={cx} cy={cy} r={r + 40} fill="#e8b44a" stroke={INK} strokeWidth={12} />
    {Array.from({ length: 24 }, (_, i) => {
      const [x, y] = pt(cx, cy, r + 20, (i / 24) * 360);
      const on = (Math.floor(f / 3) + i) % 2 === 0;
      return <circle key={i} cx={x} cy={y} r={9} fill={on ? "#fff6c8" : "#c98a2a"} stroke={INK} strokeWidth={4} />;
    })}
    <g transform={`rotate(${angle} ${cx} ${cy})`}>
      {FIELDS.map((fd, i) => {
        const a0 = i * SEG - SEG / 2, a1 = a0 + SEG;
        const [tx, ty] = pt(cx, cy, r * 0.58, i * SEG), rot = i * SEG + 90; // every label reads from the rim in to the hub, like a real wheel
        return (
          <g key={i}>
            <path d={sector(cx, cy, r, a0, a1)} fill={fd.col} stroke={INK} strokeWidth={9} strokeLinejoin="round" />
            <path d={sector(cx, cy, r * 0.97, a0 + 2, a1 - 2)} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={10} />
            {lit === i && <path d={sector(cx, cy, r, a0, a1)} fill="rgba(255,255,220,0.35)" />}
            <text x={tx} y={ty} transform={`rotate(${rot} ${tx} ${ty})`} textAnchor="middle" dominantBaseline="middle"
              fontFamily={FONT} fontWeight={700} fontSize={fd.label.length > 8 ? 46 : fd.label.length > 6 ? 54 : 62} fill="#fffaf0"
              stroke={INK} strokeWidth={11} paintOrder="stroke" strokeLinejoin="round">{fd.label}</text>
          </g>
        );
      })}
      {FIELDS.map((_, i) => { const [x, y] = pt(cx, cy, r - 6, i * SEG - SEG / 2); return <circle key={i} cx={x} cy={y} r={11} fill="#f4f1e6" stroke={INK} strokeWidth={5} />; })}
    </g>
    <circle cx={cx} cy={cy} r={70} fill="#e8b44a" stroke={INK} strokeWidth={10} />
    <path d={`M ${cx} ${cy - 40} L ${cx + 12} ${cy - 12} L ${cx + 40} ${cy - 10} L ${cx + 18} ${cy + 8} L ${cx + 26} ${cy + 38} L ${cx} ${cy + 22} L ${cx - 26} ${cy + 38} L ${cx - 18} ${cy + 8} L ${cx - 40} ${cy - 10} L ${cx - 12} ${cy - 12} Z`}
      fill="#fff6c8" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
  </g>
);

/** Kalle: a city pigeon in a flat cap and a red bow tie, one wing on the wheel rim */
export const Kalle: React.FC<{ x: number; y: number; push: number; eyes: "lid" | "wide" }> = ({ x, y, push, eyes }) => (
  <g transform={`translate(${x} ${y})`}>
    {/* legs */}
    <path d="M -30 150 L -36 230 M 30 150 L 36 230" stroke="#e07a86" strokeWidth={14} strokeLinecap="round" />
    <path d="M -64 232 L -8 232 M 8 232 L 64 232" stroke="#e07a86" strokeWidth={14} strokeLinecap="round" />
    {/* body */}
    <path d="M -110 40 C -150 -60 -40 -120 20 -100 C 120 -70 140 60 90 140 C 50 190 -70 190 -100 130 Z" fill="#9aa3b5" stroke={INK} strokeWidth={12} strokeLinejoin="round" />
    <path d="M -60 40 C -40 -10 40 -10 60 40 C 70 110 30 160 -10 160 C -50 160 -75 110 -60 40 Z" fill="#c9cfdb" />
    {/* tail */}
    <path d="M 95 110 L 175 150 L 160 175 L 80 150 Z" fill="#6f7890" stroke={INK} strokeWidth={10} strokeLinejoin="round" />
    {/* wing reaching to the wheel */}
    <g transform={`rotate(${-18 - 22 * push} -60 -10)`}>
      <path d="M -40 -40 C -120 -90 -220 -95 -290 -70 C -310 -62 -318 -40 -300 -30 C -318 -18 -312 4 -290 6 C -300 22 -286 40 -262 34 C -255 50 -232 56 -214 44 C -160 60 -100 60 -40 40 Z"
        fill="#8a93a8" stroke={INK} strokeWidth={11} strokeLinejoin="round" />
      <path d="M -150 -62 C -120 -40 -100 -10 -96 20" stroke="#6f7890" strokeWidth={10} fill="none" strokeLinecap="round" />
      <path d="M -290 -70 C -260 -52 -250 -40 -300 -30 M -300 -30 C -268 -12 -262 -2 -290 6 M -290 6 C -262 18 -258 26 -262 34" stroke={INK} strokeWidth={5} fill="none" />
    </g>
    {/* neck sheen */}
    <path d="M -55 -80 C -20 -60 30 -60 55 -82 L 50 -40 C 20 -25 -25 -25 -50 -42 Z" fill="#4fa889" opacity={0.9} />
    <path d="M -50 -60 C -20 -45 25 -45 52 -62" stroke="#8a5ac9" strokeWidth={10} fill="none" opacity={0.8} />
    {/* head */}
    <circle cx={0} cy={-150} r={78} fill="#9aa3b5" stroke={INK} strokeWidth={12} />
    {/* beak */}
    <path d="M -78 -150 L -128 -136 L -78 -124 Z" fill="#e8a33a" stroke={INK} strokeWidth={8} strokeLinejoin="round" />
    <ellipse cx={-74} cy={-156} rx={12} ry={9} fill="#f4f1e6" stroke={INK} strokeWidth={5} />
    {/* eyes: deadpan lids, or wide for the reveal */}
    {[-34, 18].map((ex, i) => eyes === "lid" ? (
      <g key={i}>
        <ellipse cx={ex} cy={-160} rx={20} ry={20} fill="#ff9a3a" stroke={INK} strokeWidth={6} />
        <circle cx={ex - 4} cy={-156} r={8} fill={INK} />
        <path d={`M ${ex - 23} -164 L ${ex + 23} -164 A 23 23 0 0 0 ${ex - 23} -164 Z`} fill="#9aa3b5" stroke={INK} strokeWidth={6} />
      </g>
    ) : (
      <g key={i}>
        <circle cx={ex} cy={-162} r={24} fill="#ffffff" stroke={INK} strokeWidth={6} />
        <circle cx={ex - 6} cy={-160} r={9} fill={INK} />
      </g>
    ))}
    {/* flat cap */}
    <path d="M -70 -205 C -60 -255 60 -260 78 -205 Z" fill="#4a4a52" stroke={INK} strokeWidth={10} strokeLinejoin="round" />
    <path d="M -72 -205 C -100 -200 -128 -190 -120 -180 C -90 -186 -70 -192 -60 -196 Z" fill="#3a3a40" stroke={INK} strokeWidth={8} strokeLinejoin="round" />
    {/* bow tie */}
    <path d="M 0 -70 L -48 -96 L -48 -44 Z M 0 -70 L 48 -96 L 48 -44 Z" fill="#d8343a" stroke={INK} strokeWidth={8} strokeLinejoin="round" />
    <circle cx={0} cy={-70} r={13} fill="#b02a30" stroke={INK} strokeWidth={6} />
  </g>
);

export const RouletteIntro: React.FC<{ land?: number }> = ({ land = 1 }) => {
  const f = useCurrentFrame();
  const ready = useFont();
  if (!ready) return null;
  const ang = wheelAngle(f, land);
  const cur = ((Math.round(-ang / SEG) % N) + N) % N; // field under the pointer
  const stopped = f >= SPIN_END;
  const push = f < 10 ? Math.sin((f / 10) * Math.PI) : 0;
  const tick = (((ang % SEG) + SEG) % SEG) / SEG; // pointer flicks back as each peg passes
  const flick = stopped ? 0 : Math.max(0, 1 - tick * 4) * 14;
  const cx = 500, cy = 960, r = 370;
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 45%, #ffd98a 0%, #f2994a 38%, #b4456a 72%, #4a2a5e 100%)" }}>
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        {/* spotlight beams + confetti */}
        <path d="M 540 -40 L 120 1600 L 960 1600 Z" fill="rgba(255,255,230,0.12)" />
        {Array.from({ length: 40 }, (_, i) => {
          const x = (i * 197) % 1080, y = ((i * 331 + f * (3 + (i % 4))) % 2000) - 40;
          return <rect key={i} x={x} y={y} width={18} height={30} rx={4} fill={["#ffe26a", "#6ad1ff", "#ff7a9a", "#9aff8a"][i % 4]} stroke={INK} strokeWidth={3}
            transform={`rotate(${(i * 47 + f * 6) % 360} ${x + 9} ${y + 15})`} opacity={0.85} />;
        })}
        {/* floor */}
        <path d="M 0 1500 Q 540 1440 1080 1500 L 1080 1920 L 0 1920 Z" fill="#5a3a6e" stroke={INK} strokeWidth={10} />
        <Wheel cx={cx} cy={cy} r={r} angle={ang} lit={stopped ? cur : -1} f={f} />
        {!stopped && f > 2 && [0, 120, 240].map((a0, i) => {
          const sp = Math.min(1, (SPIN_END - f) / 40), a = a0 + ang * 0.15, L = 50 * sp, [x0, y0] = pt(cx, cy, r + 75, a), [x1, y1] = pt(cx, cy, r + 75, a + L);
          return sp > 0.1 ? <path key={i} d={`M ${x0} ${y0} A ${r + 75} ${r + 75} 0 0 1 ${x1} ${y1}`} stroke={INK} strokeWidth={10} fill="none" strokeLinecap="round" opacity={0.8 * sp} /> : null;
        })}
        {/* pointer */}
        <g transform={`rotate(${flick} ${cx} ${cy - r - 70})`}>
          <path d={`M ${cx - 46} ${cy - r - 110} L ${cx + 46} ${cy - r - 110} L ${cx} ${cy - r + 10} Z`} fill="#d8343a" stroke={INK} strokeWidth={11} strokeLinejoin="round" />
          <circle cx={cx} cy={cy - r - 100} r={20} fill="#fff6c8" stroke={INK} strokeWidth={7} />
        </g>
        <g transform="translate(905 1395) scale(0.82) translate(-905 -1395)"><Kalle x={930} y={1395} push={push} eyes={stopped ? "wide" : "lid"} /></g>
        {/* title tag */}
        <g transform="rotate(-4 540 260)">
          <rect x={110} y={180} width={860} height={170} rx={26} fill="#fff3d6" stroke={INK} strokeWidth={9} />
          <text x={540} y={270} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={84} fill={INK}>HISTORY ROULETTE</text>
          <rect x={250} y={310} width={580} height={9} rx={4} fill="#c0392b" />
        </g>
        {stopped && (
          <g transform={`rotate(3 540 1700) scale(${Math.min(1, 0.6 + (f - SPIN_END) * 0.08)})`} style={{ transformOrigin: "540px 1700px" }}>
            <rect x={300} y={1620} width={480} height={150} rx={24} fill="#fff3d6" stroke={INK} strokeWidth={9} />
            <text x={540} y={1712} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={90} fill={FIELDS[cur].col} stroke={INK} strokeWidth={6} paintOrder="stroke">{FIELDS[cur].label}!</text>
          </g>
        )}
      </svg>
    </AbsoluteFill>
  );
};
export const ROULETTE_FRAMES = 110;
