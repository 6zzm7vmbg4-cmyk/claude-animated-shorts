// Our own flat 2D cartoon cast (riflemen, officer, townsfolk, kid, parent) + 2D effects, drawn on a canvas.
// Construction v2 (characters.md, our own cast): superellipse heads (pointed crown 1.75 / full jaw 2.3, chin taper,
// seeded side bulge + tilt), bean torsos, single-stroke limbs with ink-dot hands, a thick-thin plum outline weighted
// away from the light, soft painted crescents, deadpan lidded eyes, no blush, no catchlights.
// Design space 600 x 1000 units (soles at y = 975); the canvas transform scales it.
export const INK = "#241726";
export const SKIN = "#ffe2c2";
const WHITE = "#ffffff";
const MOUTH = "#5a1e28";
const TONGUE = "#e86e78";
type C3 = [number, number, number];
const SH_SKIN: C3 = [0.96, 0.86, 0.84]; // measured shadow/lit ratio on skin heads
const SH_CLOTH: C3 = [0.64, 0.66, 0.74]; // torsos: lit side -> far side ~0.65
const SH_FELT: C3 = [0.62, 0.62, 0.7];

export type Build = "adult" | "stout" | "kid";
export type Outfit = {
  jacket: string; pants: string; boots: string; hat?: string | null; belt?: string | null; buttons?: string; rifle?: boolean;
  sash?: string; sword?: boolean; moustache?: string; skin?: string; head?: number; cap?: string; hair?: string; dress?: string;
  build?: Build;
};
type P2 = [number, number];

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const mul = (c: string, m: C3) => {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number, k: number) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255, m[0])}${ch((n >> 8) & 255, m[1])}${ch(n & 255, m[2])}`;
};
export const shade = (c: string, k: number) => mul(c, [k, k, k]);
export const mix = (a: string, b: string, t: number) => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};
/** deterministic per-character random in [0, 1) */
const rnd = (seed: number, k: number) => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const rotPts = (pts: P2[], a: number, cx: number, cy: number): P2[] =>
  pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
const rotAbout = (q: P2, a: number, c: P2): P2 => rotPts([q], a, c[0], c[1])[0];
const lerp2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** smooth curve from a through (near) k to b, as a polyline */
const curve = (a: P2, k: P2, b: P2, n = 10): P2[] => {
  const c: P2 = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2], out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
};

export const RIFLEMAN: Outfit = { jacket: "#357650", pants: "#3d4440", boots: INK, hat: "shako", belt: "#f1efe6", buttons: "#d9dde0", rifle: true };
export const OFFICER: Outfit = { ...RIFLEMAN, hat: "shako_tall", buttons: "#e8c45a", sash: "#c0353a", sword: true, moustache: "#4a3020", rifle: false, belt: null, build: "stout" };
export const KID: Outfit = { jacket: "#f08a2c", pants: "#3b5b9a", boots: "#f4f1ea", hat: "cap", cap: "#e2453c", build: "kid" };
export const PARENT: Outfit = { jacket: "#7b5ac9", pants: "#3b3f52", boots: "#5a3b2a", hat: "hair", hair: "#5a3b2a" };
export const SKINS = [SKIN, "#f5c9a0", "#ecd0b6", "#c99067"];

export const soldier = (v = 0, extra: Partial<Outfit> = {}): Outfit => {
  const o: Outfit = { ...RIFLEMAN, skin: SKINS[v % 4] };
  if (v % 4 === 1) o.moustache = "#4a3426";
  if (v % 4 === 3) o.moustache = "#2a201a";
  return { ...o, ...extra };
};

export const townsfolk = (v = 0): Outfit => {
  const coats = ["#3f6fb5", "#8c3b4a", "#5d7a3a", "#b5653f", "#2f5f6a", "#7b5ac9"];
  const o: Outfit = { jacket: coats[v % 6], pants: "#3b3f52", boots: "#4a3426", skin: SKINS[v % 4] };
  return v % 2 ? { ...o, hat: "bonnet", dress: ["#d9a441", "#c25a7a", "#5a8fc2"][v % 3] } : { ...o, hat: "tophat" };
};

export class Pen {
  g: CanvasRenderingContext2D;
  ol = 12;
  /** [angle, cx, cy] rotation about (cx, cy), optional post-translation [.., dx, dy] */
  rot: number[] | null = null;
  constructor(g: CanvasRenderingContext2D) { this.g = g; }
  P(x: number, y: number): P2 {
    if (!this.rot) return [x, y];
    const r = this.rot, a = r[0], cx = r[1], cy = r[2], dx = r.length > 3 ? r[3] : 0, dy = r.length > 4 ? r[4] : 0, c = Math.cos(a), s = Math.sin(a);
    return [cx + (x - cx) * c - (y - cy) * s + dx, cy + (x - cx) * s + (y - cy) * c + dy];
  }
  path(pts: P2[], close: boolean) {
    const g = this.g;
    g.beginPath();
    pts.forEach((p, i) => { const [x, y] = this.P(p[0], p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (close) g.closePath();
  }
  /** filled shape with an ink outline; fill=null draws the outline only */
  poly(pts: P2[], fill: string | null, ol?: number) {
    const g = this.g, w = ol ?? this.ol;
    this.path(pts, true);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (w) { g.lineWidth = w; g.strokeStyle = INK; g.lineJoin = "round"; g.stroke(); }
  }
  ell(cx: number, cy: number, rx: number, ry: number, fill: string | null, ol?: number, a0 = 0, a1 = 360, rot = 0) {
    this.poly(ellPts(cx, cy, rx, ry, a0, a1, rot), fill, ol);
  }
  /** thick round-capped limb with an ink rim (effects, rope) */
  line(pts: P2[], fill: string, w: number, ink = true) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    if (ink) { this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * this.ol * 0.9; g.stroke(); }
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  stroke(pts: P2[], w: number, fill = INK) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, fill = INK) {
    const pts: P2[] = [];
    for (let i = 0; i <= 24; i++) pts.push([cx + rx * Math.cos(rad(a0 + ((a1 - a0) * i) / 24)), cy + ry * Math.sin(rad(a0 + ((a1 - a0) * i) / 24))]);
    this.stroke(pts, w, fill);
  }
  dot(cx: number, cy: number, r: number, fill = INK) {
    const [x, y] = this.P(cx, cy);
    this.g.beginPath(); this.g.arc(x, y, r, 0, Math.PI * 2); this.g.fillStyle = fill; this.g.fill();
  }
  /** draw with a closed shape as clip */
  clip(pts: P2[], fn: () => void) { const g = this.g; g.save(); this.path(pts, true); g.clip(); fn(); g.restore(); }
  /** flat fill + soft crescent on the side away from the light (light = canvas angle the light comes FROM).
   *  Radial ramp centred `shift` R toward the light: flat out to ~0.6 R on the far side, full shadow by ~0.8 R. */
  shadedFill(pts: P2[], base: string, shadow: string, light: number, R: number, shift = 0.45, r0 = 1.05, r1 = 1.25) {
    const g = this.g, n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const [gx, gy] = this.P(cx + Math.cos(light) * shift * R, cy + Math.sin(light) * shift * R);
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r1 * R);
    gr.addColorStop(0, base); gr.addColorStop(r0 / r1, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  /** broad gradient across a shape along the light: lit edge = base, far edge = shadow (torsos, coats) */
  gradFill(pts: P2[], base: string, shadow: string, light: number, flat = 0.22) {
    const g = this.g, dx = Math.cos(light), dy = Math.sin(light), n = pts.length;
    let cx = 0, cy = 0, lo = Infinity, hi = -Infinity;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; const d = x * dx + y * dy; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const dc = cx * dx + cy * dy;
    const [ax, ay] = this.P(cx + dx * (hi - dc), cy + dy * (hi - dc)), [bx, by] = this.P(cx + dx * (lo - dc), cy + dy * (lo - dc));
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, base); gr.addColorStop(flat, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  /** thick-thin ink ring: w(θ) = w0 (1 + k cos(θ − thick)), θ from the contour centroid (canvas angles) */
  inkRing(pts: P2[], w0: number, thick: number, k = 0.45, col = INK) {
    const n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const out: P2[] = [], inn: P2[] = [];
    pts.forEach((q, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      let nx = b[1] - a[1], ny = a[0] - b[0]; // outward normal for clockwise-on-screen contours
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const h = 0.5 * w0 * (1 + k * Math.cos(Math.atan2(q[1] - cy, q[0] - cx) - thick));
      out.push([q[0] + nx * h, q[1] + ny * h]); inn.push([q[0] - nx * h, q[1] - ny * h]);
    });
    const g = this.g;
    const trace = (r: P2[]) => { r.forEach(([x0, y0], i) => { const [x, y] = this.P(x0, y0); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
    g.beginPath(); trace(out); trace(inn.reverse());
    g.fillStyle = col; g.fill("evenodd");
  }
  /** flat strap with a thin ink rim (cross belts, sash, rifle, handles) */
  band(pts: P2[], fill: string, w: number, rim: number, cap: CanvasLineCap = "butt") {
    const g = this.g; g.lineCap = cap; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * rim; g.stroke();
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
    g.lineCap = "round";
  }
}

const ellPts = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = 360, rot = 0, n = 48): P2[] => {
  const r = rad(rot), pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n), x = rx * Math.cos(a), y = ry * Math.sin(a);
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]);
  }
  return pts;
};

const rrect = (x0: number, y0: number, x1: number, y1: number, r: number, n = 8): P2[] => {
  const pts: P2[] = [];
  for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) pts.push([cx + r * Math.cos(rad(a + (90 * i) / n)), cy + r * Math.sin(rad(a + (90 * i) / n))]);
  return pts;
};

/** tapered stroke, thick end at a: brows, moustache halves */
const taper = (p: Pen, a: P2, b: P2, wa: number, wb: number, col = INK) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  p.poly([[a[0] + nx * wa / 2, a[1] + ny * wa / 2], [b[0] + nx * wb / 2, b[1] + ny * wb / 2],
    [b[0] - nx * wb / 2, b[1] - ny * wb / 2], [a[0] - nx * wa / 2, a[1] - ny * wa / 2]], col, 0);
  p.dot(a[0], a[1], wa / 2, col); p.dot(b[0], b[1], wb / 2, col);
};

// ---------------- contours ----------------
export type Blob = { a: number; b: number; nTop: number; nBot: number; egg: number; asym: number; rot: number; noise: number; seed: number };

/** superellipse "bean": separate crown / jaw exponents, egg taper (neg = narrower chin), one-side bulge, soft noise.
 *  Points run right -> down -> left -> up (clockwise on screen). */
export const blobPts = (cx: number, cy: number, B: Blob, n = 72): P2[] => {
  const ph = [rnd(B.seed, 11), rnd(B.seed, 12), rnd(B.seed, 13)].map((v) => v * Math.PI * 2);
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / (s < 0 ? B.nTop : B.nBot);
    let X = Math.sign(c) * Math.abs(c) ** e;
    const Y = Math.sign(s) * Math.abs(s) ** e;
    X *= (1 + B.egg * Y) * (1 + B.asym * Math.sign(X));
    const r = 1 + B.noise * (Math.cos(2 * t + ph[0]) + 0.7 * Math.cos(3 * t + ph[1]) + 0.5 * Math.cos(4 * t + ph[2]));
    const x = B.a * X * r, y = B.b * Y * r;
    pts.push([cx + x * Math.cos(B.rot) - y * Math.sin(B.rot), cy + x * Math.sin(B.rot) + y * Math.cos(B.rot)]);
  }
  return pts;
};

/** measured head: H/W 0.94, slightly pointed crown (1.75), fuller jaw (2.3), chin taper -0.12, 8 % bulge to the facing side */
export const headBlob = (seed: number, a = 118, facing = 0): Blob => ({
  a, b: a * (0.94 + 0.08 * (rnd(seed, 1) - 0.5)),
  nTop: 1.75 + 0.3 * (rnd(seed, 2) - 0.5), nBot: 2.3 + 0.3 * (rnd(seed, 3) - 0.5),
  egg: -0.12 + 0.06 * (rnd(seed, 4) - 0.5),
  asym: (0.06 + 0.04 * rnd(seed, 5)) * (facing || (rnd(seed, 6) < 0.5 ? -1 : 1)),
  rot: rad(8 * (rnd(seed, 7) - 0.5)), noise: 0.008, seed,
});

/** thickest outline direction: away from the light, pulled toward the ground (64 deg measured for upper-left light) */
export const thickAngle = (light: number) => Math.atan2(-Math.sin(light) + 0.8, -Math.cos(light));
const DEF_LIGHT = rad(-120);

// ---------------- faces ----------------
export type Expr = "neutral" | "stern" | "grin" | "laugh" | "whistle" | "nervous" | "shock" | "relief" | "relief_open" | "dazed"
  | "pained" | "smile" | "smile_closed" | "lick";
type EyeK = "dot" | "small" | "lid" | "slit" | "happy" | "dash" | "squeeze" | "shock" | "shockHalf" | "spiral";
type MouthK = "dash" | "frown" | "smirk" | "smile" | "smileWide" | "grin" | "laugh" | "o" | "O" | "wave" | "teeth" | "lick";
/** eyes [back, front], brows [inner, outer] offsets in u (+ = down), mouth kind */
const FACE: Record<Expr, { eye: [EyeK, EyeK]; brow: [number, number]; mouth: MouthK }> = {
  neutral: { eye: ["lid", "lid"], brow: [0, -1], mouth: "dash" },
  stern: { eye: ["lid", "lid"], brow: [3, -2], mouth: "frown" },
  grin: { eye: ["happy", "happy"], brow: [-3, -3], mouth: "grin" },
  laugh: { eye: ["squeeze", "squeeze"], brow: [-4, -4], mouth: "laugh" },
  whistle: { eye: ["dash", "dash"], brow: [-2, -4], mouth: "o" },
  nervous: { eye: ["small", "small"], brow: [-3, 2], mouth: "wave" },
  shock: { eye: ["shock", "shock"], brow: [-7, -6], mouth: "O" },
  relief: { eye: ["happy", "happy"], brow: [-2, 1], mouth: "smileWide" },
  relief_open: { eye: ["happy", "happy"], brow: [-2, 1], mouth: "grin" },
  dazed: { eye: ["spiral", "spiral"], brow: [-3, 2], mouth: "wave" },
  pained: { eye: ["squeeze", "lid"], brow: [-3, 2], mouth: "teeth" },
  smile: { eye: ["dot", "dot"], brow: [0, -1], mouth: "smirk" },
  smile_closed: { eye: ["happy", "happy"], brow: [0, -1], mouth: "smile" },
  lick: { eye: ["dot", "dot"], brow: [0, -1], mouth: "lick" },
};
const halfLid = (k: EyeK): EyeK => (k === "dot" || k === "small" ? "lid" : k === "lid" ? "slit" : k === "shock" ? "shockHalf" : k);
const eyeKind = (k: EyeK, lid: number): EyeK =>
  lid >= 1 && k !== "happy" && k !== "squeeze" && k !== "spiral" ? "dash" : lid > 0 ? halfLid(k) : k;
const lidOf = (b: boolean | number | undefined) => (b === true ? 1 : Number(b) || 0);

const eye = (p: Pen, kind: EyeK, x: number, ey: number, u: number, side: number, look: number, skin: string) => {
  const lx = x + look * 3 * u, lw = 3.8 * u;
  switch (kind) {
    case "dot": p.ell(lx, ey, 3.8 * u, 5.5 * u, INK, 0); break;
    case "small": p.ell(lx, ey, 3 * u, 4.4 * u, INK, 0); break;
    case "lid": p.ell(lx, ey - u, 7 * u, 6 * u, INK, 0, 0, 180); p.stroke([[x - 9 * u, ey - u], [x + 9 * u, ey - u]], lw); break;
    case "slit": p.ell(lx, ey, 7 * u, 2.6 * u, INK, 0, 0, 180); p.stroke([[x - 9 * u, ey], [x + 9 * u, ey]], lw); break;
    case "happy": p.arc(x, ey + 3 * u, 8 * u, 6 * u, 200, 340, lw); break;
    case "dash": p.stroke([[x - 8.5 * u, ey], [x + 8.5 * u, ey]], lw); break;
    case "squeeze": p.stroke([[x + 6 * u * side, ey - 5 * u], [x - 6 * u * side, ey], [x + 6 * u * side, ey + 5 * u]], lw); break;
    case "shock": case "shockHalf":
      p.ell(x, ey, 11 * u, 11 * u, WHITE, 2.6 * u); p.dot(lx - side * 1.5 * u, ey + 1.5 * u, 3 * u);
      if (kind === "shockHalf") { p.ell(x, ey, 11 * u, 11 * u, skin, 0, 180, 360); p.stroke([[x - 11 * u, ey], [x + 11 * u, ey]], 2.6 * u); }
      break;
    default: {
      const s: P2[] = [];
      for (let t = 1; t < 15; t++) s.push([x + Math.cos(t * 0.9) * t * 0.55 * u, ey + Math.sin(t * 0.9) * t * 0.55 * u]);
      p.stroke(s, 2.4 * u);
    }
  }
};

/** open "D" mouth with a white teeth band (+ tongue) */
const dmouth = (p: Pen, mx: number, y: number, rx: number, ry: number, u: number, tongue = false) => {
  p.ell(mx, y, rx, ry, MOUTH, 0, 0, 180);
  p.clip([[mx - rx, y], [mx + rx, y], [mx + rx, y + 3 * u], [mx - rx, y + 3 * u]], () => p.ell(mx, y, rx, ry, WHITE, 0, 0, 180));
  if (tongue) p.ell(mx + 2 * u, y + 0.62 * ry, 0.4 * rx, 0.28 * ry, TONGUE, 0);
  p.ell(mx, y, rx, ry, null, 3 * u, 0, 180);
};

const mouth = (p: Pen, kind: MouthK, mx: number, my: number, u: number, k = 1) => {
  const mw = 4 * u;
  switch (kind) {
    case "dash": p.stroke([[mx - 5.5 * u * k, my], [mx + 5.5 * u * k, my - 0.8 * u]], mw); break;
    case "frown": p.arc(mx, my + 3 * u, 6.5 * u * k, 3.5 * u, 200, 340, mw); break;
    case "smirk": p.arc(mx + u, my - 3 * u, 7 * u * k, 4 * u, 10, 150, mw); break;
    case "smile": p.arc(mx, my - 3 * u, 8 * u * k, 4.5 * u, 20, 160, mw); break;
    case "smileWide": p.arc(mx, my - 4 * u, 11 * u * k, 6 * u, 15, 165, mw); break;
    case "grin": dmouth(p, mx, my - u, 12 * u * k, 8 * u, u); break;
    case "laugh": dmouth(p, mx, my, 16 * u * k, 11 * u, u, true); break;
    case "o": p.ell(mx + 4 * u, my, 3.5 * u, 4 * u, MOUTH, 2.8 * u); break;
    case "O": p.ell(mx, my + 2 * u, 9 * u * k, 11 * u, MOUTH, 3.2 * u); break;
    case "wave": { const s: P2[] = []; for (let i = 0; i <= 12; i++) s.push([mx - 9 * u * k + i * 1.5 * u * k, my + 1.5 * u * Math.sin(i * 1.3)]); p.stroke(s, 3 * u); break; }
    case "teeth":
      p.poly([[mx - 12 * u * k, my - 4 * u], [mx + 12 * u * k, my - 4 * u], [mx + 11 * u * k, my + 4 * u], [mx - 11 * u * k, my + 4 * u]], WHITE, 3 * u);
      for (const j of [-1, 0, 1]) p.stroke([[mx + j * 6 * u * k, my - 4 * u], [mx + j * 6 * u * k, my + 4 * u]], 1.5 * u);
      break;
    case "lick": p.arc(mx, my - 3 * u, 8 * u * k, 4.5 * u, 20, 160, mw); p.ell(mx + 6 * u * k, my + 3 * u, 3.6 * u, 4.6 * u, TONGUE, 2.4 * u); break;
  }
};

/** face v2 (front / 3-4). u = 1 % of the head path width W. Eyes 26u apart on the centre line, brows 20u up, mouth 20u
 *  down, everything slid toward the facing side. No blush, no catchlights. */
const faceFront = (p: Pen, cx: number, cy: number, W: number, expr: Expr, facing: number, look: number, lid: number, brim: boolean,
  skin: string, moustache?: string, stout = false) => {
  const u = W / 100, F = FACE[expr], fx = cx + 7 * u * facing;
  const ex = (F.eye[0] === "shock" ? 12 : 13) * u, ey = cy;
  for (const side of [-1, 1]) {
    const x = fx + side * ex;
    const kind = eyeKind(F.eye[(facing ? side === facing : side > 0) ? 1 : 0], lid);
    eye(p, kind, x, ey, u, side, look, skin);
    const [dI, dO] = F.brow, by = ey - (brim ? 17 : 20) * u;
    if (kind === "shock" || kind === "shockHalf") p.arc(x, by - 6 * u, 9 * u, 3 * u, 200, 340, 4 * u);
    else taper(p, [x - side * 8.5 * u, by + dI * u], [x + side * 8.5 * u, by + dO * u], 5 * u, 2.5 * u);
  }
  const mx = cx + 8 * u * facing, my = cy + 20 * u;
  mouth(p, F.mouth, mx, my, u);
  if (moustache) for (const s of [-1, 1])
    taper(p, [mx + s * 1.5 * u, cy + 12.5 * u], [mx + s * (stout ? 19 : 15) * u, cy + (stout ? 10.5 : 15) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, moustache);
  if (expr === "nervous") p.ell(cx + 40 * u * (facing || 1), cy - 22 * u, 3 * u, 5 * u, "#9fd4ff", 2 * u);
};

/** profile face (facing screen-right): one eye, brow, nose tick, mouth near the front edge; no skin bump nose, no ear */
const faceSide = (p: Pen, hx: number, hy: number, W: number, expr: Expr, lid: number, brim: boolean, skin: string, moustache?: string, stout = false) => {
  const u = W / 100, F = FACE[expr], ex = hx + 27 * u, ey = hy;
  const kind = eyeKind(F.eye[1], lid);
  eye(p, kind, ex, ey, u, 1, 0.6, skin);
  const by = ey - (brim ? 17 : 20) * u, [dI, dO] = F.brow;
  if (kind === "shock" || kind === "shockHalf") p.arc(ex, by - 6 * u, 9 * u, 3 * u, 200, 340, 4 * u);
  else taper(p, [ex + 8 * u, by + dI * u], [ex - 7 * u, by - u + dO * u], 5 * u, 2.5 * u);
  p.stroke([[hx + 44 * u, hy + 4 * u], [hx + 47.5 * u, hy + 9 * u], [hx + 43 * u, hy + 10 * u]], 3 * u);
  mouth(p, F.mouth, hx + 33 * u, hy + 21 * u, u, 0.62);
  if (moustache) taper(p, [hx + 41 * u, hy + 13.5 * u], [hx + 25 * u, hy + (stout ? 11.5 : 16) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, moustache);
  if (expr === "nervous") p.ell(hx - 30 * u, hy - 24 * u, 3 * u, 5 * u, "#9fd4ff", 2 * u);
};

// ---------------- hats ----------------
const BONNET = "#e9cf8f", BONNET_BRIM = "#d6b46a";
/** parts of a hat that sit behind the head (bonnet) */
const hatBehind = (p: Pen, o: Outfit, H: Blob, cx: number, hc: number, light: number, thick: number, ow: number, side: boolean) => {
  if (o.hat !== "bonnet") return;
  const bb = blobPts(cx - (side ? 12 : 0) * (H.a / 50), hc - 0.07 * 2 * H.b, { ...H, a: H.a * 1.17, b: H.b * 1.13, asym: 0, egg: 0.04, seed: H.seed + 3 });
  p.shadedFill(bb, BONNET, mul(BONNET, SH_CLOTH), light, H.a * 1.17);
  p.inkRing(bb, ow * 0.85, thick);
};

const hatOn = (p: Pen, o: Outfit, hp: P2[], H: Blob, cx: number, hc: number, light: number, seed: number, facing: number, side: boolean) => {
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, crown = hc - H.b, ow = 0.85 * 5 * u;
  const a = H.rot + rad(4 * (rnd(seed, 20) - 0.5)); // tilt with the head, +-2 deg extra
  const R = (pts: P2[]) => rotPts(pts, a, cx, hc);
  const sag = (yb: number, wb: number): P2[] => {
    const base: P2[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; base.push([cx + wb * (2 * t - 1), yb + 3 * u * (1 - (2 * t - 1) ** 2)]); }
    return base;
  };
  if (o.hat === "shako" || o.hat === "shako_tall") {
    const tall = o.hat === "shako_tall", yb = crown + 0.25 * HH, ht = (tall ? 0.66 : 0.56) * HH, wb = 46 * u, wt = 52 * u;
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, "#3a3d47", "#24262d", light, wt, 0.4);
    if (tall) p.clip(body, () => p.band(R([[cx - wt - 5 * u, yb - ht + 0.07 * HH], [cx + wt + 5 * u, yb - ht + 0.07 * HH]]), "#e8c45a", 0.06 * HH, 1.5 * u));
    p.poly(body, null, ow);
    const deg = (a * 180) / Math.PI;
    if (side) {
      p.poly(R([[cx + 36 * u, yb - 1 * u], [cx + 60 * u, yb + 8 * u], [cx + 34 * u, yb + 6 * u]]), "#16171b", 2.5 * u);
      const [tx, ty] = R([[cx + 24 * u, yb - ht - 6 * u]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, "#2b7a4b", 2.5 * u);
    } else {
      const [px, py] = R([[cx + 3 * u * facing, yb + 3 * u]])[0];
      p.ell(px, py, 34 * u, 0.045 * HH, "#16171b", 2.5 * u, 0, 180, deg); // peak
      const [bx, by] = R([[cx, yb - 0.45 * ht]])[0];
      p.ell(bx, by, 7 * u, 6 * u, tall ? "#e8c45a" : "#c9ccd2", 2 * u, 0, 360, deg); // badge plate
      p.arc(bx, by, 3.5 * u, 2.8 * u, 200, 500, 1.6 * u);
      const [tx, ty] = R([[cx, yb - ht - 6 * u]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, "#2b7a4b", 2.5 * u); // green tuft
    }
  } else if (o.hat === "cap" || o.hat === "hair") {
    const cut = crown + (o.hat === "cap" ? 0.3 : 0.42) * HH;
    const keep = (x: number, y: number) => y < cut || (side && o.hat === "hair" && x < cx - 6 * u && y < hc + 0.42 * H.b);
    // start the arc at the first kept point after a dropped one, so the kept run is contiguous and the cut closes it
    const n = hp.length, startIdx = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
    const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)].filter(([x, y]) => keep(x, y))
      .map(([x, y]) => [cx + (x - cx) * 1.03, hc + (y - hc) * 1.03] as P2);
    if (arc.length < 3) return;
    if (o.hat === "hair") { // scalloped lower edge
      const [x0, y0] = arc[arc.length - 1], [x1, y1] = arc[0];
      for (let i = 1; i < 6; i++) arc.push([x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6 + (i % 2 ? 4 * u : 0)]);
    }
    const col = o.hat === "cap" ? o.cap! : o.hair!;
    p.shadedFill(arc, col, mul(col, SH_FELT), light, H.a, 0.35);
    p.poly(arc, null, ow);
    if (o.hat === "hair") {
      const s = side ? -1 : facing || 1;
      p.stroke([[cx + s * 10 * u, cut - 30 * u], [cx + s * 2 * u, cut - 12 * u]], 1.2 * u);
    }
    if (o.hat === "cap") {
      const deg = (a * 180) / Math.PI;
      if (side) p.poly(R([[cx + 40 * u, cut - 2 * u], [cx + 74 * u, cut + 4 * u], [cx + 40 * u, cut + 6 * u]]), shade(col, 0.8), ow);
      else {
        const s = facing || (rnd(seed, 21) < 0.5 ? -1 : 1), [px, py] = R([[cx + s * 4 * u, cut + 1.5 * u]])[0];
        p.ell(px, py, 32 * u, 0.06 * HH, shade(col, 0.8), ow, 0, 180, deg);
      }
    }
  } else if (o.hat === "tophat") {
    const yb = crown + 0.22 * HH, ht = 0.8 * HH, wb = 0.31 * W, wt = 0.33 * W, col = "#2e2a36";
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, wt, 0.4);
    p.clip(body, () => p.band(R([[cx - wt - 4 * u, yb - 0.13 * HH], [cx + wt + 4 * u, yb - 0.13 * HH]]), shade(o.jacket, 0.9), 0.14 * HH, 0.8 * u));
    p.poly(body, null, ow);
    const [bx, by] = R([[cx, yb + 1 * u]])[0];
    p.ell(bx, by, 0.45 * W, 0.05 * HH, "#1d1b22", ow, 0, 360, (a * 180) / Math.PI);
  } else if (o.hat === "bowler" || o.hat === "helmet" || o.hat === "sailor") {
    const deg = (a * 180) / Math.PI;
    if (o.hat === "sailor") { // white "dixie cup": short drum with a rolled brim
      const yb = crown + 0.2 * HH, ht = 0.26 * HH, wb = 0.36 * W, wt = 0.3 * W, col = "#f4f3ee";
      const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
      p.shadedFill(body, col, mul(col, SH_FELT), light, wt, 0.4);
      p.poly(body, null, ow);
      const [bx, by] = R([[cx, yb + 1 * u]])[0];
      p.ell(bx, by, 0.42 * W, 0.06 * HH, "#ffffff", ow, 0, 360, deg);
    } else {
      const helmet = o.hat === "helmet", col = helmet ? "#26232c" : "#3a2f2a";
      const yb = crown + (helmet ? 0.24 : 0.2) * HH, ht = (helmet ? 0.44 : 0.4) * HH, wb = (helmet ? 0.4 : 0.36) * W;
      const dome: P2[] = [];
      for (let i = 0; i <= 16; i++) { const t = Math.PI * (i / 16); dome.push([cx - wb * Math.cos(t), yb - ht * Math.sin(t) ** 0.8]); }
      const body = R([...sag(yb, wb).reverse().slice(1, -1), ...dome]);
      p.shadedFill(body, col, mul(col, SH_FELT), light, wb, 0.45);
      if (!helmet) p.clip(body, () => p.band(R([[cx - wb - 4 * u, yb - 0.08 * HH], [cx + wb + 4 * u, yb - 0.08 * HH]]), "#1d1a20", 0.09 * HH, 0.8 * u));
      p.poly(body, null, ow);
      if (helmet) { // long back brim (fire helmet) and a front shield
        const s = side ? -1 : 1;
        p.ell(...R([[cx - s * (side ? 10 : 0) * u, yb + 2 * u]])[0], 0.6 * W, 0.07 * HH, col, ow, 0, 360, deg);
        const [fx, fy] = R([[cx + (side ? 26 : 0) * u, yb - 0.3 * ht]])[0];
        p.poly([[fx - 12 * u, fy - 14 * u], [fx + 12 * u, fy - 14 * u], [fx + 9 * u, fy + 8 * u], [fx, fy + 13 * u], [fx - 9 * u, fy + 8 * u]], "#e2c15a", 2 * u);
      } else p.ell(...R([[cx, yb + 1 * u]])[0], 0.5 * W, 0.055 * HH, "#2a2220", ow, 0, 360, deg);
    }
  } else if (o.hat === "bonnet") {
    const [bx, by] = R([[cx + (side ? 6 * u : 0), crown + 0.16 * HH]])[0];
    p.arc(bx, by, 0.5 * W, 0.2 * HH, 200, 340, 7 * u, BONNET_BRIM);
    p.arc(bx, by, 0.5 * W + 3.5 * u, 0.2 * HH + 3.5 * u, 200, 340, 1.2 * u);
    const cy = hc + H.b * 0.98;
    p.stroke([[cx - 14 * u, cy - 4 * u], [cx, cy + 2 * u], [cx + 14 * u, cy - 4 * u]], 2 * u, BONNET_BRIM);
  }
};

// ---------------- bodies ----------------
export type Arms = [P2[], P2[]];
/** held prop; for the hammer the number is the strike 0 (raised) .. 1 (struck) */
export type Prop = null | "icecream" | "shako" | ["hammer" | "brush" | "stamp" | "mallet" | "camera" | "slip", number];

const BUILD: Record<Build, { a: number; torso: number; legs: number; tw: number }> = {
  adult: { a: 118, torso: 1.1, legs: 1.4, tw: 0.8 },
  stout: { a: 118, torso: 1.15, legs: 1.32, tw: 0.92 },
  kid: { a: 112, torso: 0.85, legs: 1.0, tw: 0.72 },
};

export type FrontOpts = {
  phase?: number; expr?: Expr; mode?: "march" | "stroll" | "stand" | "sit" | "fall"; look?: number; blink?: boolean | number; lift?: number;
  prop?: Prop; tilt?: number; headTilt?: number; wave?: number; point?: number; up?: number;
  /** canvas angle the key light comes FROM (painted crescent + thick outline side) */
  light?: number; facing?: -1 | 0 | 1; seed?: number;
};

const footStroke = (p: Pen, a: P2, b: P2, w: number, col: string) => {
  if (col !== INK) p.stroke([a, b], w + 3, INK);
  p.stroke([a, b], w, col);
};

export const bodyFront = (p: Pen, o: Outfit, opts: FrontOpts) => {
  const { phase = 0, expr = "neutral", mode = "march", look = 0, blink = false, lift = 60, prop = null, tilt = 0, headTilt = 0, wave, point, up,
    light = DEF_LIGHT, facing = 0, seed = 1 } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H = headBlob(seed, Bd.a, facing), W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  const tall = (1 + Bd.torso + Bd.legs) * HH, sole = 975;
  // body bob 5 % (march) / 3 % (stroll) of the height, lowest at contact (phase 0 and 0.5)
  const bob = mode === "march" ? 0.025 * tall * Math.cos(2 * two * phase) : mode === "stroll" ? 0.015 * tall * Math.cos(2 * two * phase) : 0;
  const torsoBot = mode === "sit" ? sole - 0.2 * HH : sole - Bd.legs * HH + bob;
  const chin = torsoBot - Bd.torso * HH, hc = chin - H.b, crown = hc - H.b, hipY = torsoBot - 0.12 * HH;
  const thick = thickAngle(light), ow = 5 * u;
  const legCol = mix(o.pants, INK, 0.55), armCol = mix(o.jacket, INK, 0.5), footCol = o.boots;
  const legW = 5.8 * u, footW = 7.5 * u;
  // ---- legs + feet (not rotated) ----
  p.rot = null;
  if (mode === "sit") {
    for (const side of [-1, 1]) {
      const h: P2 = [300 + side * 15 * u, hipY], k: P2 = [300 + side * 36 * u, hipY + 0.2 * HH], f: P2 = [300 + side * 44 * u, sole - 8 * u];
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, [f[0] - side * 2 * u, f[1]], [f[0] + side * 12 * u, f[1] - 5 * u], footW, footCol);
    }
  } else if (mode === "fall") {
    const legs: [P2, P2, P2][] = [
      [[300 - 15 * u, hipY], [300 - 46 * u, hipY + 0.5 * HH], [300 - 70 * u, hipY + 0.72 * HH]],
      [[300 + 15 * u, hipY], [300 + 50 * u, hipY + 0.45 * HH], [300 + 76 * u, hipY + 0.22 * HH]],
    ];
    legs.forEach(([h, k, f], i) => {
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, f, [f[0] + (i ? 14 : -14) * u, f[1] + (i ? -6 : 4) * u], footW, footCol);
    });
  } else if (o.dress) {
    for (const side of [-1, 1]) {
      const fx = 300 + side * 12 * u, fy = sole - 4 * u;
      p.stroke([[fx, sole - 0.4 * HH], [fx + side * u, fy]], legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 12 * u, fy + u], footW, footCol);
    }
  } else {
    const L = mode === "march" ? lift * 1.25 : mode === "stroll" ? lift * 0.55 : 0;
    for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
      const up = Math.max(0, Math.sin(two * (phase + ph))) * L;
      const hx = 300 + side * 15 * u, fx = 300 + side * 22 * u, fy = sole - 4 * u - up;
      const k: P2 = [(hx + fx) / 2 + side * (1.5 * u + up * 0.16), (hipY + fy) / 2 - up * 0.08];
      p.stroke(curve([hx, hipY], k, [fx, fy]), legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 13 * u, fy + 0.5 * u], footW, footCol);
    }
  }
  // ---- upper body: rotates about the hips (tilt + a small weight-shift sway on every step) ----
  const sway = mode === "march" ? 1.6 * Math.sin(two * phase) : mode === "stroll" ? 1.0 * Math.sin(two * phase) : 0;
  const A = tilt + sway;
  p.rot = A ? [rad(A), 300, hipY] : null;
  const dress = !!o.dress && mode !== "sit" && mode !== "fall";
  const T: Blob = { a: ((Bd.tw / 2) * W) / 1.06, b: 0.5 * (torsoBot - (chin - 0.25 * HH)), nTop: 2.2, nBot: 2.6, egg: o.build === "stout" ? 0.17 : 0.12,
    asym: 0.04 * facing, rot: 0, noise: 0.006, seed: seed + 7 };
  const tcx = 300 + 3 * u * facing, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const sh = (side: number): P2 => [tcx + side * 0.85 * T.a, chin + 0.12 * HH];
  const hang = (side: number, fwd: number): [P2, P2, P2] => {
    const S = sh(side), ex = tcx + side * (1.12 * T.a + 4 * u);
    const hx = ex + side * 3 * u - side * 6 * u * Math.max(0, fwd) + side * 4 * u * Math.max(0, -fwd);
    return [S, [ex, S[1] + 0.48 * HH], [hx, chin + 1.04 * HH - Math.abs(fwd) * 9 * u]];
  };
  const sw = mode === "march" || mode === "stroll" ? Math.sin(two * phase) : 0;
  // rifle at the order: butt by the right hip, held by the hanging right hand, muzzle past the crown
  const R0: P2 = [300 + 47 * u, torsoBot + 0.12 * HH], R1: P2 = [300 + 64 * u, crown - 0.32 * HH];
  const rifle = !!o.rifle && (mode === "march" || mode === "stand" || mode === "stroll");
  type Arm = { pts: [P2, P2, P2]; front: boolean };
  const arms: Arm[] = [];
  if (mode === "sit") for (const side of [-1, 1]) arms.push({ pts: [sh(side), [tcx + side * (1.1 * T.a + 6 * u), sh(side)[1] + 0.4 * HH], [tcx + side * (1.2 * T.a + 10 * u), torsoBot + 0.04 * HH]], front: false });
  else if (mode === "fall") for (const side of [-1, 1]) arms.push({ pts: [sh(side), [tcx + side * (1.15 * T.a + 12 * u), sh(side)[1] - 0.25 * HH], [tcx + side * (1.3 * T.a + 24 * u), sh(side)[1] - 0.68 * HH]], front: false });
  else {
    if (up !== undefined) {
      const S = sh(-1), w = clamp(up, -1, 1);
      arms.push({ pts: [S, [tcx - 1.1 * T.a - 10 * u - 3 * u * w, S[1] - 0.22 * HH], [tcx - 1.18 * T.a - 16 * u - 12 * u * w, S[1] - 0.6 * HH]], front: false });
    } else arms.push({ pts: prop === "shako" ? hang(-1, 0) : hang(-1, -sw), front: false });
    if (rifle) {
      const G = lerp2(R0, R1, 0.1);
      arms.push({ pts: [sh(1), [tcx + 1.12 * T.a + 5 * u, sh(1)[1] + 0.45 * HH], G], front: false });
    } else if (point !== undefined) { // right arm straight out to the side, pointing (point = reach 0..1)
      const S = sh(1), r = 0.6 + 0.4 * clamp(point, 0, 1);
      arms.push({ pts: [S, [tcx + 1.1 * T.a + 22 * u * r, S[1] - 0.02 * HH], [tcx + 1.2 * T.a + 50 * u * r, S[1] - 0.06 * HH]], front: true });
    } else if (wave !== undefined) {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.1 * T.a + 10 * u + 3 * u * wave, S[1] - 0.22 * HH], [tcx + 1.18 * T.a + 16 * u + 12 * u * wave, S[1] - 0.6 * HH]], front: false });
    } else if (prop === "icecream") {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.05 * T.a + 4 * u, S[1] + 0.45 * HH], [tcx + 0.5 * T.a, S[1] + 0.4 * HH]], front: true });
    } else if (Array.isArray(prop)) {
      const S = sh(1), k = clamp(prop[1], 0, 1);
      const E = lerp2([tcx + 1.1 * T.a + 10 * u, S[1] - 0.15 * HH], [tcx + 1.2 * T.a + 10 * u, S[1] + 0.3 * HH], k);
      const Hd = lerp2([tcx + 1.15 * T.a + 14 * u, S[1] - 0.55 * HH], [tcx + 1.45 * T.a + 22 * u, S[1] + 0.35 * HH], k);
      arms.push({ pts: [S, E, Hd], front: true });
    } else arms.push({ pts: hang(1, sw), front: false });
  }
  const drawArm = (a: Arm) => { p.stroke(curve(a.pts[0], a.pts[1], a.pts[2]), 5.2 * u, armCol); p.dot(a.pts[2][0], a.pts[2][1], 5.5 * u); };
  // behind the body: rifle, sword, arms
  if (rifle) {
    p.band([R0, R1], "#7a4b2a", 5 * u, 1.5 * u, "round");
    p.band([lerp2(R0, R1, 0.6), R1], "#8d949c", 2.4 * u, 1.2 * u, "round");
  }
  if (o.sword && mode !== "sit") {
    const s0: P2 = [tcx - 0.75 * T.a, torsoBot - 0.2 * HH];
    p.band([s0, [s0[0] - Math.sin(rad(25)) * 0.8 * HH, s0[1] + Math.cos(rad(25)) * 0.8 * HH]], "#c9ccd2", 3 * u, 1.2 * u, "round");
  }
  for (const a of arms) if (!a.front) drawArm(a);
  // torso / dress: shaded fill -> clothing clipped to it -> thick-thin ink ring
  if (dress) {
    const D: Blob = { a: 0.5 * W * 0.98, b: 0.5 * ((sole - 0.35 * HH) - (chin - 0.2 * HH)), nTop: 2.0, nBot: 3.0, egg: 0.35, asym: 0.03 * facing, rot: 0, noise: 0.006, seed: seed + 9 };
    const dp = blobPts(300, sole - 0.35 * HH - D.b, D);
    p.gradFill(dp, o.dress!, mul(o.dress!, SH_CLOTH), light);
    p.inkRing(dp, ow, thick);
    const Sw: Blob = { a: 0.37 * W, b: 0.3 * HH, nTop: 2.2, nBot: 2.4, egg: 0.1, asym: 0, rot: 0, noise: 0.006, seed: seed + 8 };
    const sp = blobPts(300, chin + 0.12 * HH, Sw);
    p.gradFill(sp, o.jacket, mul(o.jacket, SH_CLOTH), light);
    p.inkRing(sp, ow * 0.9, thick);
  } else {
    p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
    p.clip(tp, () => {
      if (o.belt) {
        for (const s of [-1, 1]) p.band([[tcx - s * 0.75 * T.a, chin - 0.05 * HH], [tcx + s * 0.8 * T.a, torsoBot - 0.1 * HH]], o.belt!, 5.5 * u, 1.8 * u);
        const xc = tcx + 0.025 * T.a, yc = chin - 0.05 * HH + (torsoBot - 0.1 * HH - (chin - 0.05 * HH)) * (0.75 / 1.55);
        p.poly([[xc - 3.5 * u, yc - 3.5 * u], [xc + 3.5 * u, yc - 3.5 * u], [xc + 3.5 * u, yc + 3.5 * u], [xc - 3.5 * u, yc + 3.5 * u]], "#d9dde0", 1.5 * u);
      }
      if (o.sash) p.band([[tcx - 1.3 * T.a, torsoBot - 0.32 * HH], [tcx + 1.3 * T.a, torsoBot - 0.32 * HH]], o.sash, 0.13 * HH, 1.8 * u);
      for (let i = 0; i < 4; i++) {
        const y = chin + 0.12 * HH + i * 0.2 * HH;
        if (o.sash && Math.abs(y - (torsoBot - 0.32 * HH)) < 0.08 * HH) continue;
        p.dot(tcx + 2 * u * facing, y, 2.2 * u + 0.8 * u, INK); p.dot(tcx + 2 * u * facing, y, 2.2 * u, o.buttons ?? shade(o.jacket, 0.7));
      }
    });
    if (o.sash) { const s = facing || 1; p.poly([[tcx + s * 0.55 * T.a, torsoBot - 0.3 * HH], [tcx + s * 0.75 * T.a, torsoBot + 0.05 * HH], [tcx + s * 0.45 * T.a, torsoBot + 0.02 * HH]], o.sash, 1.6 * u); }
    p.inkRing(tp, ow, thick);
  }
  // in front of the body: hands holding props
  for (const a of arms) if (a.front) {
    drawArm(a);
    const [hx, hy] = a.pts[2];
    if (prop === "icecream") {
      p.poly([[hx - 8 * u, hy - 12 * u], [hx + 8 * u, hy - 12 * u], [hx, hy + 7 * u]], "#e0a35a", 1.8 * u);
      p.ell(hx, hy - 19 * u, 11 * u, 10 * u, "#f7c6d9", 2.2 * u);
      p.dot(hx, hy, 5.5 * u);
    } else if (Array.isArray(prop)) {
      const ang = rad(-70 + 105 * clamp(prop[1], 0, 1)), kind = prop[0];
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      if (kind === "camera") { // 1950 press camera held up to the face: body, lens, flash dish on top (no rotation)
        p.poly([[hx - 26 * u, hy - 34 * u], [hx + 26 * u, hy - 34 * u], [hx + 26 * u, hy - 4 * u], [hx - 26 * u, hy - 4 * u]], "#2b2a30", 2.2 * u);
        p.ell(hx, hy - 19 * u, 12 * u, 12 * u, "#5f6a7a", 2 * u); p.ell(hx, hy - 19 * u, 5 * u, 5 * u, "#1a1a20", 0);
        p.band([[hx + 20 * u, hy - 34 * u], [hx + 22 * u, hy - 52 * u]], "#9aa0a8", 3 * u, 1.2 * u, "round");
        p.ell(hx + 22 * u, hy - 60 * u, 16 * u, 10 * u, "#e9edf2", 2 * u); p.dot(hx + 22 * u, hy - 60 * u, 4 * u, "#fff6c0");
        p.dot(hx, hy, 5.5 * u);
        continue;
      }
      if (kind === "slip") { // a fine slip held out in front (no rotation)
        p.poly([[hx - 22 * u, hy - 40 * u], [hx + 22 * u, hy - 40 * u], [hx + 22 * u, hy + 4 * u], [hx - 22 * u, hy + 4 * u]], "#f4ecd8", 2 * u);
        for (let i = 0; i < 3; i++) p.stroke([[hx - 14 * u, hy - 30 * u + i * 10 * u], [hx + 14 * u, hy - 30 * u + i * 10 * u]], 2 * u, "#8a7a6a");
        p.ell(hx + 10 * u, hy - 4 * u, 7 * u, 7 * u, "#d8343a", 0);
        p.dot(hx, hy, 5.5 * u);
        continue;
      }
      if (kind === "stamp") { // rubber stamp: knob, short handle, wide block with a red face
        p.band(Rh([[hx, hy + 8 * u], [hx, hy - 26 * u]]), "#8a5a34", 6 * u, 1.5 * u, "round");
        p.poly(Rh([[hx - 20 * u, hy - 40 * u], [hx + 20 * u, hy - 40 * u], [hx + 20 * u, hy - 26 * u], [hx - 20 * u, hy - 26 * u]]), "#6b4a2e", 2.2 * u);
        p.poly(Rh([[hx - 20 * u, hy - 46 * u], [hx + 20 * u, hy - 46 * u], [hx + 20 * u, hy - 40 * u], [hx - 20 * u, hy - 40 * u]]), "#c8323a", 2 * u);
      } else if (kind === "brush") { // long-handled paint brush, bristles dipped brown
        p.band(Rh([[hx, hy + 14 * u], [hx, hy - 50 * u]]), "#c9a06a", 4.5 * u, 1.5 * u, "round");
        p.poly(Rh([[hx - 14 * u, hy - 54 * u], [hx + 14 * u, hy - 54 * u], [hx + 12 * u, hy - 76 * u], [hx - 12 * u, hy - 76 * u]]), "#5a2c14", 2.2 * u);
        p.poly(Rh([[hx - 15 * u, hy - 48 * u], [hx + 15 * u, hy - 48 * u], [hx + 15 * u, hy - 55 * u], [hx - 15 * u, hy - 55 * u]]), "#9aa0a8", 1.8 * u);
      } else {
        const big = kind === "mallet";
        p.band(Rh([[hx, hy + 12 * u], [hx, hy - 44 * u]]), "#8a5a34", 5 * u, 1.5 * u, "round");
        p.poly(Rh([[hx - (big ? 18 : 12) * u, hy - (big ? 64 : 58) * u], [hx + (big ? 26 : 20) * u, hy - (big ? 64 : 58) * u], [hx + (big ? 26 : 20) * u, hy - 42 * u], [hx - (big ? 18 : 12) * u, hy - 42 * u]]), big ? "#8a6a48" : "#7d848c", 2.2 * u);
      }
      p.dot(hx, hy, 5.5 * u);
    } else if (point !== undefined) {
      p.stroke([[hx, hy], [hx + 13 * u, hy - 1 * u]], 3 * u); // index finger
      p.dot(hx, hy, 5.5 * u);
    }
  }
  if (prop === "shako") { // carried by the left hand
    const [hx, hy] = arms[0].pts[2];
    p.poly([[hx - 14 * u, hy + 3 * u], [hx + 14 * u, hy + 3 * u], [hx + 16 * u, hy + 30 * u], [hx - 16 * u, hy + 30 * u]], "#3a3d47", 2.2 * u);
    p.ell(hx, hy + 31 * u, 3.5 * u, 3.5 * u, "#2b7a4b", 1.5 * u);
    p.dot(hx, hy, 5.5 * u);
  }
  // ---- head: rotates with the body, plus its own tilt about the chin ----
  const Ah = A + headTilt, [cpx, cpy] = rotAbout([300, chin], rad(A), [300, hipY]);
  p.rot = Ah ? [rad(Ah), 300, chin, cpx - 300, cpy - chin] : null;
  hatBehind(p, o, H, 300, hc, light, thick, ow, false);
  const hp = blobPts(300, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, 300, hc, light, seed, facing, false);
  const brim = !!o.hat && o.hat !== "hair" && o.hat !== "bonnet" && o.hat !== "cap" && o.hat !== "sailor";
  faceFront(p, 300, hc, W, expr, facing, look, lid, brim, skin, o.moustache, o.build === "stout");
  p.rot = null;
};

export type SideOpts = {
  phase?: number; expr?: Expr; mode?: "march" | "stand" | "swing" | "push"; blink?: boolean | number; stomp?: number; pose?: number;
  /** step length as a multiple of 0.8 m (370 units): matches 1.6 m/s at 2 steps/s; scale by the view's foreshortening */
  stride?: number; light?: number; seed?: number;
  /** push mode: where the hands land at pose 1, in final canvas units (e.g. the swing kid's back) */
  hand?: [number, number];
};

/** two-bone leg, knee bending forward (+x) */
const ik = (hip: P2, ank: P2, l1: number, l2: number): P2 => {
  const dx = ank[0] - hip[0], dy = ank[1] - hip[1], d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.01);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), k = Math.atan2(dy, dx) - A;
  return [hip[0] + l1 * Math.cos(k), hip[1] + l1 * Math.sin(k)];
};

/** hip height of the seated kid in `swing` mode (design units); swingKid seats the torso bottom on the plank */
const SWING_HIP = 733;

/** side view facing screen-right; march footfalls land at phase 0 (near foot) and 0.5 (far foot), like the front view.
 *  The stance foot is planted: it slides back at exactly the walking speed while the hip rises and falls over it. */
export const bodySide = (p: Pen, o: Outfit, opts: SideOpts) => {
  const { phase = 0, expr = "neutral", mode = "march", blink = false, stomp = 1, pose = 0, stride = 1, light = DEF_LIGHT, seed = 1 } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H: Blob = { ...headBlob(seed, Bd.a, 1), asym: 0.12, rot: rad(3 + 3 * (rnd(seed, 7) - 0.5)) };
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, sole = 975, ankY = sole - 4 * u;
  const thick = thickAngle(light), ow = 5 * u;
  const legLen = (Bd.legs + 0.12) * HH - 4 * u, l1 = legLen / 2, l2 = legLen / 2;
  const nearCol = mix(o.pants, INK, 0.55), farCol = mix(o.pants, INK, 0.75), footCol = o.boots;
  type LegS = { ank: P2; pitch: number; near: boolean };
  const legs: LegS[] = [];
  let hipY = ankY - legLen * 0.995, lean = 0, nearFwd = 0;
  if (mode === "march") {
    const S = 370 * stride, liftH = Math.max(22, 40 + 70 * (stomp - 1));
    const st = (ph: number) => {
      const c = (((phase + ph) % 1) + 1) % 1;
      if (c < 0.5) { const s = c / 0.5; return { x: S / 2 - S * s, h: 0, stance: true, s }; }
      const s = (c - 0.5) / 0.5; // swing: cycloid in world space, so the foot leaves and lands at zero ground speed
      return { x: -S / 2 + S * s - (S / Math.PI) * Math.sin(2 * Math.PI * s), h: liftH * Math.sin(Math.PI * s), stance: false, s };
    };
    const nL = st(0), fL = st(0.5), stance = nL.stance ? nL : fL;
    const Leff = legLen * (1 - 0.035 * Math.sin(Math.PI * stance.s));
    hipY = ankY - Math.sqrt(Math.max(1, Leff * Leff - stance.x * stance.x));
    for (const [L, near] of [[fL, false], [nL, true]] as const)
      legs.push({ ank: [300 + L.x, ankY - L.h], pitch: L.stance ? 0 : rad(35 * Math.sin(Math.PI * L.s) * (1 - 1.6 * L.s)), near });
    lean = 4 + 3 * Math.cos(2 * two * phase); // 7 deg at contact, 1 deg at passing
    nearFwd = nL.x / (S / 2);
  } else if (mode === "push") {
    hipY = ankY - 0.87 * legLen;
    legs.push({ ank: [300 - 0.5 * legLen, ankY], pitch: rad(-8), near: false }, { ank: [300 + 0.32 * legLen, ankY], pitch: 0, near: true });
    lean = 14 * pose;
  } else if (mode === "swing") {
    hipY = SWING_HIP;
    const a = rad(60 * pose);
    for (const [dx, near] of [[-6, false], [0, true]] as const) {
      const knee: P2 = [300 + l1 * 0.98 + dx * u, hipY + 6 * u];
      legs.push({ ank: [knee[0] + l2 * Math.sin(a), knee[1] + l2 * Math.cos(a)], pitch: -a * 0.5, near });
    }
  } else {
    legs.push({ ank: [300 - 4 * u, ankY], pitch: 0, near: false }, { ank: [300 + 4 * u, ankY], pitch: 0, near: true });
  }
  const torsoBot = hipY + 0.12 * HH, chin = torsoBot - Bd.torso * HH, hc = chin - H.b, crown = hc - H.b, hip: P2 = [300, hipY];
  p.rot = null;
  for (const L of legs) {
    const knee = mode === "swing" ? ([300 + l1 * 0.98 + (L.near ? 0 : -6 * u), hipY + 6 * u] as P2) : ik(hip, L.ank, l1, l2);
    const hp0: P2 = [300 + (L.near ? 0 : -5 * u), hipY];
    p.stroke([hp0, knee, L.ank], 5.8 * u, L.near ? nearCol : farCol);
    const c = Math.cos(L.pitch), s = Math.sin(L.pitch);
    footStroke(p, [L.ank[0] - 3 * u * c, L.ank[1] - 3 * u * s], [L.ank[0] + 13 * u * c, L.ank[1] + 13 * u * s + 0.5 * u],
      7.5 * u, L.near ? footCol : footCol === INK ? INK : shade(footCol, 0.82));
  }
  // ---- upper body leans about the hip ----
  p.rot = lean ? [rad(lean), 300, hipY] : null;
  const T: Blob = { a: (o.build === "stout" ? 0.36 : 0.31) * W, b: 0.5 * (torsoBot - (chin - 0.25 * HH)), nTop: 2.2, nBot: 2.5, egg: 0.1, asym: 0.06,
    rot: 0, noise: 0.006, seed: seed + 7 };
  const tcx = 300 + 2 * u, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const armCol = mix(o.jacket, INK, 0.5), farArm = mix(o.jacket, INK, 0.68);
  const S: P2 = [tcx + 0.05 * T.a, chin + 0.14 * HH], aLen = 0.95 * HH;
  const swingArm = (ang: number): [P2, P2, P2] => {
    const e: P2 = [S[0] + Math.sin(ang) * aLen * 0.5, S[1] + Math.cos(ang) * aLen * 0.5], a2 = ang + rad(16) * Math.sign(ang || 1);
    return [S, e, [e[0] + Math.sin(a2) * aLen * 0.5, e[1] + Math.cos(a2) * aLen * 0.5]];
  };
  const rifle = !!o.rifle && (mode === "march" || mode === "stand");
  const B0: P2 = [tcx + 0.72 * T.a, chin + 0.58 * HH], B1: P2 = [tcx - 0.95 * T.a - 22 * u, crown - 0.4 * HH];
  let near: [P2, P2, P2], far: [P2, P2, P2] | null;
  if (mode === "swing") { near = [S, [S[0] + 12 * u, S[1] - 0.16 * HH], [300 + 6 * u, chin - 0.3 * HH]]; far = [S, [S[0] + 8 * u, S[1] - 0.18 * HH], [300 + 2 * u, chin - 0.36 * HH]]; }
  else if (mode === "push") {
    const reach = 0.55 * HH + 0.45 * HH * pose;
    let hN: P2 = [S[0] + reach, S[1] + 0.06 * HH];
    if (opts.hand) {
      // target is in final canvas units; the arm is drawn inside the lean rotation, so undo it
      const th = -rad(lean), dx = opts.hand[0] - 300, dy = opts.hand[1] - hipY;
      const tg: P2 = [300 + dx * Math.cos(th) - dy * Math.sin(th), hipY + dx * Math.sin(th) + dy * Math.cos(th)];
      hN = [hN[0] + (tg[0] - hN[0]) * pose, hN[1] + (tg[1] - hN[1]) * pose];
    }
    near = [S, [(S[0] + hN[0]) / 2, (S[1] + hN[1]) / 2 + 0.06 * HH], hN];
    far = [S, [(S[0] + hN[0]) / 2 - 4 * u, (S[1] + hN[1]) / 2 - 0.02 * HH], [hN[0] - 6 * u, hN[1] - 0.08 * HH]];
  } else if (rifle) { near = [S, [S[0] - 4 * u, S[1] + 0.42 * HH], B0]; far = mode === "march" ? swingArm(rad(30) * nearFwd) : swingArm(0); }
  else { near = swingArm(rad(-30) * nearFwd); far = mode === "march" ? swingArm(rad(30) * nearFwd) : null; }
  if (far) { p.stroke(curve(far[0], far[1], far[2]), 5.2 * u, farArm); p.dot(far[2][0], far[2][1], 5.5 * u); }
  p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
  p.clip(tp, () => {
    if (o.belt) p.band([[tcx - 0.65 * T.a, chin - 0.05 * HH], [tcx + 0.75 * T.a, torsoBot - 0.1 * HH]], o.belt!, 5.5 * u, 1.8 * u);
    if (o.sash) p.band([[tcx - 1.3 * T.a, torsoBot - 0.32 * HH], [tcx + 1.3 * T.a, torsoBot - 0.32 * HH]], o.sash, 0.13 * HH, 1.8 * u);
    if (!o.dress) for (let i = 0; i < 3; i++) { const y = chin + 0.16 * HH + i * 0.24 * HH; p.dot(tcx + 0.8 * T.a, y, 3 * u, INK); p.dot(tcx + 0.8 * T.a, y, 2.2 * u, o.buttons ?? shade(o.jacket, 0.7)); }
  });
  p.inkRing(tp, ow, thick);
  if (rifle) {
    p.band([B0, B1], "#7a4b2a", 5 * u, 1.5 * u, "round");
    p.band([lerp2(B0, B1, 0.6), B1], "#8d949c", 2.4 * u, 1.2 * u, "round");
  }
  p.stroke(curve(near[0], near[1], near[2]), 5.2 * u, armCol); p.dot(near[2][0], near[2][1], 5.5 * u);
  // ---- head ----
  const hx = 300 + 4 * u;
  hatBehind(p, o, H, hx, hc, light, thick, ow, true);
  const hp = blobPts(hx, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, hx, hc, light, seed, 1, true);
  const brim = !!o.hat && o.hat !== "hair" && o.hat !== "bonnet" && o.hat !== "cap" && o.hat !== "sailor";
  faceSide(p, hx, hc, W, expr, lid, brim, skin, o.moustache, o.build === "stout");
  p.rot = null;
};

/** rope + seat + seated kid on a 700 x 2300 canvas; the pivot is design (350, 20); kid drawn at 0.92 scale */
export const swingKid = (p: Pen, o: Outfit, kick: number, expr: Expr, light = DEF_LIGHT, blink: number = 0) => {
  const rope = 1830, k = 1.1, HH = 2 * headBlob(5, BUILD[o.build ?? "adult"].a, 1).b;
  // two ropes from the pivot to the ends of a wide plank, the kid framed between them: a single rope behind the kid
  // ended at the cap and read as a hanging. Far rope behind the kid, near rope drawn over (clear of the face).
  const seat = rope + 18, x0 = 150, x1 = 550;
  p.line([[350, 20], [x0 + 16, seat + 4]], "#a07a4c", 10);
  p.poly(rrect(x0, seat, x1, seat + 36, 10), "#b5653f", 9);
  const g = p.g;
  g.save();
  g.translate(350 - 300 * k, rope + 18 - (SWING_HIP + 0.12 * HH) * k);
  g.scale(k, k);
  bodySide(new Pen(g), o, { expr, mode: "swing", pose: kick, light, seed: 5, blink });
  g.restore();
  p.line([[350, 20], [x1 - 16, seat + 4]], "#a07a4c", 10);
};

// ---------------- effects ----------------
export const fxNote = (p: Pen, kind: number, col = "#1f2a44") => {
  p.ell(70, 200, 46, 34, col, 8, 0, 360, -20);
  p.stroke([[110, 190], [110, 40]], 14);
  if (kind === 0) p.poly([[110, 40], [170, 70], [170, 110], [110, 82]], col, 8);
  else {
    p.ell(150, 170, 40, 30, col, 8, 0, 360, -20);
    p.stroke([[186, 160], [186, 20]], 14);
    p.poly([[110, 40], [186, 20], [186, 50], [110, 70]], col, 8);
  }
};

/** spark / impact star on a 500 x 500 canvas; t in 0..1 */
export const fxBurst = (p: Pen, t: number, col = "#fff3b0", rays = 10, r0 = 40, r1 = 230) => {
  const c = 250, e = 1 - (1 - t) ** 3;
  for (let i = 0; i < rays; i++) {
    const a = rad((i * 360) / rays + 7 * (i % 2)), ra = r0 + (r1 - r0) * e * (0.75 + 0.25 * (i % 2));
    p.poly([[c + r0 * 0.5 * Math.cos(a + 0.18), c + r0 * 0.5 * Math.sin(a + 0.18)], [c + ra * Math.cos(a), c + ra * Math.sin(a)],
      [c + r0 * 0.5 * Math.cos(a - 0.18), c + r0 * 0.5 * Math.sin(a - 0.18)]], col, Math.max(3, 8 * (1 - t)));
  }
  if (t < 0.5) p.ell(c, c, r0 * (1.4 - t), r0 * (1.4 - t), WHITE, 8);
};

/** water splash crown on an 800 x 800 canvas; t in 0..1 */
export const fxSplash = (p: Pen, t: number) => {
  const c = 400, size = 800, rise = Math.sin(Math.min(1, t * 1.3) * Math.PI);
  const blue = "#bfe8ff", deep = "#6cc0f0";
  if (rise > 0.02) {
    const pts: P2[] = [];
    for (let i = 0; i < 19; i++) {
      const h = (i % 2 ? 260 : 130) * rise * (0.7 + 0.3 * Math.sin(i * 1.7));
      pts.push([c - 330 + (660 * i) / 18, size - 120 - h]);
    }
    p.poly([...pts, [c + 330, size - 90], [c - 330, size - 90]], blue, 10);
    p.ell(c, size - 100, 360, 46, deep, 10);
  }
  for (let i = 0; i < 8; i++) {
    const a = rad(200 + i * 18), d = 120 + 380 * t, y = size - 160 + d * Math.sin(a) + 520 * t * t, r = 26 * (1 - t) + 6;
    if (t > 0.08 && y < size - 40) p.ell(c + d * Math.cos(a), y, r, r * 1.25, blue, 7);
  }
};

/** dust puff on a 300 x 300 canvas; t in 0..1 */
export const fxPuff = (p: Pen, t: number) => {
  for (let i = 0; i < 5; i++) {
    const a = rad(160 + i * 55), d = 40 + 70 * t, r = (34 + 20 * (i % 2)) * (1 - 0.6 * t);
    p.ell(150 + d * Math.cos(a), 180 + d * 0.45 * Math.sin(a), r, r * 0.8, `rgba(238,225,205,${(1 - t).toFixed(3)})`, 0);
  }
};

/** circling stars on a 420 x 210 canvas */
export const fxStars = (p: Pen, t: number) => {
  for (let i = 0; i < 4; i++) {
    const a = t * Math.PI * 2 + (i * Math.PI) / 2, x = 210 + 150 * Math.cos(a), y = 110 + 40 * Math.sin(a), pts: P2[] = [];
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 14 : 34, b = rad(k * 36 - 90); pts.push([x + r * Math.cos(b), y + r * Math.sin(b)]); }
    p.poly(pts, "#ffd84a", 6);
  }
};

/** three jittering strain ticks on a 300 x 300 canvas */
export const fxCreak = (p: Pen, t: number) => {
  const j = 6 * Math.sin(t * 40);
  for (const a of [-30, 0, 30]) {
    const b = rad(a - 90);
    p.stroke([[150 + 70 * Math.cos(b) + j, 230 + 70 * Math.sin(b)], [150 + 100 * Math.cos(b) + 10 + j, 230 + 100 * Math.sin(b)],
      [150 + 130 * Math.cos(b) + j, 230 + 130 * Math.sin(b)]], 10);
  }
};

/** flat water ring (drawn top-down) on a 600 x 600 canvas; t in 0..1 */
export const fxRing = (p: Pen, t: number) => {
  // thin light water rings (white crest, pale blue trailing rings), thinning as they spread
  const g = p.g;
  for (let k = 0; k < 3; k++) {
    const u = t - k * 0.22;
    if (u <= 0 || u >= 1) continue;
    g.beginPath(); g.ellipse(300, 300, 60 + 230 * u, 60 + 230 * u, 0, 0, Math.PI * 2);
    g.strokeStyle = k === 0 ? "#f6fcff" : "#cfe8fa"; g.lineWidth = 9 * (1 - u) + 3; g.stroke();
  }
};

/** text-free sign on a 700 x 520 canvas: "no marching in step on the bridge". A bridge (deck + arch + piers), four
 *  identical pairs of marching legs in the same stride (in step), a bold red X over all of it. */
export const fxSign = (p: Pen) => {
  const g = p.g, RED = "#d42f2f";
  p.poly(rrect(14, 14, 686, 506, 40), "#f6ecd2", 0);
  p.poly(rrect(14, 14, 686, 506, 40), null, 14);
  // bridge: deck, stone arch underneath, two piers
  p.poly(rrect(70, 352, 630, 384, 8), "#8a5a3a", 9);
  g.beginPath(); g.moveTo(112, 470); g.quadraticCurveTo(350, 300, 588, 470);
  g.strokeStyle = INK; g.lineWidth = 16; g.lineCap = "round"; g.stroke();
  for (const x of [88, 612]) p.poly(rrect(x - 16, 384, x + 16, 470, 4), "#8a5a3a", 9);
  // four identical soldiers' legs mid-stride: same leg forward on every one = in step
  for (const x of [150, 278, 406, 534]) {
    p.poly(rrect(x - 30, 150, x + 30, 214, 14), "#357650", 9);                  // coat hem
    p.stroke([[x - 8, 210], [x + 34, 262], [x + 46, 338]], 15, INK);           // front leg
    p.stroke([[x + 6, 210], [x - 12, 274], [x - 36, 336]], 15, INK);           // back leg
    p.poly(rrect(x + 30, 330, x + 74, 350, 9), INK, 0);                          // boots point forward
    p.poly(rrect(x - 52, 328, x - 8, 348, 9), INK, 0);
  }
  // big red X
  for (const [a, b] of [[[96, 70], [604, 452]], [[604, 70], [96, 452]]] as [[number, number], [number, number]][]) {
    p.stroke([a, b], 58, "#ffffff");
    p.stroke([a, b], 42, RED);
  }
};

/** soft cartoon cloud on a 600 x 300 canvas */
export const fxCloud = (p: Pen, seed: number) => {
  const blobs: [number, number, number][] = [[150, 190, 80], [250, 150, 105], [360, 160, 95], [450, 195, 70], [300, 210, 90]];
  for (const [x, y, r] of blobs) p.ell(x + ((seed * 37) % 20) - 10, y, r, r * 0.8, "#ffffff", 0);
  p.ell(300, 235, 230, 40, "#ffffff", 0);
};

/** cast shadow on a 128 x 256 canvas: dark soft contact pool at the feet (y 205) and a softer tail that runs up the
 *  canvas = away from the sun, fading with distance; multiply colour (sRGB-encoded linear ratio), white = no change */
export const fxShadow = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 256);
  g.save(); g.filter = "blur(9px)";
  const lg = g.createLinearGradient(0, 205, 0, 22);
  lg.addColorStop(0, mix(col, WHITE, 0.08)); lg.addColorStop(0.55, mix(col, WHITE, 0.3)); lg.addColorStop(1, mix(col, WHITE, 0.85));
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(40, 205); g.bezierCurveTo(36, 120, 46, 50, 64, 30); g.bezierCurveTo(82, 50, 92, 120, 88, 205); g.closePath(); g.fill();
  g.fillStyle = col; g.beginPath(); g.ellipse(64, 205, 30, 17, 0, 0, Math.PI * 2); g.fill();
  g.restore();
};

/** tight contact shadow right under the feet on a 128 x 128 canvas: dark core, short fall-off (multiply colour) */
export const fxContact = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.32, 0.02], [0.5, 0.22], [0.66, 0.58], [0.82, 0.88], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

/** floating wooden plank, side-on, on a 320 x 110 canvas */
export const fxPlank = (p: Pen) => {
  p.poly(rrect(14, 30, 306, 78, 10), "#a8744a", 9);
  p.line([[40, 46], [150, 44], [270, 50]], "#7d5234", 4);
  p.line([[60, 62], [200, 64], [284, 60]], "#7d5234", 4);
  p.dot(36, 54, 5, INK); p.dot(284, 54, 5, INK);
};

/** floating marching drum (no text) on a 260 x 240 canvas: white shell, red hoops, ink zig-zag cord */
export const fxDrum = (p: Pen) => {
  p.poly(rrect(40, 70, 220, 190, 16), "#f1ece0", 9);
  p.poly(rrect(32, 58, 228, 86, 12), "#c9373a", 8);
  p.poly(rrect(32, 176, 228, 204, 12), "#c9373a", 8);
  p.line([[52, 88], [82, 172], [112, 88], [142, 172], [172, 88], [202, 172]], INK, 6);
  p.ell(130, 58, 98, 18, "#f7f3ea", 8);
};

/** soft ground contact blob on a 128 x 128 canvas, multiply colour (sRGB-encoded linear ratio) in the centre */
export const fxBlob = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  // soft contact shadow: flat core, then a long smooth (roughly gaussian) fall-off to white = no change
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.5, 0.04], [0.64, 0.18], [0.76, 0.42], [0.87, 0.72], [0.95, 0.92], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

// ---------------- 1919 Boston cast (molasses short) ----------------
/** wharf workers: flat caps, work jackets */
export const worker = (v = 0): Outfit => ({
  jacket: ["#3f5f8a", "#6b4f3a", "#4f6b4a", "#7a3f38"][v % 4], pants: ["#3b3f52", "#4a4038"][v % 2], boots: "#3a2a22",
  hat: "cap", cap: ["#5a5a62", "#6e5a44", "#3f4a5a"][v % 3], skin: SKINS[(v + 1) % 4], moustache: v % 3 === 1 ? "#4a3426" : undefined,
});
export const FOREMAN: Outfit = { jacket: "#5b4a3c", pants: "#3b3a40", boots: "#2a2220", hat: "bowler", moustache: "#3a2a1e", build: "stout", buttons: "#c9a35a" };
export const PAINTER: Outfit = { jacket: "#e8e2d2", pants: "#d8d0bc", boots: "#5a3b2a", hat: "cap", cap: "#e8e2d2", skin: SKINS[1] };
export const FIREMAN: Outfit = { jacket: "#2a2f3e", pants: "#2a2f3e", boots: "#1e1a1c", hat: "helmet", buttons: "#e2c15a", skin: SKINS[0] };
export const SAILOR: Outfit = { jacket: "#24365e", pants: "#24365e", boots: "#1e1a1c", hat: "sailor", buttons: "#f4f3ee", skin: SKINS[2] };
export const JUDGE: Outfit = { jacket: "#22202a", pants: "#22202a", boots: "#1e1a1c", hat: "hair", hair: "#d9d6d0", dress: "#22202a", build: "stout", skin: SKINS[0] };
export const SUIT: Outfit = { jacket: "#4a4f5c", pants: "#3a3e48", boots: "#1e1a1c", hat: "bowler", buttons: "#2a2a30", moustache: "#2a201a", skin: SKINS[0] };
export const ENGINEER: Outfit = { jacket: "#c9b48a", pants: "#4a4a52", boots: "#3a2a22", hat: "hair", hair: "#6a4a2e", buttons: "#5a4a3a", skin: SKINS[2] };
/** North End residents in winter coats: men in caps or bowlers, women in long coats and hair buns */
export const folk1919 = (v = 0): Outfit => {
  const coats = ["#3f6fb5", "#8c3b4a", "#5d7a3a", "#b5653f", "#2f5f6a", "#7b5ac9"];
  const o: Outfit = { jacket: coats[v % 6], pants: "#3b3f52", boots: "#4a3426", skin: SKINS[v % 4] };
  if (v % 2) return { ...o, hat: "hair", hair: ["#3a2a20", "#6a4a2e", "#2a2020"][v % 3], dress: ["#6a4a6a", "#4a5a7a", "#7a5a3a"][v % 3] };
  return { ...o, hat: v % 4 === 0 ? "bowler" : "cap", cap: "#4a4a52", moustache: v % 3 === 0 ? "#3a2a1e" : undefined };
};
/** honey jar insert: a jar of cold honey with the spoon standing straight up in it, frost on the glass */
export const fxHoney = (p: Pen, frost: number) => {
  p.ell(300, 560, 190, 36, "#e9e4dc", 0);
  p.poly([[160, 250], [440, 250], [452, 520], [430, 560], [170, 560], [148, 520]], "#d9a23a", 8);
  p.poly([[176, 300], [424, 300], [434, 515], [416, 545], [184, 545], [166, 515]], "#e8b44a", 0);
  p.poly([[190, 316], [230, 316], [224, 520], [196, 520]], "#f6d27a", 0);
  p.poly([[150, 210], [450, 210], [450, 256], [150, 256]], "#b8483a", 7);
  p.band([[318, 80], [306, 300]], "#b9bec6", 14, 5, "round");
  p.ell(322, 66, 26, 34, "#c9ced6", 6);
  for (let i = 0; i < 9; i++) {
    const x = 170 + ((i * 97) % 260), y = 330 + ((i * 53) % 190), r = 6 + (i % 3) * 4;
    p.ell(x, y, r * frost, r * frost, "#f4fbff", 0);
  }
};
/** thermometer card: bulb + tube, level 0..1 (no numbers) */
export const fxThermo = (p: Pen, level: number) => {
  p.poly([[250, 60], [350, 60], [350, 900], [250, 900]], "#f2efe8", 7);
  p.poly([[285, 100], [315, 100], [315, 800], [285, 800]], "#ffffff", 4);
  const top = 800 - 680 * Math.max(0, Math.min(1, level));
  p.poly([[287, top], [313, top], [313, 820], [287, 820]], "#d8343a", 0);
  p.ell(300, 830, 46, 46, "#d8343a", 7);
  for (let i = 0; i < 8; i++) p.stroke([[318, 160 + i * 80], [338, 160 + i * 80]], 4);
};
/** wavy "sweet smell" lines rising (t 0..1 loops) */
export const fxSmell = (p: Pen, t: number) => {
  for (let k = 0; k < 3; k++) {
    const x0 = 100 + k * 100, pts: [number, number][] = [];
    for (let i = 0; i <= 20; i++) { const y = 560 - i * 24; pts.push([x0 + 22 * Math.sin(i * 0.7 + t * 6.28 + k), y - t * 40]); }
    p.stroke(pts, 10, "#c46a2a");
  }
};
/** frosty breath puff */
export const fxBreath = (p: Pen, t: number) => {
  const r = 40 + 90 * t;
  p.ell(150 + 60 * t, 150, r, r * 0.7, "#ffffff", 0);
  p.ell(110 + 40 * t, 170, r * 0.6, r * 0.45, "#f0f6ff", 0);
};
/** flying rivet: a dark dome with a hot rim */
export const fxRivet = (p: Pen) => { p.ell(100, 100, 60, 46, "#4a4048", 8); p.ell(84, 84, 20, 14, "#9a8e96", 0); };
/** drafting sheet with a tank plan, an inked signature and (stamped > 0) a red stamp mark */
export const fxPlan = (p: Pen, stamped: number, signed: number) => {
  p.poly([[20, 20], [780, 20], [780, 540], [20, 540]], "#2f5f9a", 6);
  for (let i = 1; i < 8; i++) p.stroke([[20 + i * 95, 30], [20 + i * 95, 530]], 1.5, "#4f7fb8");
  p.ell(300, 300, 150, 150, null, 0);
  p.arc(300, 300, 150, 150, 0, 360, 5, "#e8f0ff");
  p.arc(300, 300, 120, 120, 0, 360, 2.5, "#e8f0ff");
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; p.dot(300 + 135 * Math.cos(a), 300 + 135 * Math.sin(a), 4, "#e8f0ff"); }
  p.stroke([[480, 120], [740, 120]], 4, "#e8f0ff"); p.stroke([[480, 170], [700, 170]], 4, "#e8f0ff"); p.stroke([[480, 220], [720, 220]], 4, "#e8f0ff");
  if (signed > 0) {
    const n = Math.max(2, Math.round(24 * Math.min(1, signed))), pts: [number, number][] = [];
    for (let i = 0; i < n; i++) pts.push([500 + i * 9, 450 + 14 * Math.sin(i * 1.3) - i * 0.6]);
    p.stroke(pts, 5, "#141c2c");
  }
  if (stamped > 0) {
    p.arc(640, 330, 82, 82, 0, 360, 10, "#d8343a");
    p.arc(640, 330, 62, 62, 0, 360, 5, "#d8343a");
    p.poly([[600, 318], [680, 318], [680, 342], [600, 342]], "#d8343a", 0);
  }
};

// ---------------- Tuffi (side view elephant) and the 1950 Wuppertal cast ----------------
// Design space 1000 x 800 units, facing +x (canvas right), soles at y = 770. Same construction as the people:
// shaded fills with a soft crescent away from the light, thick-thin plum ink rings, dot eyes, no blush.
export type EleExpr = "calm" | "happy" | "nervous" | "trumpet" | "shock" | "dazed" | "smug" | "sad";
export type EleOpts = {
  pose?: "stand" | "walk" | "run" | "fly" | "sit" | "wade"; phase?: number; expr?: EleExpr; blink?: number; light?: number;
  trunk?: number; ear?: number; wet?: boolean; mud?: number; plaster?: boolean; blanket?: boolean; seed?: number;
};
const ELE = "#a9aebb", ELE_IN = "#e7a9ad", NAIL = "#f2e8d4";
const capsule = (a: P2, b: P2, r0: number, r1: number, n = 10): P2[] => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, out: P2[] = [];
  for (let i = 0; i <= n; i++) { const t = Math.PI * (i / n); out.push([a[0] + r0 * (Math.cos(t) * nx - Math.sin(t) * ux), a[1] + r0 * (Math.cos(t) * ny - Math.sin(t) * uy)]); }
  for (let i = 0; i <= n; i++) { const t = Math.PI * (i / n); out.push([b[0] + r1 * (-Math.cos(t) * nx + Math.sin(t) * ux), b[1] + r1 * (-Math.cos(t) * ny + Math.sin(t) * uy)]); }
  return out;
};
/** tapered tube along a polyline (trunk, tail): widths w0 at the start .. w1 at the end */
const tube = (pts: P2[], w0: number, w1: number): P2[] => {
  const L: P2[] = [], R: P2[] = [], n = pts.length;
  pts.forEach((q, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2, nx = -dy / l, ny = dx / l;
    L.push([q[0] + nx * w, q[1] + ny * w]); R.push([q[0] - nx * w, q[1] - ny * w]);
  });
  const end = pts[n - 1], pe = pts[n - 2], ex = end[0] - pe[0], ey = end[1] - pe[1], el = Math.hypot(ex, ey) || 1, cap: P2[] = [];
  for (let i = 1; i < 6; i++) { const t = (i / 6) * Math.PI, w = w1 / 2, nx = -ey / el, ny = ex / el; cap.push([end[0] + nx * w * Math.cos(t) + (ex / el) * w * Math.sin(t), end[1] + ny * w * Math.cos(t) + (ey / el) * w * Math.sin(t)]); }
  return [...L, ...cap, ...R.reverse()];
};
const bez = (a: P2, c1: P2, c2: P2, b: P2, n = 16): P2[] => {
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, s = 1 - t; out.push([s ** 3 * a[0] + 3 * s * s * t * c1[0] + 3 * s * t * t * c2[0] + t ** 3 * b[0], s ** 3 * a[1] + 3 * s * s * t * c1[1] + 3 * s * t * t * c2[1] + t ** 3 * b[1]]); }
  return out;
};
const lerpP = (a: P2, b: P2, k: number): P2 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

export const elephant = (p: Pen, o: EleOpts) => {
  const { pose = "stand", phase = 0, expr = "calm", blink = 0, light = DEF_LIGHT, trunk = 0, ear = 0, wet = false, mud = 0, plaster = false, blanket = false } = o;
  const thick = thickAngle(light), ow = 12, sh = mul(ELE, [0.72, 0.72, 0.8]);
  const two = Math.PI * 2;
  const sit = pose === "sit", fly = pose === "fly";
  const gait = pose === "run" ? 0.5 : pose === "walk" || pose === "wade" ? 0.26 : 0;
  const bob = gait ? 10 * Math.abs(Math.sin(phase * two)) * (pose === "run" ? 2 : 1) : 0;
  const by = (sit ? 120 : 0) - bob; // body drop
  p.rot = sit ? [-0.2, 300, 600] : null;
  // legs: hip x, phase offset, far?
  const LEGS: [number, number, boolean][] = [[355, 0.5, true], [640, 0.0, true], [320, 0.0, false], [605, 0.5, false]];
  const leg = (hx: number, off: number, far: boolean) => {
    const hip: P2 = [hx, 540 + by];
    let ang = gait ? gait * Math.sin((phase + off) * two) : 0, len = 230 - (gait ? 26 * Math.max(0, Math.cos((phase + off) * two)) : 0);
    if (fly) ang = hx > 450 ? -0.55 - (far ? 0.15 : 0) : 0.55 + (far ? 0.15 : 0);
    if (sit) { if (hx < 450) { ang = -1.35; len = 170; } else ang = -0.25; }
    const foot: P2 = [hip[0] - Math.sin(ang) * len, hip[1] + Math.cos(ang) * len];
    const col = far ? mul(ELE, [0.8, 0.8, 0.86]) : ELE;
    const pts = capsule(hip, foot, 48, 50);
    p.shadedFill(pts, col, mul(col, [0.78, 0.78, 0.86]), light, 60, 0.3);
    if (mud > 0) p.clip(pts, () => { p.g.globalAlpha = Math.min(1, mud); p.ell(foot[0], foot[1] - 20, 80, 90 * mud, "#6b4a2e", 0); p.g.globalAlpha = 1; });
    p.inkRing(pts, ow, thick);
    for (const dx of [-22, 0, 22]) p.ell(foot[0] + dx + 14, foot[1] + 28, 11, 9, NAIL, 3);
  };
  for (const [hx, off, far] of LEGS) if (far) leg(hx, off, far);
  // tail
  const tw = Math.sin(phase * two * 2) * (gait ? 30 : 8);
  p.stroke(bez([235, 400 + by], [190, 430 + by], [180 + tw, 500 + by], [175 + tw, 560 + by]), 16, INK);
  p.stroke(bez([235, 400 + by], [190, 430 + by], [180 + tw, 500 + by], [175 + tw, 560 + by]), 9, sh);
  p.ell(172 + tw, 575 + by, 16, 24, "#5a5560", 5);
  // body
  const body = ellPts(470, 430 + by, 255, 185);
  p.shadedFill(body, ELE, sh, light, 255, 0.4);
  if (blanket) p.clip(body, () => {
    p.poly([[340, 220 + by], [600, 220 + by], [620, 470 + by], [330, 470 + by]], "#c0353a", 0);
    p.band([[330, 465 + by], [620, 465 + by]], "#e8c45a", 22, 0);
    for (let i = 0; i < 5; i++) p.dot(355 + i * 62, 440 + by, 9, "#e8c45a");
  });
  if (plaster) { // a plaster on her bottom
    p.poly(rotPts([[230, 440 + by], [300, 440 + by], [300, 470 + by], [230, 470 + by]], 0.5, 265, 455 + by), "#f0d2a8", 4);
    p.poly(rotPts([[230, 440 + by], [300, 440 + by], [300, 470 + by], [230, 470 + by]], -0.5, 265, 455 + by), "#f0d2a8", 4);
  }
  p.inkRing(body, ow, thick);
  for (const [hx, off, far] of LEGS) if (!far) leg(hx, off, far);
  // head + trunk
  const hc: P2 = [730, 330 + by * 0.9 + (sit ? -10 : 0)];
  const t0: P2 = [hc[0] + 95, hc[1] + 55];
  const tipDown: P2 = [hc[0] + 150, hc[1] + 310], tipUp: P2 = [hc[0] + 235, hc[1] - 250];
  const tr = clamp(trunk, 0, 1), sw = gait ? 0.18 * Math.sin(phase * two + 1) : 0;
  const c1 = lerpP([hc[0] + 175, hc[1] + 110], [hc[0] + 170, hc[1] + 10], tr), c2 = lerpP([hc[0] + 175 + 60 * sw, hc[1] + 230], [hc[0] + 225, hc[1] - 120], tr);
  const tip = lerpP([tipDown[0] + 80 * sw, tipDown[1]], tipUp, tr);
  const tpts = bez(t0, c1, c2, tip, 20);
  const curl: P2 = tr < 0.5 ? [tip[0] + 40, tip[1] - 30] : [tip[0] + 45, tip[1] + 10];
  tpts.push(curl);
  const tp = tube(tpts, 100, 46);
  const head = ellPts(hc[0], hc[1], 150, 140);
  p.shadedFill(head, ELE, sh, light, 150, 0.4);
  p.inkRing(head, ow, thick);
  p.shadedFill(tp, ELE, sh, light, 120, 0.3);
  p.inkRing(tp, ow * 0.9, thick);
  for (let i = 4; i < 18; i += 3) { const a = tpts[i], b = tpts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; const w = 40 - i * 1.3; p.stroke([[a[0] - (dy / l) * w * 0.6, a[1] + (dx / l) * w * 0.6], [a[0] - (dy / l) * w * 0.1 + (dx / l) * 6, a[1] + (dx / l) * w * 0.1 + (dy / l) * 6]], 4, mul(ELE, [0.62, 0.62, 0.7])); }
  // trumpet: the open end of the raised trunk
  if (tr > 0.6) p.ell(curl[0], curl[1], 24, 18, "#4a2e3a", 5);
  // ear (flaps out on nervous / running / shock)
  const ea = -0.15 - 0.7 * clamp(ear, 0, 1);
  const earPts = rotPts(ellPts(hc[0] - 75, hc[1] + 25, 82, 115), ea, hc[0] - 20, hc[1] - 60);
  p.shadedFill(earPts, ELE, sh, light, 100, 0.3);
  p.clip(earPts, () => p.ell(...rotPts([[hc[0] - 75, hc[1] + 30]], ea, hc[0] - 20, hc[1] - 60)[0], 52, 80, ELE_IN, 0, 0, 360, (ea * 180) / Math.PI));
  p.inkRing(earPts, ow * 0.9, thick);
  // face: eye, brow, mouth
  const ex = hc[0] + 62, ey = hc[1] - 30, lid = clamp(blink, 0, 1);
  const ek = expr === "happy" ? "happy" : expr === "trumpet" ? "squeeze" : expr === "shock" ? "shock" : expr === "dazed" ? "spiral" : expr === "smug" ? "lid" : "dot";
  if (lid >= 1 && ek !== "happy" && ek !== "squeeze") p.arc(ex, ey, 18, 8, 10, 170, 7);
  else if (ek === "happy") p.arc(ex, ey + 6, 18, 16, 200, 340, 8);
  else if (ek === "squeeze") { p.stroke([[ex - 18, ey - 14], [ex + 12, ey], [ex - 18, ey + 14]], 8); }
  else if (ek === "shock") { p.ell(ex, ey, 26, 30, WHITE, 6); p.dot(ex + 4, ey + 2, 9); }
  else if (ek === "spiral") { const sp: P2[] = []; for (let i = 0; i < 30; i++) { const a = i * 0.5, r = 2 + i * 0.75; sp.push([ex + r * Math.cos(a), ey + r * Math.sin(a)]); } p.stroke(sp, 5); }
  else { p.dot(ex, ey, expr === "nervous" ? 10 : 13); if (ek === "lid" || lid > 0.3) p.poly([[ex - 18, ey - 18], [ex + 18, ey - 18], [ex + 18, ey - 2], [ex - 18, ey - 2]], ELE, 0), p.stroke([[ex - 18, ey - 2], [ex + 18, ey - 2]], 6); }
  const browY = ey - 40 + (expr === "shock" || expr === "nervous" ? -14 : expr === "trumpet" ? 6 : 0), browT = expr === "nervous" || expr === "sad" ? 0.35 : expr === "trumpet" ? -0.3 : 0;
  p.stroke(rotPts([[ex - 24, browY], [ex + 20, browY - 4]], browT, ex, browY), 7);
  const mx = hc[0] + 70, my = hc[1] + 95;
  if (expr === "trumpet" || expr === "shock") { p.ell(mx, my, 26, 32, "#5a1e28", 6); p.clip(ellPts(mx, my, 26, 32), () => p.ell(mx, my + 22, 20, 14, "#e86e78", 0)); }
  else if (expr === "nervous" || expr === "dazed") p.stroke([[mx - 26, my], [mx - 12, my - 8], [mx, my], [mx + 12, my - 8], [mx + 24, my]], 6);
  else if (expr === "sad") p.arc(mx, my + 14, 22, 12, 200, 340, 6);
  else p.arc(mx, my - 12, 26, 22, 20, 160, 7);
  if (expr === "nervous") { p.poly([[ex - 70, ey - 70], [ex - 58, ey - 36], [ex - 82, ey - 36]], "#bfe8ff", 4); p.ell(ex - 70, ey - 36, 12, 12, "#bfe8ff", 4); }
  if (wet) for (let i = 0; i < 5; i++) p.ell(260 + i * 120, 650 + by + (i % 2) * 40, 10, 15, "#bfe8ff", 4);
  p.rot = null;
};

/** city permit on an 800 x 560 canvas, with a red stamp when stamped */
export const fxPermit = (p: Pen, stamped: number) => {
  p.poly([[30, 30], [770, 30], [770, 530], [30, 530]], "#f4ecd8", 7);
  p.poly([[60, 60], [380, 60], [380, 92], [60, 92]], "#3a5a7a", 0);
  for (let i = 0; i < 7; i++) p.stroke([[60, 140 + i * 44], [i % 3 === 2 ? 480 : 720, 140 + i * 44]], 5, "#8a7a6a");
  // a small elephant doodle in the corner
  p.ell(640, 110, 70, 46, "#b9bec8", 5); p.ell(700, 96, 34, 32, "#b9bec8", 5); p.stroke([[728, 108], [744, 140]], 12, "#8a8f9a");
  if (stamped > 0) { p.arc(560, 420, 80, 80, 0, 360, 10, "#d8343a"); p.arc(560, 420, 60, 60, 0, 360, 5, "#d8343a"); p.poly([[520, 408], [600, 408], [600, 432], [520, 432]], "#d8343a", 0); }
};
/** the "famous photo" on a 900 x 680 canvas: a sepia print of the car over the river, a cut-out elephant pasted in.
 *  paste 0 = the cut-out still off the print (top right), 1 = glued in place */
export const fxPhoto = (p: Pen, paste: number) => {
  p.poly([[20, 20], [660, 20], [660, 880], [20, 880]], "#f6efe0", 6);
  p.poly([[60, 60], [620, 60], [620, 780], [60, 780]], "#c9a77a", 0);
  p.poly([[60, 610], [620, 610], [620, 780], [60, 780]], "#8f7454", 0); // river
  for (let i = 0; i < 5; i++) p.stroke([[90 + i * 110, 660 + (i % 2) * 40], [150 + i * 110, 660 + (i % 2) * 40]], 5, "#a88c6a");
  p.poly([[60, 60], [620, 60], [620, 130], [60, 130]], "#6e5a44", 0); // track girder
  for (const x of [120, 560]) { p.stroke([[x - 70, 610], [x, 130]], 18, "#4f3f30"); p.stroke([[x + 70, 610], [x, 130]], 18, "#4f3f30"); }
  p.stroke([[250, 130], [250, 175]], 8, "#4f3f30"); p.stroke([[430, 130], [430, 175]], 8, "#4f3f30");
  p.poly([[160, 175], [520, 175], [520, 300], [160, 300]], "#e0c9a0", 6); // car
  for (let i = 0; i < 5; i++) p.poly([[176 + i * 68, 192], [226 + i * 68, 192], [226 + i * 68, 240], [176 + i * 68, 240]], "#6e5a44", 0);
  p.poly([[345, 250], [400, 250], [400, 300], [345, 300]], "#3a2e24", 0); // the hole
  const k = clamp(paste, 0, 1), dx = (1 - k) * 260, dy = -(1 - k) * 380, rr = (1 - k) * 0.6;
  p.rot = [rr, 340, 440, dx, dy];
  p.poly([[220, 360], [470, 350], [490, 520], [230, 530]], "#ffffff", 0); // white cut edge
  for (const x of [280, 310, 380, 410]) p.stroke([[x, 470], [x + (x < 340 ? -22 : 22), 518]], 24, "#5e4c3c");
  p.ell(330, 440, 100, 64, "#6e5c4a", 4); p.ell(440, 405, 52, 50, "#6e5c4a", 4);
  p.ell(418, 410, 30, 40, "#8a7664", 3);
  p.stroke(bez([480, 420], [505, 380], [520, 340], [510, 300]), 20, "#5e4c3c");
  p.dot(455, 392, 5, "#2a2018");
  p.rot = null;
  if (k > 0.95) p.stroke([[232, 534], [492, 522]], 3, "rgba(255,255,255,0.7)");
};
export const fxScissors = (p: Pen, open: number) => {
  const a = 0.25 + 0.35 * clamp(open, 0, 1);
  for (const s of [-1, 1]) {
    p.rot = [s * a, 200, 200];
    p.poly([[200, 190], [380, 196], [200, 210]], "#c9ced6", 5);
    p.ell(110, 200, 50, 30, "#d8343a", 8);
    p.ell(110, 200, 26, 14, "rgba(0,0,0,0)", 6);
    p.rot = null;
  }
  p.dot(200, 200, 9);
};
/** milk bottle with an elephant-head label on a 300 x 700 canvas */
export const fxBottle = (p: Pen) => {
  p.poly([[110, 60], [190, 60], [196, 170], [250, 260], [250, 650], [50, 650], [50, 260], [104, 170]], "#ffffff", 8);
  p.poly([[104, 40], [196, 40], [196, 72], [104, 72]], "#d8343a", 6);
  p.poly([[56, 360], [244, 360], [244, 560], [56, 560]], "#3f6fb5", 5);
  p.ell(150, 455, 60, 54, "#c8ccd6", 5); p.ell(118, 450, 28, 40, "#e7a9ad", 4);
  p.stroke(bez([196, 470], [220, 500], [210, 540], [228, 560]), 18, INK); p.stroke(bez([196, 470], [220, 500], [210, 540], [228, 560]), 10, "#c8ccd6");
  p.dot(165, 440, 7);
  p.poly([[70, 280], [90, 280], [90, 340], [70, 340]], "rgba(255,255,255,0.0)", 0);
};
/** wooden milk crate with four bottles, 700 x 600 */
export const fxCrate = (p: Pen) => {
  for (let i = 0; i < 4; i++) { p.rot = [0, 0, 0, 40 + i * 150, -160]; fxBottle(p); p.rot = null; }
  p.poly([[20, 420], [680, 420], [680, 590], [20, 590]], "#b8844e", 9);
  p.stroke([[20, 505], [680, 505]], 6); for (const x of [180, 350, 520]) p.stroke([[x, 420], [x, 590]], 5, "#7d5234");
};
/** egg: whole (falling) or broken on the floor (u = 1), 300 x 300 */
export const fxEgg = (p: Pen, broken: number) => {
  if (broken < 0.5) { p.ell(150, 150, 60, 80, "#fbf4e6", 8); return; }
  p.poly([[40, 200], [90, 170], [150, 190], [210, 160], [270, 205], [220, 240], [80, 240]], "#fbf6ee", 7);
  p.ell(150, 205, 46, 28, "#f2b630", 6);
  p.poly([[70, 150], [110, 120], [120, 160]], "#fbf4e6", 6); p.poly([[200, 130], [240, 150], [205, 170]], "#fbf4e6", 6);
};
/** brown mud splash crown, 800 x 800, t 0..1 */
export const fxMud = (p: Pen, t: number) => {
  const c = 400, size = 800, rise = Math.sin(Math.min(1, t * 1.3) * Math.PI);
  if (rise > 0.02) {
    const pts: P2[] = [];
    for (let i = 0; i < 19; i++) { const h = (i % 2 ? 280 : 140) * rise * (0.7 + 0.3 * Math.sin(i * 1.7)); pts.push([c - 340 + (680 * i) / 18, size - 120 - h]); }
    p.poly([...pts, [c + 340, size - 90], [c - 340, size - 90]], "#7a5636", 10);
    p.ell(c, size - 100, 370, 46, "#5e4028", 10);
  }
  for (let i = 0; i < 9; i++) {
    const a = rad(195 + i * 18), d = 120 + 400 * t, y = size - 160 + d * Math.sin(a) + 560 * t * t, r = 28 * (1 - t) + 7;
    if (t > 0.08 && y < size - 40) p.ell(c + d * Math.cos(a), y, r, r * 1.2, i % 3 ? "#7a5636" : "#bfe8ff", 7);
  }
};
/** trumpet blast lines, 400 x 400 */
export const fxToot = (p: Pen, t: number) => {
  for (let k = 0; k < 3; k++) { const r = 60 + 50 * k + 40 * t; p.arc(80, 200, r, r, -40, 40, 12 - k * 2); }
};
/** a flying fedora, 300 x 200 */
export const fxHat = (p: Pen, col = "#5a4a3c") => {
  p.ell(150, 140, 120, 26, shade(col, 0.8), 7);
  p.poly([[80, 140], [90, 60], [150, 46], [210, 60], [220, 140]], col, 7);
  p.band([[86, 118], [214, 118]], "#2a2220", 14, 3);
};
/** wall panel shard: cream above, green below, with a window hole, 300 x 400 */
export const fxPanel = (p: Pen) => {
  p.poly([[20, 20], [280, 30], [270, 390], [30, 380]], "#e9dcc0", 8);
  p.poly([[30, 250], [272, 255], [270, 390], [30, 380]], "#2f6a5a", 0);
  p.poly([[60, 60], [240, 64], [236, 200], [64, 196]], "#9fc4d6", 6);
};
/** glass shard 120 x 120 */
export const fxShard = (p: Pen) => p.poly([[20, 30], [100, 10], [80, 110]], "#cfe8f6", 5);
/** a small square plaster, 160 x 160 */
export const fxPlaster = (p: Pen) => {
  p.poly(rotPts([[20, 60], [140, 60], [140, 100], [20, 100]], 0.6, 80, 80), "#f0d2a8", 6);
  p.poly(rotPts([[20, 60], [140, 60], [140, 100], [20, 100]], -0.6, 80, 80), "#f0d2a8", 6);
};
/** 1950 press / passenger cast */
export const REPORTER = (v = 0): Outfit => ({
  jacket: ["#c9b48a", "#8a8070", "#5a6a7a", "#b0a080"][v % 4], pants: ["#4a4a52", "#3b3f52"][v % 2], boots: "#3a2a22",
  hat: "bowler", skin: SKINS[v % 4], moustache: v % 3 === 2 ? "#4a3426" : undefined, buttons: "#3a3a40",
});
export const DIRECTOR: Outfit = { jacket: "#b8323a", pants: "#2a2a34", boots: "#1e1a1c", hat: "tophat", moustache: "#2a201a", build: "stout", buttons: "#e8c45a", skin: SKINS[1] };
export const OFFICIAL: Outfit = { jacket: "#4a4f5c", pants: "#3a3e48", boots: "#1e1a1c", hat: "hair", hair: "#5a5048", buttons: "#2a2a30", skin: SKINS[0] };
export const folk1950 = (v = 0): Outfit => {
  const coats = ["#3f6fb5", "#8c3b4a", "#5d7a3a", "#b5653f", "#2f5f6a", "#7b5ac9"];
  const o: Outfit = { jacket: coats[v % 6], pants: "#3b3f52", boots: "#4a3426", skin: SKINS[v % 4] };
  if (v % 2) return { ...o, hat: "hair", hair: ["#3a2a20", "#6a4a2e", "#2a2020"][v % 3], dress: ["#d8a85a", "#4a5a7a", "#7a5a3a"][v % 3] };
  return { ...o, hat: v % 4 === 0 ? "bowler" : "cap", cap: "#4a4a52" };
};
