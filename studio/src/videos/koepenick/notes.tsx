// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, hookCaptX, JUNK, DOOR, TABLE, PLAT_Y, WAX, W } from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "MolassesHand";

type Note = {
  scene: Scene; a: number; b: number; // frames
  title: string; sub?: string;
  x: number; y: number; tilt?: number; // tag centre in the 1080x1920 frame, tilt in degrees
  big?: boolean; // a date / title card: larger, red underline
  anchor?: V3 | ((t: number) => V3); // world point the arrow points at
};

const end = (s: Scene) => SHOTS[SID[s] - 1].b;
const on = (i: number) => WF(i) - 2;
const vx = (t: number) => 100.2 + 0.8 * Math.max(0, t - W(140));

const NOTES: Note[] = [
  { scene: "hook", a: on(1), b: on(9) - 4, title: "KÖPENICK, 1906", sub: "16 October", x: 360, y: 300, tilt: -4, big: true },
  { scene: "hook", a: on(14), b: end("hook") - 1, title: "second-hand", sub: "captain's uniform", x: 330, y: 380, tilt: -3, anchor: (t) => [hookCaptX(t) - 0.05, 1.15, 1.0] },
  { scene: "voigt", a: on(16), b: on(25) - 1, title: "WILHELM VOIGT", sub: "shoemaker, aged 57", x: 540, y: 300, tilt: 3, big: true },
  { scene: "voigt", a: on(25), b: end("voigt") - 1, title: "no papers", sub: "→ no work", x: 330, y: 330, tilt: -3 },
  { scene: "junk", a: on(35), b: on(39) - 1, title: "CAPTAIN'S UNIFORM", sub: "1st Foot Guards", x: 560, y: 330, tilt: 2, anchor: [JUNK[0] + 1.0, 1.75, JUNK[2] - 0.32] },
  { scene: "junk", a: on(39), b: end("junk") - 1, title: "second-hand dealer", x: 640, y: 380, tilt: -3, anchor: [JUNK[0] + 1.95, 2.05, JUNK[2] - 0.75] },
  { scene: "squad", a: on(45), b: on(51) - 4, title: "≈ 10 grenadiers", sub: "stopped in the street", x: 560, y: 330, tilt: -2 },
  { scene: "train", a: on(60), b: on(63) - 1, title: "→ KÖPENICK", sub: "by train, east of Berlin", x: 540, y: 320, tilt: -3 },
  { scene: "train", a: on(64), b: end("train") - 1, title: "beer + Bockwurst", sub: "on the captain", x: 560, y: 330, tilt: 3 },
  { scene: "hall", a: on(70), b: on(77) - 4, title: "TOWN HALL", sub: "brand new, 1904", x: 330, y: 330, tilt: -3, big: true },
  { scene: "hall", a: on(78), b: end("hall") - 1, title: "the mayor", sub: "under arrest", x: 560, y: 340, tilt: 2, anchor: [DOOR[0], 2.05, -7.6] },
  { scene: "cash", a: on(86), b: on(93) - 4, title: "4,002 marks", sub: "and 37 pfennigs", x: 540, y: 320, tilt: -2, big: true },
  { scene: "cash", a: on(93) + 6, b: end("cash") - 1, title: "RECEIPT", sub: "signed, false name", x: 540, y: 380, tilt: 3, anchor: [TABLE[0] + 0.28, 0.99, TABLE[2] + 0.22] },
  { scene: "nopass", a: on(110), b: end("nopass") - 1, title: "PASSPORT OFFICE", sub: "not in this building", x: 560, y: 330, tilt: -3 },
  { scene: "prussia", a: on(128), b: end("prussia") - 1, title: "PRUSSIA, 1906", sub: "uniform = authority", x: 540, y: 320, tilt: 2, big: true },
  { scene: "station", a: on(140) + 4, b: on(143), title: "4,002 marks", sub: "in the bag", x: 400, y: 380, tilt: -3, anchor: (t) => [vx(t) + 0.15, PLAT_Y + 0.95, -8.2] },
  { scene: "caught", a: on(144), b: on(149) - 1, title: "26 October 1906", x: 540, y: 300, tilt: -3, big: true },
  { scene: "caught", a: on(149), b: end("caught") - 1, title: "old cellmate", sub: "wanted the reward", x: 330, y: 380, tilt: 3, anchor: [-71.25, 2.15, -0.6] },
  { scene: "prison", a: on(158), b: end("prison") - 1, title: "4 YEARS", sub: "sentenced 1 Dec 1906", x: 540, y: 320, tilt: -2, big: true },
  { scene: "laugh", a: on(166), b: end("laugh") - 1, title: "KAISER WILHELM II", sub: "pardon: 16 Aug 1908", x: 540, y: 320, tilt: 2 },
  { scene: "wax", a: on(175), b: on(178) - 1, title: "WAX FIGURE", sub: "Berlin, days after release", x: 420, y: 360, tilt: -3, anchor: [WAX[0] - 0.1, 2.55, WAX[2]] },
  { scene: "wax", a: on(179), b: end("wax") - 1, title: "signed photos", sub: "sold as souvenirs", x: 560, y: 360, tilt: 3 },
  { scene: "lux", a: on(187), b: on(193) - 1, title: "1910", sub: "passport from Luxembourg", x: 400, y: 320, tilt: -3, big: true },
  { scene: "lux", a: WF(194) + 24, b: TOTAL, title: "The Captain of Köpenick", sub: "Wilhelm Voigt · 16 October 1906", x: 540, y: 330, tilt: -2, big: true },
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
