// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, DOOR, STAGE, STAGE_Y, SHRINE, RYE, CATH, SQZ } from "./story";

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

const NOTES: Note[] = [
  { scene: "hook", a: on(1), b: end("hook") - 1, title: "THE DANCING PLAGUE", sub: "Strasbourg, 1518", x: 540, y: 300, tilt: -3, big: true },
  { scene: "est", a: on(13), b: on(16) - 1, title: "JULY 1518", x: 330, y: 300, tilt: -4, big: true },
  { scene: "est", a: on(16), b: end("est") - 1, title: "FREE IMPERIAL CITY", sub: "of the Holy Roman Empire", x: 560, y: 1480, tilt: 2 },
  { scene: "est", a: on(18), b: end("est") - 1, title: "cathedral", sub: "spire ≈ 142 m", x: 330, y: 330, tilt: -3, anchor: [CATH[0] - 6.5, 84, CATH[2] - 2] },
  { scene: "troffea", a: on(23), b: on(33) - 4, title: "FRAU TROFFEA", x: 380, y: 330, tilt: -3,
    anchor: (t) => [DOOR[0], 2.1, DOOR[2] + (t < WF(30) / FPS ? 0.8 : 2.2)] },
  { scene: "troffea", a: on(34), b: end("troffea") - 1, title: "danced for days", sub: "no music", x: 560, y: 330, tilt: 3 },
  { scene: "join", a: on(40), b: on(44) - 4, title: "dozens in a week", x: 560, y: 330, tilt: -2 },
  { scene: "join", a: on(46), b: end("join") - 1, title: "up to ≈ 400", sub: "estimates: 50 – 400", x: 560, y: 320, tilt: 2, big: true },
  { scene: "doctor", a: on(50), b: on(52) - 1, title: "PHYSICIANS", x: 400, y: 330, tilt: -3, anchor: [5, 2.15, 8.2] },
  { scene: "doctor", a: on(52), b: end("doctor") - 1, title: "\u201cHOT BLOOD\u201d", sub: "a natural illness", x: 560, y: 1520, tilt: 3, big: true },
  { scene: "council", a: on(55), b: on(57) - 1, title: "CITY COUNCIL", x: 540, y: 330, tilt: -3, anchor: [0, 2.9, -SQZ + 0.6] },
  { scene: "council", a: on(57), b: end("council") - 1, title: "CURE: MORE DANCING", x: 540, y: 330, tilt: 2, big: true },
  { scene: "stage", a: on(60), b: on(63) - 1, title: "guild halls opened", sub: "for the dancers", x: 540, y: 320, tilt: -2 },
  { scene: "stage", a: on(63), b: on(67) - 4, title: "WOODEN STAGE", sub: "by the horse market", x: 380, y: 1500, tilt: 3, anchor: [STAGE[0] - 2, STAGE_Y, STAGE[2] + 2.5] },
  { scene: "stage", a: on(68), b: end("stage") - 1, title: "hired musicians", sub: "pipes + drum", x: 560, y: 330, tilt: -3, anchor: [STAGE[0], STAGE_Y + 2.3, STAGE[2] - 1.0] },
  { scene: "advert", a: on(77), b: end("advert") - 1, title: "it spread", sub: "more and more joined", x: 560, y: 330, tilt: 2 },
  { scene: "collapse", a: on(83), b: on(84) + 10, title: "exhaustion", x: 600, y: 360, tilt: -3, anchor: [1.6, 0.5, 4.2] },
  { scene: "collapse", a: on(86), b: on(90) - 2, title: "DEATHS: UNKNOWN", x: 540, y: 330, tilt: 2, big: true },
  { scene: "collapse", a: on(90), b: end("collapse") - 1, title: "\u201c15 a day\u201d", sub: "not in the city's records", x: 540, y: 330, tilt: -2 },
  { scene: "ban", a: on(102), b: end("ban") - 1, title: "BANNED", sub: "public music + dancing", x: 600, y: 360, tilt: 3, big: true, anchor: [2.7, 1.85, -2.1] },
  { scene: "cart", a: on(106), b: on(111) - 4, title: "by cart", x: 360, y: 330, tilt: -3 },
  { scene: "cart", a: on(111), b: end("cart") - 1, title: "SHRINE OF ST VITUS", sub: "near Saverne, ≈ 40 km", x: 540, y: 330, tilt: 2, anchor: [SHRINE[0], 9, SHRINE[2] - 2] },
  { scene: "over", a: on(116), b: end("over") - 1, title: "SEPTEMBER 1518", sub: "the outbreak fades", x: 540, y: 320, tilt: -3, big: true },
  { scene: "ergot", a: on(121), b: on(129) - 4, title: "ERGOT", sub: "a fungus on rye", x: 330, y: 330, tilt: -3, anchor: [RYE[0] - 0.26, 1.16, RYE[2] - 0.35] },
  { scene: "ergot", a: on(130), b: end("ergot") - 1, title: "cuts blood flow", sub: "to hands + feet", x: 560, y: 330, tilt: 3 },
  { scene: "mind", a: on(147), b: on(156) - 1, title: "famine years", sub: "+ smallpox, syphilis", x: 560, y: 330, tilt: -2 },
  { scene: "mind", a: on(157), b: on(164) - 4, title: "ST VITUS", sub: "feared to curse with dancing", x: 560, y: 330, tilt: 3, anchor: [-1.2, 2.75, 3.45] },
  { scene: "mind", a: on(166), b: end("mind") - 1, title: "it spreads", sub: "like yawning", x: 540, y: 330, tilt: 2 },
  { scene: "mpi", a: on(175), b: end("mpi") - 1, title: "MASS PSYCHOGENIC", sub: "ILLNESS  (mass hysteria)", x: 540, y: 330, tilt: -1, big: true },
  { scene: "band", a: on(186), b: WF(192) + 8, title: "cause: still debated", x: 540, y: 330, tilt: 2 },
  { scene: "band", a: WF(192) + 14, b: TOTAL, title: "The Dancing Plague", sub: "Strasbourg · July – Sept 1518", x: 540, y: 330, tilt: -2, big: true },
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
const textW = (s: string, px: number) => [...s].reduce((a, c) => a + (c >= "A" && c <= "Z" ? 0.62 : c === " " ? 0.3 : 0.5), 0) * px + 10; // Kalam bold average advance ≈ 0.5 em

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
