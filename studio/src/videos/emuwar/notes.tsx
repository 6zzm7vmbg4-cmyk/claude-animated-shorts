// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import {
  FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, HOOK_EMU, GUN_HOOK, GUN_DAM, FARMERS, TRUCK_STOP_X, truckArriveX, AIM_EMU, RISE, RISE_H, DAM, TABLE,
} from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "EmuHand";

type Note = {
  scene: Scene; a: number; b: number; // frames
  title: string; sub?: string;
  x: number; y: number; tilt?: number; // tag centre in the 1080x1920 frame, tilt in degrees
  big?: boolean; // a date / title card: larger, red underline
  anchor?: V3 | ((t: number) => V3); // world point the arrow points at
};

const end = (s: Scene) => SHOTS[SID[s] - 1].b;
const on = (i: number) => WF(i) - 2;

const NOTES: Note[] = [
  // hook (the question is spoken; the tags give place, time and what we are looking at)
  { scene: "hook", a: on(1), b: on(6) - 1, title: "LEWIS GUN", sub: "machine gun, 1914-", x: 330, y: 1340, tilt: -3, anchor: [GUN_HOOK[0], 1.0, GUN_HOOK[2] - 0.6] },
  { scene: "hook", a: on(6) + 3, b: end("hook") - 1, title: "the enemy", x: 700, y: 1380, tilt: 4, anchor: [HOOK_EMU[0], 1.5, HOOK_EMU[2]] },
  // the invasion
  { scene: "invade", a: on(8), b: on(16) - 1, title: "WESTERN AUSTRALIA", sub: "November 1932", x: 540, y: 300, tilt: -3, big: true },
  { scene: "invade", a: on(16), b: end("invade") - 1, title: "≈ 20,000 emus", sub: "Campion wheat belt", x: 520, y: 320, tilt: 2, big: true },
  { scene: "fence", a: on(24), b: on(28) - 1, title: "wheat crop", x: 760, y: 560, tilt: -3, anchor: [-15, 0.8, -12] },
  { scene: "fence", a: on(28), b: end("fence") - 1, title: "broken fences", sub: "let the rabbits in too", x: 560, y: 360, tilt: 3 },
  // why an army?
  { scene: "farmers", a: on(31), b: on(39) - 1, title: "WHY AN ARMY?", x: 540, y: 300, tilt: -4, big: true },
  { scene: "farmers", a: on(40), b: on(46) - 1, title: "WWI veterans", sub: "now wheat farmers", x: 330, y: 1500, tilt: -3, anchor: [FARMERS[0][0] - 0.12, 1.2, FARMERS[0][2]] },
  { scene: "farmers", a: on(46), b: end("farmers") - 1, title: "asked the Defence Minister", sub: "Sir George Pearce", x: 540, y: 330, tilt: 2 },
  // the army arrives
  { scene: "arrive", a: on(52), b: on(56) - 1, title: "Maj. G. P. W. Meredith", sub: "Royal Australian Artillery", x: 560, y: 330, tilt: -2,
    anchor: (t) => [truckArriveX(t) + 1.75, 2.9, 1.75] },
  { scene: "arrive", a: on(56), b: end("arrive") - 1, title: "2 Lewis guns", sub: "+ 10,000 rounds", x: 560, y: 330, tilt: 3, anchor: [TRUCK_STOP_X + 1.0, 2.1, 1.3] },
  { scene: "bullets", a: on(62), b: end("bullets") - 1, title: "10,000 bullets", sub: "vs ≈ 20,000 emus", x: 540, y: 340, tilt: -3, big: true },
  // the ambush
  { scene: "ambush", a: on(70), b: on(76) - 1, title: "4 NOV 1932", sub: "day 3: ambush at a dam", x: 540, y: 300, tilt: -3, big: true },
  { scene: "ambush", a: on(76), b: on(80) - 1, title: "1,000+ emus", x: 700, y: 520, tilt: 3, anchor: [86, 1.3, 8] },
  { scene: "ambush", a: on(84), b: end("ambush") - 1, title: "JAMMED", sub: "after ≈ 12 birds", x: 700, y: 640, tilt: 4, big: true, anchor: [GUN_DAM[0] + 0.4, GUN_DAM[1] + 1.05, GUN_DAM[2] - 0.1] },
  // the chase
  { scene: "chase", a: on(86), b: on(92) - 1, title: "gun on a truck", x: 330, y: 330, tilt: -3 },
  { scene: "chase", a: on(93), b: end("chase") - 1, title: "emus: up to 50 km/h", sub: "(31 mph)", x: 540, y: 320, tilt: 2, big: true },
  // why no hits?
  { scene: "aim", a: on(107), b: on(112) - 1, title: "WHY NO HITS?", x: 540, y: 300, tilt: -4, big: true },
  { scene: "aim", a: on(112), b: end("aim") - 1, title: "≈ 1.8 m", sub: "(6 ft) tall", x: 330, y: 360, tilt: -3, anchor: [AIM_EMU[0], 1.85, AIM_EMU[2]] },
  { scene: "lookout", a: on(116), b: on(120) - 1, title: "LOOKOUT", sub: "keeps watch while the flock eats", x: 540, y: 330, tilt: 3, anchor: [RISE[0], RISE_H + 2.1, RISE[2]] },
  { scene: "lookout", a: on(126), b: end("lookout") - 1, title: "\u201cguerrilla tactics\u201d", sub: "ornithologist D. L. Serventy", x: 540, y: 300, tilt: -2 },
  // the count
  { scene: "count", a: on(133), b: on(138) - 1, title: "10 DEC 1932", sub: "Meredith's report", x: 540, y: 300, tilt: -3, big: true },
  { scene: "count", a: on(138), b: on(145) - 1, title: "9,860 rounds", x: 560, y: 1300, tilt: 3, big: true, anchor: [TABLE[0] - 2.7, 0.3, TABLE[2] - 0.1] },
  { scene: "count", a: on(145), b: on(150) - 1, title: "986 emus", sub: "confirmed kills", x: 540, y: 320, tilt: -3, big: true },
  { scene: "count", a: on(150), b: end("count") - 1, title: "≈ 10 rounds per bird", x: 540, y: 320, tilt: 2, big: true },
  // the answer
  { scene: "tank", a: on(165), b: end("tank") - 1, title: "Maj. Meredith", sub: "to the press, 1932", x: 330, y: 330, tilt: -3 },
  { scene: "home", a: on(181), b: on(185) - 1, title: "army withdrawn", sub: "10 Dec 1932", x: 540, y: 330, tilt: -2 },
  { scene: "home", a: WF(187) + 16, b: TOTAL, title: "The Great Emu War", sub: "Western Australia · 1932", x: 540, y: 330, tilt: -2, big: true },
];

