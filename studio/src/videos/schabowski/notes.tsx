// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, PR, SEAT_Z, TABLE_Z, CORR, TVCAM, BAR_Z, BOOTH, WALL_E, WALL_W } from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "SchabowskiHand";

type Note = {
  scene: Scene; a: number; b: number; // frames
  title: string; sub?: string;
  x: number; y: number; tilt?: number; // tag centre in the 1080x1920 frame, tilt in degrees
  big?: boolean; // a date / title card: larger, red underline
  anchor?: V3 | ((t: number) => V3); // world point the arrow points at
};

const end = (s: Scene) => SHOTS[SID[s] - 1].b;
const on = (i: number) => WF(i) - 2;
const px = PR[0];

const NOTES: Note[] = [
  { scene: "hook", a: on(1), b: end("hook") - 1, title: "BERLIN, 1989", sub: "Bornholmer Straße", x: 330, y: 300, tilt: -4, big: true },
  { scene: "memo", a: on(9) + 2, b: end("memo") - 1, title: "THE NOTE", sub: "a new travel rule", x: 620, y: 420, tilt: 3, anchor: [px + 0.95, 0.8, TABLE_Z] },
  { scene: "est", a: on(17), b: on(22) - 1, title: "9 November 1989", sub: "Thursday", x: 540, y: 300, tilt: -3, big: true },
  { scene: "est", a: on(23), b: end("est") - 1, title: "THE WALL", sub: "1961 – 1989 · 155 km", x: 330, y: 330, tilt: -3, anchor: [-25, 3.4, WALL_E] },
  { scene: "est", a: on(28), b: end("est") - 1, title: "EAST", x: 820, y: 640, tilt: 4, anchor: [20, 2, 80] },
  { scene: "est", a: on(28) + 6, b: end("est") - 1, title: "WEST", x: 300, y: 1560, tilt: -4, anchor: [-70, 14, -58] },
  { scene: "press", a: on(35), b: on(41) + 4, title: "Günter Schabowski", sub: "Politburo spokesman", x: 560, y: 360, tilt: -2, anchor: [px, 1.5, SEAT_Z] },
  { scene: "press", a: on(41) + 5, b: end("press") - 1, title: "6:00 pm", sub: "live on GDR TV", x: 330, y: 330, tilt: 3, big: true },
  { scene: "yawn", a: on(45), b: end("yawn") - 1, title: "≈ 1 hour", sub: "of announcements", x: 560, y: 330, tilt: -3 },
  { scene: "handoff", a: on(51), b: on(59) - 4, title: "Egon Krenz", sub: "party leader", x: 330, y: 380, tilt: -3, anchor: [CORR[0] - 0.45, 2.0, -0.6] },
  { scene: "handoff", a: on(64), b: end("handoff") - 1, title: "meant for: 10 Nov.", sub: "the next morning", x: 560, y: 340, tilt: 2, big: true },
  { scene: "read", a: on(70), b: on(76) - 2, title: "6:53 pm", x: 330, y: 330, tilt: -3, big: true },
  { scene: "read", a: on(76), b: end("read") - 1, title: "private travel abroad", sub: "no reasons needed", x: 540, y: 340, tilt: 2 },
  { scene: "ask", a: on(85), b: end("ask") - 1, title: "\u201cWhen?\u201d", sub: "a reporter, front row", x: 360, y: 360, tilt: -3, anchor: [px + 1.3, 2.0, 0.55] },
  { scene: "shuffle", a: on(93), b: end("shuffle") - 1, title: "\u201enach meiner Kenntnis \u2026", sub: "\u2026 sofort, unverz\u00fcglich.\u201c", x: 540, y: 330, tilt: -2 },
  { scene: "live", a: on(102), b: end("live") - 1, title: "LIVE", sub: "GDR television", x: 320, y: 420, tilt: -3, anchor: [TVCAM[0], 1.68, TVCAM[2]] },
  { scene: "guards", a: on(109), b: end("guards") - 1, title: "border guards", sub: "no orders", x: 360, y: 380, tilt: 3, anchor: [6.6, 2.1, 46.9] },
  { scene: "westtv", a: on(116), b: end("westtv") - 1, title: "10:42 pm \u00b7 ARD", sub: "\u201eDie Tore in der Mauer stehen weit offen\u201c", x: 540, y: 330, tilt: -2 },
  { scene: "didnt", a: on(127) + 2, b: end("didnt") - 1, title: "still closed", x: 560, y: 600, tilt: 3, anchor: [1.5, 1.1, BAR_Z] },
  { scene: "crowd", a: on(135), b: on(141) - 2, title: "BORNHOLMER STRASSE", sub: "\u2248 20,000 people", x: 540, y: 330, tilt: -2 },
  { scene: "crowd", a: on(141) - 1, b: end("crowd") - 1, title: "\u201eTor auf!\u201c", sub: "= open the gate!", x: 540, y: 330, tilt: 3, big: true },
  { scene: "jaeger", a: on(145), b: end("jaeger") - 1, title: "Harald J\u00e4ger", sub: "head of passport control", x: 380, y: 360, tilt: -3, anchor: [7.6, 2.2, 46.8] },
  { scene: "stamp", a: on(155), b: on(162) - 4, title: "9:20 pm", sub: "the first few let out", x: 360, y: 330, tilt: 3, big: true },
  { scene: "stamp", a: on(162) + 2, b: end("stamp") - 1, title: "stamped \u201cinvalid\u201d", sub: "no way back", x: 540, y: 420, tilt: -3, anchor: [7.12, 1.04, BOOTH[2]] },
  { scene: "open", a: on(169), b: end("open") - 1, title: "11:30 pm", sub: "the first crossing to open", x: 380, y: 330, tilt: -3, big: true },
  { scene: "end", a: on(180), b: end("end") - 50, title: "28 years", sub: "13 Aug 1961 \u2013 9 Nov 1989", x: 540, y: 330, tilt: 2 },
  { scene: "end", a: end("end") - 48, b: TOTAL, title: "9 November 1989", sub: "Bornholmer Stra\u00dfe, Berlin", x: 540, y: 330, tilt: -2, big: true },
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
    const ff = new FontFace(FONT, `url(${staticFile("schabowski/kalam-700.woff2")}) format("woff2")`, { weight: "700" });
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
