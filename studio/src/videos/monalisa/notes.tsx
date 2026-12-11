// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import {
  FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, MONA, GX, PERU_LIFT, PERU_TOP, PERU_DOOR, FRAME_STEP, DESK, DEALER, SX, STAIR_Y, DOOR_Z, PICASSO,
} from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "MonaHand";

type Note = {
  scene: Scene; a: number; b: number; // frames
  title: string; sub?: string;
  x: number; y: number; tilt?: number; // tag centre in the 1080x1920 frame, tilt in degrees
  big?: boolean; // a date / title card: larger, red underline
  anchor?: V3 | ((t: number) => V3); // world point the arrow points at
};

const end = (s: Scene) => SHOTS[SID[s] - 1].b;
const on = (i: number) => WF(i) - 2;

const [MX, MY, MZ] = MONA;
const NOTES: Note[] = [
  // hook (1914)
  { scene: "hook", a: on(2), b: end("hook") - 1, title: "THE LOUVRE, PARIS", sub: "January 1914", x: 540, y: 300, tilt: -3, big: true },
  // Paris 1911
  { scene: "est", a: on(11), b: end("est") - 1, title: "PARIS, 1911", x: 360, y: 300, tilt: -4, big: true },
  { scene: "est", a: on(12) + 4, b: end("est") - 1, title: "THE LOUVRE", x: 620, y: 620, tilt: 3, anchor: [40, 14, 8] },
  // the gallery
  { scene: "gallery", a: on(15), b: on(19) - 3, title: "SALON CARRÉ", sub: "the Louvre's grand gallery", x: 540, y: 300, tilt: -3 },
  { scene: "gallery", a: on(19) + 2, b: end("gallery") - 1, title: "LA JOCONDE", sub: "Leonardo da Vinci · c. 1503-19", x: 540, y: 330, tilt: 2, anchor: [MX, MY + 0.45, MZ + 0.1] },
  // the night before
  { scene: "hide", a: on(26), b: on(33) - 1, title: "SUNDAY NIGHT", sub: "20 August 1911", x: 400, y: 300, tilt: -3, big: true },
  { scene: "hide", a: on(33), b: end("hide") - 1, title: "storeroom", x: 360, y: 420, tilt: -3, anchor: [GX + 2.9, 1.7, -7.0] },
  // who he is
  { scene: "who", a: on(37), b: end("who") - 1, title: "VINCENZO PERUGGIA", sub: "29 · glazier, ex-Louvre worker", x: 540, y: 300, tilt: -2 },
  { scene: "who", a: on(43) - 4, b: end("who") - 1, title: "glass case", x: 300, y: 560, tilt: 3, anchor: [MX - 0.3, MY + 0.35, MZ + 0.2] },
  // Monday
  { scene: "theft", a: on(46), b: on(51) - 4, title: "MONDAY, 21 AUG 1911", sub: "early morning · museum closed", x: 540, y: 300, tilt: -3, big: true },
  { scene: "theft", a: on(53), b: end("theft") - 1, title: "white work smock", x: 360, y: 1520, tilt: 3, anchor: [PERU_LIFT[0] - 0.12, 0.75, PERU_LIFT[2]] },
  { scene: "frame", a: on(59), b: end("frame") - 1, title: "FRAME + GLASS CASE", sub: "left in the stairwell", x: 540, y: 340, tilt: -2, anchor: [FRAME_STEP[0] + 0.33, FRAME_STEP[1] + 0.9, FRAME_STEP[2]] },
  // getting out
  { scene: "stairs", a: on(66), b: on(76) - 4, title: "service staircase", x: 540, y: 1600, tilt: 2 },
  { scene: "stairs", a: on(77), b: on(80) - 4, title: "POPLAR PANEL", sub: "77 × 53 cm · 30 × 21 in", x: 540, y: 330, tilt: -3 },
  { scene: "stairs", a: on(82), b: end("stairs") - 1, title: "under the smock", x: 300, y: 1450, tilt: 3, anchor: [PERU_TOP[0], 0.85, PERU_TOP[2]] },
  { scene: "door", a: on(88), b: on(92) - 2, title: "LOCKED", sub: "he unscrews the knob", x: 560, y: 330, tilt: -3 },
  { scene: "door", a: on(94), b: end("door") - 1, title: "a plumber, Sauvet", sub: "took him for a co-worker", x: 540, y: 330, tilt: 2, anchor: [SX - 0.75, STAIR_Y + 1.85, DOOR_Z + 1.3] },
  // the world looks
  { scene: "news", a: on(100), b: end("news") - 1, title: "FRONT PAGES WORLDWIDE", sub: "the Louvre shut for a week", x: 540, y: 330, tilt: -3 },
  { scene: "police", a: on(107), b: on(112) - 2, title: "SEPTEMBER 1911", sub: "police questioning", x: 540, y: 300, tilt: -2, big: true },
  { scene: "police", a: on(112), b: on(119) - 4, title: "PABLO PICASSO, 29", x: 560, y: 330, tilt: 3, anchor: [PICASSO[0], 2.0, PICASSO[2]] },
  { scene: "police", a: on(120), b: end("police") - 1, title: "2 IBERIAN STONE HEADS", sub: "taken from the Louvre in 1907", x: 540, y: 330, tilt: -2, anchor: [DESK[0] + 0.2, 1.15, DESK[2] + 0.15] },
  // where she was
  { scene: "trunk", a: on(132), b: on(140) - 2, title: "his room, Paris", x: 360, y: 300, tilt: -3 },
  { scene: "trunk", a: on(140), b: end("trunk") - 1, title: "28 MONTHS", sub: "Aug 1911 → Dec 1913", x: 540, y: 300, tilt: 3, big: true },
  { scene: "florence", a: on(144), b: on(147) - 2, title: "FLORENCE", sub: "December 1913", x: 400, y: 300, tilt: -3, big: true },
  { scene: "florence", a: on(147), b: end("florence") - 1, title: "dealer Alfredo Geri", sub: "called the police", x: 560, y: 330, tilt: 2, anchor: [DEALER[0], 2.0, DEALER[2]] },
  // the strangest part
  { scene: "hooks", a: on(155), b: on(163) - 3, title: "THE LOUVRE REOPENS", sub: "one week after the theft", x: 540, y: 300, tilt: -3, big: true },
  { scene: "hooks", a: on(165), b: end("hooks") - 1, title: "4 IRON HOOKS", x: 540, y: 520, tilt: 3, anchor: [MX + 0.3, MY + 0.42, MZ + 0.12] },
  { scene: "famous", a: on(169), b: end("famous") - 1, title: "JANUARY 1914", sub: "back on the wall", x: 540, y: 300, tilt: -3, big: true },
  { scene: "wink", a: WF(182) + 6, b: TOTAL, title: "The Mona Lisa theft", sub: "Paris · 21 August 1911", x: 540, y: 330, tilt: -2, big: true },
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
    const ff = new FontFace(FONT, `url(${staticFile("monalisa/kalam-700.woff2")}) format("woff2")`, { weight: "700" });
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