// ---------------- projection ----------------
const pcam = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.2, 1500);
const pv = new THREE.Vector3();
const project = (scene: Scene, f: number, p: V3): [number, number] | null => {
  const c = camAt(SID[scene], f);
  pcam.fov = c.fov; pcam.updateProjectionMatrix();
  pcam.position.set(...c.pos); pcam.up.set(0, 1, 0); pcam.lookAt(...c.look); pcam.rotateZ(c.roll);
  pcam.updateMatrixWorld();
  pv.set(...p).project(pcam);
  if (pv.z > 1) return null;
  return [(pv.x * 0.5 + 0.5) * 1080, (0.5 - pv.y * 0.5) * 1920];
};

// ---------------- drawing ----------------
const popIn = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2); // back-out overshoot
const textW = (s: string, px: number) => s.length * px * 0.5 + 10; // Kalam bold average advance ≈ 0.5 em

const Tag: React.FC<{ n: Note; f: number }> = ({ n, f }) => {
  const kIn = (f - n.a) / 7, kOut = (n.b - f) / 5;
  const s = popIn(kIn) * (kOut < 1 ? 0.85 + 0.15 * Math.max(0, kOut) : 1);
  const o = Math.min(1, kIn * 3, Math.max(0, kOut));
  const T = n.big ? 84 : 60, S = n.big ? 46 : 40;
  const w = Math.max(textW(n.title, T), n.sub ? textW(n.sub, S) : 0) + 64;
  const h = T * 1.15 + (n.sub ? S * 1.2 : 0) + 34;
  // arrow from the tag's nearest edge to the projected anchor
  let arrow: React.ReactNode = null;
  if (n.anchor) {
    const t = f / FPS, p = typeof n.anchor === "function" ? n.anchor(t) : n.anchor, q = project(n.scene, f, p);
    if (q) {
      const [tx, ty] = q, dx = tx - n.x, dy = ty - n.y;
      // start on the tag border along the line to the tip
      const sc = Math.min(Math.abs((w / 2 + 6) / (dx || 1e-6)), Math.abs((h / 2 + 6) / (dy || 1e-6)));
      const sx = n.x + dx * sc, sy = n.y + dy * sc;
      const L = Math.hypot(tx - sx, ty - sy);
      if (L > 40) {
        const ux = (tx - sx) / L, uy = (ty - sy) / L;
        const ex = tx - ux * 26, ey = ty - uy * 26; // stop short of the object
        const bend = Math.min(120, L * 0.25), mx = (sx + ex) / 2 - uy * bend, my = (sy + ey) / 2 + ux * bend;
        const draw = Math.min(1, Math.max(0, (f - n.a - 3) / 8));
        const len = L * 1.15;
        // head direction: tangent at the end of the quadratic curve
        const hx = ex - mx, hy = ey - my, hl = Math.hypot(hx, hy) || 1, ax = hx / hl, ay = hy / hl, HL = 34;
        const head = `M ${ex - ax * HL - ay * HL * 0.6} ${ey - ay * HL + ax * HL * 0.6} L ${ex} ${ey} L ${ex - ax * HL + ay * HL * 0.6} ${ey - ay * HL - ax * HL * 0.6}`;
        const path = `M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`;
        arrow = (
          <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, opacity: o }}>
            <path d={path} stroke={PAPER} strokeWidth={17} fill="none" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
            <path d={path} stroke={INK} strokeWidth={8} fill="none" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
            {draw >= 1 && <path d={head} stroke={PAPER} strokeWidth={17} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
            {draw >= 1 && <path d={head} stroke={INK} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
          </svg>
        );
      }
    }
  }
  return (
    <>
      {arrow}
      <div style={{
        position: "absolute", left: n.x - w / 2, top: n.y - h / 2, width: w, height: h, boxSizing: "border-box",
        transform: `rotate(${n.tilt ?? 0}deg) scale(${s})`, opacity: o,
        background: PAPER, border: `7px solid ${INK}`, borderRadius: 22, boxShadow: `6px 8px 0 rgba(36,23,38,0.35)`,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        fontFamily: FONT, color: INK, lineHeight: 1.05, whiteSpace: "nowrap",
      }}>
        <div style={{ fontSize: T, fontWeight: 700, borderBottom: n.big ? `7px solid ${ACCENT}` : undefined, paddingBottom: n.big ? 2 : 0 }}>{n.title}</div>
        {n.sub && <div style={{ fontSize: S, fontWeight: 700, opacity: 0.8, marginTop: 6 }}>{n.sub}</div>}
      </div>
    </>
  );
};

/** loads the hand-lettered face (Kalam Bold, SIL OFL) once before the first frame renders */
const useFont = () => {
  const [ready, setReady] = useState(false);
  const [h] = useState(() => delayRender("notes font"));
  useEffect(() => {
    const ff = new FontFace(FONT, `url(${staticFile("molasses/kalam-700.woff2")}) format("woff2")`, { weight: "700" });
    ff.load().then((x) => { (document.fonts as unknown as { add: (x: FontFace) => void }).add(x); setReady(true); continueRender(h); }).catch(() => { setReady(true); continueRender(h); });
  }, [h]);
  return ready;
};

export const Notes: React.FC = () => {
  const f = useCurrentFrame();
  const ready = useFont();
  if (!ready) return null;
  const live = NOTES.filter((n) => f >= n.a && f < n.b);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, transformOrigin: "0 0" }}>
        {live.map((n, i) => <Tag key={i} n={n} f={f} />)}
      </div>
    </AbsoluteFill>
  );
};
