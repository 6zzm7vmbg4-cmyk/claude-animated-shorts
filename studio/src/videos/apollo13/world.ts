// Apollo 13 (April 1970) as one three.js scene with four sets, each its own group (only the shot's set is visible):
// SPACE (star field, Earth, Moon and the docked Apollo stack: service module with the sector-4 panel that blows off,
// command module cone, lunar module with gold-foil descent stage), the lunar-module CABIN (cutaway, painted panels,
// two triangular windows, the round LiOH socket, the CO2 warning lamp), MISSION CONTROL + the engineers' TABLE room,
// and the OCEAN (splashdown under three striped chutes). update(id, f, camera) poses everything for shot `id` at
// frame f (a pure function of id + f).
import * as THREE from "three";
import { Batch, boxGeo, V, lam, Kit } from "./build";
import { rep, ctex, waterNear, waterFar, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHOTS, camAt, V3, ShotDef, SM_R, SM_X0, SM_X1, CM_H, LM_X, BAY, EARTH, EARTH_R, MOON, MOON_R, C0, cab, SOCKET, LAMP,
  M0, ROWS, T0, O0, TB, capsuleY, lampAt, smooth, SID,
} from "./story";

// ---------------- assets ----------------
let kitP: Promise<Kit> | null = null;
export const loadKit = () => { if (!kitP) kitP = Promise.resolve({} as Kit); return kitP; };

// ---------------- painted textures ----------------
const TAU = Math.PI * 2;
const blobAt = (g: CanvasRenderingContext2D, r: () => number, x: number, y: number, R: number, col: string, n = 9) => {
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i <= n * 4; i++) {
    const a = (i / (n * 4)) * TAU, rr = R * (0.7 + 0.3 * Math.sin(a * 3 + x) + 0.15 * Math.sin(a * 7 + y));
    const px = x + rr * Math.cos(a) * 1.4, py = y + rr * Math.sin(a);
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.fill();
};
const earthTex = () => ctex("earth", 2048, 1024, (g, r) => {
  g.fillStyle = "#2f73c4"; g.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(20,70,150,${0.15 + r() * 0.15})`; g.beginPath(); g.ellipse(r() * 2048, r() * 1024, 80 + r() * 200, 40 + r() * 90, 0, 0, TAU); g.fill(); }
  const land: [number, number, number][] = [[400, 380, 120], [520, 520, 90], [470, 640, 70], [1050, 330, 140], [1150, 470, 110], [1100, 600, 80],
    [1500, 360, 150], [1650, 480, 100], [1700, 700, 70], [300, 250, 60], [900, 760, 60], [1850, 300, 70]];
  for (const [x, y, R] of land) { blobAt(g, r, x, y, R, "#5f9c4a"); blobAt(g, r, x + R * 0.2, y + R * 0.15, R * 0.55, "#b9a46a"); }
  g.fillStyle = "#f2f6fa"; g.fillRect(0, 0, 2048, 70); g.fillRect(0, 960, 2048, 64);
  g.strokeStyle = "rgba(255,255,255,0.92)"; g.lineCap = "round";
  for (let i = 0; i < 46; i++) { // cloud swirls
    const x = r() * 2048, y = 100 + r() * 820, l = 80 + r() * 220, a = (r() - 0.5) * 0.8;
    g.lineWidth = 10 + r() * 22; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5, y + l * a, x + l, y + 20 * (r() - 0.5)); g.stroke();
  }
});
const moonTex = () => ctex("moon", 2048, 1024, (g, r) => {
  g.fillStyle = "#c4c1b8"; g.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 12; i++) blobAt(g, r, r() * 2048, 200 + r() * 600, 70 + r() * 120, "#9b988f");
  for (let i = 0; i < 160; i++) {
    const x = r() * 2048, y = r() * 1024, R = 6 + r() ** 2 * 60;
    g.fillStyle = "rgba(120,116,108,0.55)"; g.beginPath(); g.ellipse(x, y, R * 1.3, R, 0, 0, TAU); g.fill();
    g.strokeStyle = "rgba(230,228,220,0.7)"; g.lineWidth = Math.max(2, R * 0.18); g.beginPath(); g.ellipse(x - R * 0.12, y - R * 0.12, R * 1.3, R, 0, Math.PI * 0.9, Math.PI * 1.9); g.stroke();
  }
});
/** service module skin: aluminium panels with radiator strips (u wraps around, v along the module) */
const smTex = () => ctex("smSkin", 1024, 512, (g, r) => {
  g.fillStyle = "#d3d7dc"; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 6; i++) { g.fillStyle = "#7c838c"; g.fillRect(i * (1024 / 6) - 2, 0, 5, 512); }
  for (const x0 of [60, 400, 740]) for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? "#f2f3f4" : "#9aa1aa"; g.fillRect(x0 + k * 14, 40, 14, 432); }
  g.fillStyle = "#8a9099"; g.fillRect(0, 20, 1024, 6); g.fillRect(0, 486, 1024, 6);
  for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.08})`; g.fillRect(r() * 1024, r() * 512, 40 + r() * 120, 6); }
});
const cmTex = () => ctex("cmSkin", 1024, 512, (g, r) => {
  g.fillStyle = "#e6e8eb"; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 12; i++) { g.fillStyle = "#b8bdc4"; g.fillRect(i * (1024 / 12), 0, 3, 512); }
  for (let k = 1; k < 4; k++) { g.fillStyle = "#b8bdc4"; g.fillRect(0, k * 128, 1024, 3); }
  g.fillStyle = "#1c2230"; for (const x of [430, 560]) g.fillRect(x, 300, 46, 40);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(160,150,140,${0.1 + r() * 0.1})`; g.fillRect(r() * 1024, r() * 512, 8 + r() * 30, 3); }
});
const goldTex = () => ctex("goldFoil", 512, 512, (g, r) => {
  g.fillStyle = "#d9a238"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 140; i++) {
    const x = r() * 512, y = r() * 512, s = 20 + r() * 60, c = r();
    g.fillStyle = c < 0.33 ? "#f2c35a" : c < 0.66 ? "#b77e22" : "#e7b44a";
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y + s * (r() - 0.3)); g.lineTo(x + s * (r() - 0.2), y + s); g.closePath(); g.fill();
  }
  g.strokeStyle = "rgba(90,50,10,0.5)"; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); }
});
const lmTex = () => ctex("lmAscent", 512, 512, (g, r) => {
  g.fillStyle = "#c7c8c2"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12; i++) { g.fillStyle = r() > 0.5 ? "#a9aba5" : "#d8d9d4"; g.fillRect(r() * 512, r() * 512, 60 + r() * 120, 50 + r() * 100); }
  g.strokeStyle = "#7f827c"; g.lineWidth = 4; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
  g.fillStyle = "#2a2c30"; g.fillRect(200, 210, 110, 70);
});
/** the lunar module front wall: two triangular windows onto black space, panels of switches and gauges (3.8 x 2.45 m) */
const lmFront = () => ctex("lmFront", 2048, 1320, (g, r) => {
  g.fillStyle = "#8f959b"; g.fillRect(0, 0, 2048, 1320);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.05})`; g.fillRect(r() * 2048, r() * 1320, 60 + r() * 200, 30 + r() * 100); }
  const win = (pts: [number, number][]) => {
    g.fillStyle = "#3b4048"; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
    const inset = pts.map(([x, y]) => [x + (pts.reduce((s, p) => s + p[0], 0) / 3 - x) * 0.14, y + (pts.reduce((s, p) => s + p[1], 0) / 3 - y) * 0.14] as [number, number]);
    g.fillStyle = "#05070f"; g.beginPath(); inset.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 70; i++) { g.fillStyle = "#ffffff"; g.globalAlpha = 0.4 + r() * 0.6; g.beginPath(); g.arc(inset[0][0] + (r() - 0.3) * 600, inset[0][1] + r() * 420, 1.5 + r() * 2.5, 0, TAU); g.fill(); }
    g.globalAlpha = 1; g.restore();
    g.strokeStyle = "#23262c"; g.lineWidth = 12; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
  };
  win([[150, 90], [760, 90], [250, 560]]); win([[1898, 90], [1288, 90], [1798, 560]]);
  const panel = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = "#3a3f46"; g.fillRect(x, y, w, h); g.strokeStyle = "#1f2227"; g.lineWidth = 8; g.strokeRect(x, y, w, h);
    for (let yy = y + 40; yy < y + h - 30; yy += 70) for (let xx = x + 40; xx < x + w - 30; xx += 60) {
      if (r() < 0.25) { g.fillStyle = "#e8e6de"; g.beginPath(); g.arc(xx, yy, 22, 0, TAU); g.fill(); g.strokeStyle = "#1f2227"; g.lineWidth = 4; g.stroke(); g.strokeStyle = "#d8343a"; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 14 * Math.cos(r() * 6), yy + 14 * Math.sin(r() * 6)); g.stroke(); }
      else { g.fillStyle = "#e8e6de"; g.fillRect(xx - 5, yy - 16, 10, 22); g.fillStyle = "#1f2227"; g.beginPath(); g.arc(xx, yy + 10, 9, 0, TAU); g.fill(); }
    }
  };
  panel(820, 80, 410, 520); panel(120, 680, 520, 560); panel(760, 680, 530, 560); panel(1410, 680, 520, 560); panel(1300, 600, 120, 40);
  g.fillStyle = "#1f2227"; g.fillRect(860, 1100, 330, 90); g.fillStyle = "#7af0a0"; g.font = "bold 70px monospace"; g.fillText("0 4 1 2", 880, 1170);
});
const lmSide = (key: string) => ctex(key, 1024, 1024, (g, r) => {
  g.fillStyle = "#8a9096"; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.05})`; g.fillRect(r() * 1024, r() * 1024, 60 + r() * 160, 30 + r() * 80); }
  for (let k = 0; k < 4; k++) { const y = 150 + k * 210; g.fillStyle = "#3a3f46"; g.fillRect(60 + (k % 2) * 300, y, 520, 150); g.strokeStyle = "#1f2227"; g.lineWidth = 7; g.strokeRect(60 + (k % 2) * 300, y, 520, 150);
    for (let x = 100 + (k % 2) * 300; x < 560 + (k % 2) * 300; x += 56) { g.fillStyle = "#e8e6de"; g.fillRect(x - 5, y + 40, 10, 24); g.fillStyle = "#1f2227"; g.beginPath(); g.arc(x, y + 100, 9, 0, TAU); g.fill(); } }
  g.strokeStyle = "#5c6168"; g.lineWidth = 26; g.beginPath(); g.moveTo(0, 90); g.lineTo(1024, 90); g.stroke(); g.beginPath(); g.moveTo(940, 0); g.lineTo(940, 1024); g.stroke();
});
const plateTex = (key: string, base: string, line: string, n = 4) => ctex(key, 512, 512, (g, r) => {
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 24; i++) { g.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.04})`; g.fillRect(r() * 512, r() * 512, 40 + r() * 140, 20 + r() * 80); }
  g.strokeStyle = line; g.lineWidth = 6; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo((i * 512) / n, 0); g.lineTo((i * 512) / n, 512); g.stroke(); g.beginPath(); g.moveTo(0, (i * 512) / n); g.lineTo(512, (i * 512) / n); g.stroke(); }
});
/** console back + top: grey-green with rows of small lit buttons */
const consoleTex = () => ctex("console", 1024, 256, (g, r) => {
  g.fillStyle = "#8a9a92"; g.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 8; i++) { g.fillStyle = "#6e7c76"; g.fillRect(i * 128, 0, 4, 256); }
  for (let i = 0; i < 60; i++) { g.fillStyle = ["#f2e6a0", "#9ad8a8", "#f0a080", "#e8e6de"][Math.floor(r() * 4)]; g.fillRect(20 + r() * 980, 30 + r() * 80, 18, 10); }
  g.fillStyle = "#5e6a66"; g.fillRect(0, 150, 1024, 106);
});
/** Mission Control's front wall: big projection screens (world map with the ground track, Earth-Moon path) */
const mcFrontTex = () => ctex("mcFront", 2048, 512, (g, r) => {
  g.fillStyle = "#2c3038"; g.fillRect(0, 0, 2048, 512);
  const scr = (x: number, w: number, draw: () => void) => { g.fillStyle = "#123049"; g.fillRect(x, 60, w, 380); g.save(); g.beginPath(); g.rect(x, 60, w, 380); g.clip(); draw(); g.restore(); g.strokeStyle = "#11141a"; g.lineWidth = 14; g.strokeRect(x, 60, w, 380); };
  scr(80, 560, () => { g.fillStyle = "#1d4a6a"; for (let i = 0; i < 6; i++) blobAt(g, r, 120 + r() * 480, 120 + r() * 260, 30 + r() * 40, "#2f7a5a"); g.strokeStyle = "#f2e070"; g.lineWidth = 6; g.beginPath(); for (let x = 0; x <= 560; x += 10) { const y = 250 + 110 * Math.sin(x / 90); if (x) g.lineTo(80 + x, y); else g.moveTo(80, y); } g.stroke(); });
  scr(720, 620, () => { g.fillStyle = "#3d7cc8"; g.beginPath(); g.arc(840, 250, 40, 0, TAU); g.fill(); g.fillStyle = "#c4c1b8"; g.beginPath(); g.arc(1240, 250, 26, 0, TAU); g.fill(); g.strokeStyle = "#f2e070"; g.lineWidth = 6; g.beginPath(); g.moveTo(870, 230); g.bezierCurveTo(1050, 120, 1300, 150, 1270, 250); g.bezierCurveTo(1250, 340, 1050, 380, 870, 270); g.stroke(); });
  scr(1420, 560, () => { g.fillStyle = "#9ad8a8"; g.font = "bold 64px monospace"; for (let k = 0; k < 4; k++) g.fillText(["GET 055:55", "O2 TK 2  0", "O2 TK 1 ↓", "FC 1  OFF"][k], 1460, 150 + k * 80); });
});
const chalkTex = () => ctex("chalk", 1024, 512, (g, r) => {
  g.fillStyle = "#2f4a3c"; g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = "rgba(240,240,230,0.85)"; g.lineWidth = 6;
  g.strokeRect(120, 120, 180, 180); g.beginPath(); g.arc(560, 210, 90, 0, TAU); g.stroke();
  g.beginPath(); g.moveTo(320, 210); g.lineTo(450, 210); g.stroke(); g.beginPath(); g.moveTo(430, 190); g.lineTo(452, 210); g.lineTo(430, 230); g.stroke();
  g.font = "bold 54px sans-serif"; g.fillStyle = "rgba(240,240,230,0.85)"; g.fillText("?", 760, 240); g.fillText("CM", 170, 370); g.fillText("LM", 520, 370);
  for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(700 + r() * 200, 330 + i * 18); g.lineTo(760 + r() * 200, 330 + i * 18); g.stroke(); }
});
const chuteTex = () => ctex("chute", 1024, 256, (g) => {
  for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? "#f4f1e8" : "#e9662c"; g.fillRect(i * 64, 0, 64, 256); }
  g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(0, 200, 1024, 56);
});
const haloTex = () => ctex("halo", 256, 256, (g) => {
  const gr = g.createRadialGradient(128, 128, 88, 128, 128, 128);
  gr.addColorStop(0, "rgba(140,190,255,0.85)"); gr.addColorStop(1, "rgba(140,190,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
});

const quadUp = (x0: number, x1: number, z0: number, z1: number, u: number, v: number, y = 0) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
};
/** a wall quad facing direction n (axis "x+" / "x-" / "z+" / "z-") */
const wall = (n: "x+" | "x-" | "z+" | "z-", c: number, a0: number, a1: number, y0: number, y1: number, u = 1, v = 1) => {
  const p = n === "z+" ? [V(a0, y0, c), V(a1, y0, c), V(a1, y1, c), V(a0, y1, c)]
    : n === "z-" ? [V(a1, y0, c), V(a0, y0, c), V(a0, y1, c), V(a1, y1, c)]
    : n === "x+" ? [V(c, y0, a1), V(c, y0, a0), V(c, y1, a0), V(c, y1, a1)]
    : [V(c, y0, a0), V(c, y0, a1), V(c, y1, a1), V(c, y1, a0)];
  const g = new THREE.BufferGeometry();
  const nn = n === "z+" ? [0, 0, 1] : n === "z-" ? [0, 0, -1] : n === "x+" ? [1, 0, 0] : [-1, 0, 0];
  g.setAttribute("position", new THREE.Float32BufferAttribute([p[0], p[1], p[2], p[0], p[2], p[3]].flatMap((q) => [q.x, q.y, q.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(Array(6).fill(nn).flat(), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
};

export class World {
  root = new THREE.Group();
  underFlood = false;
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private WU: Record<string, THREE.IUniform>;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: THREE.Texture[];
  private clouds: THREE.Mesh[] = [];
  private sets: Record<string, THREE.Group> = {};
  private stars: THREE.Points; private starMat: THREE.PointsMaterial;
  private halo: THREE.Sprite;
  private panel = new THREE.Group(); private bayInside = new THREE.Group();
  private lamp: THREE.Mesh; private lampMat: THREE.MeshBasicMaterial;
  private capsule = new THREE.Group(); private chutes: THREE.Group[] = []; private lines: THREE.LineSegments;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(_kit: Kit) {
    const R = this.root;
    for (const k of ["space", "cabin", "control", "table", "ocean"]) { this.sets[k] = new THREE.Group(); R.add(this.sets[k]); }
    // ---- sky + light ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    R.add(this.hemi, this.sun, this.sun.target);

    // ================= SPACE =================
    const S = this.sets.space;
    { // stars: points on a sphere around the lens (moved with the camera), fixed pixel size scaled to the output
      const n = 2600, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
      let s = 7;
      const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
      for (let i = 0; i < n; i++) {
        const u = rnd() * 2 - 1, a = rnd() * TAU, r = Math.sqrt(1 - u * u);
        pos.set([1300 * r * Math.cos(a), 1300 * u, 1300 * r * Math.sin(a)], i * 3);
        const b = 0.35 + rnd() ** 3 * 1.6, w = rnd();
        col.set([b * (w > 0.8 ? 1.0 : 0.85), b * 0.92, b * (w < 0.2 ? 0.75 : 1.05)], i * 3);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      this.starMat = new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false });
      this.stars = new THREE.Points(g, this.starMat);
      this.stars.frustumCulled = false; this.stars.renderOrder = -0.8; this.stars.layers.set(NOINK);
      this.stars.onBeforeRender = (r) => { const rt = r.getRenderTarget(); this.starMat.size = 2.6 * ((rt ? rt.height : r.domElement.height) / 1920); };
      R.add(this.stars);
    }
    const earth = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 64, 32), lam("earth", () => ({ map: earthTex() })));
    earth.position.set(...EARTH); earth.rotation.set(0.35, 2.2, 0.2); S.add(earth);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1.1, 1.1, 1.2), fog: false, depthWrite: false, transparent: true }));
    this.halo.position.set(...EARTH); this.halo.scale.setScalar(EARTH_R * 2 * 1.16); this.halo.layers.set(NOINK); this.halo.renderOrder = -0.6; S.add(this.halo);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 64, 32), lam("moon", () => ({ map: moonTex() })));
    moon.position.set(...MOON); moon.rotation.set(0.1, 0.8, 0); S.add(moon);
    // the stack: build along local +y, then turn the group so local +y = world +x
    const stack = new THREE.Group(); stack.rotation.z = -Math.PI / 2; S.add(stack);
    const Y = (x: number) => x; // stack x -> local y
    const smM = lam("sm", () => ({ map: smTex(), side: THREE.DoubleSide }));
    const smLen = SM_X1 - SM_X0, smMid = (SM_X0 + SM_X1) / 2, HALF = 0.55;
    const smBody = new THREE.Mesh(new THREE.CylinderGeometry(SM_R, SM_R, smLen, 48, 1, true, HALF, TAU - 2 * HALF), smM);
    smBody.position.y = Y(smMid); stack.add(smBody);
    const panelM = lam("smPanel", () => ({ map: rep(smTex(), 0.18, 1), side: THREE.DoubleSide }));
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(SM_R + 0.015, SM_R + 0.015, smLen, 12, 1, true, -HALF, 2 * HALF), panelM);
    this.panel.add(pan); this.panel.position.y = Y(smMid); stack.add(this.panel);
    { // the bay behind the panel: dark interior, shelves, the two oxygen tanks (one blackened)
      const dark = lam("bayDark", () => ({ color: "#3a3640", side: THREE.DoubleSide }));
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(SM_R * 0.6, SM_R * 0.6, smLen, 16, 1, true, -HALF - 0.3, 2 * HALF + 0.6), dark);
      this.bayInside.add(inner);
      for (const dx of [-HALF, HALF]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.06, smLen, SM_R * 0.42), dark); w.position.set(Math.sin(dx) * SM_R * 0.8, 0, Math.cos(dx) * SM_R * 0.8); w.rotation.y = dx; this.bayInside.add(w); }
      const tankOk = lam("o2tank", () => ({ color: "#d9dcdf" })), tankBad = lam("o2burnt", () => ({ color: "#4a4040" }));
      const t1 = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), tankOk); t1.position.set(0, -1.4, SM_R * 0.92); this.bayInside.add(t1);
      const t2 = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), tankBad); t2.position.set(0, 0.2, SM_R * 0.92); this.bayInside.add(t2);
      for (const yy of [-2.8, -0.6, 1.4]) { const sh = new THREE.Mesh(new THREE.BoxGeometry(SM_R * 0.9, 0.05, SM_R * 0.5), dark); sh.position.set(0, yy, SM_R * 0.72); this.bayInside.add(sh); }
      this.bayInside.position.y = Y(smMid); stack.add(this.bayInside);
    }
    const capM = lam("smCap", () => ({ color: "#bfc4ca" }));
    for (const yy of [SM_X0, SM_X1]) { const c = new THREE.Mesh(new THREE.CircleGeometry(SM_R, 48), capM); c.rotation.x = yy === SM_X0 ? Math.PI / 2 : -Math.PI / 2; c.position.y = Y(yy); stack.add(c); }
    { // engine bell
      const pts: THREE.Vector2[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.55 + 0.75 * t ** 1.6, -t * 2.3)); }
      const bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), lam("bell", () => ({ color: "#4a4c52", side: THREE.DoubleSide })));
      bell.position.y = Y(SM_X0); stack.add(bell);
    }
    { // command module: truncated cone + docking probe
      const cm = new THREE.Mesh(new THREE.CylinderGeometry(0.42, SM_R - 0.02, CM_H, 48, 1, false), lam("cm", () => ({ map: cmTex() })));
      cm.position.y = Y(CM_H / 2); stack.add(cm);
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(SM_R, SM_R, 0.14, 48), lam("shieldRim", () => ({ color: "#8a6a4a" }))); shield.position.y = Y(0.05); stack.add(shield);
      const tun = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, LM_X - CM_H, 24), lam("tunnel", () => ({ color: "#9a9ea4" }))); tun.position.y = Y((CM_H + LM_X) / 2); stack.add(tun);
    }
    { // lunar module: ascent stage (faceted cabin), gold descent stage (octagon), four legs
      const lmM = lam("lm", () => ({ map: lmTex() })), gold = lam("gold", () => ({ map: goldTex() })), dk = lam("lmDark", () => ({ color: "#2e3036" }));
      const asc = new THREE.Group(); asc.position.y = Y(LM_X); stack.add(asc);
      const cabin = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 2.6, 10), lmM); cabin.rotation.x = Math.PI / 2; cabin.position.set(0.3, 1.25, 0); asc.add(cabin);
      const front = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.0, 2.0), lmM); front.position.set(-0.7, 1.4, 0); asc.add(front);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 1.2), dk); win.position.set(-1.66, 1.75, 0); asc.add(win);
      const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 16), lmM); hatch.position.set(0.2, 0.05, 0); asc.add(hatch);
      for (const s of [-1, 1]) { const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.2, 12), lmM); tank.position.set(0.9, 1.6, s * 1.35); asc.add(tank); }
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), dk); ant.position.set(1.1, 2.4, 0.5); asc.add(ant);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8, 0, TAU, 0, 1.0), lam("dish", () => ({ color: "#e6e2d8", side: THREE.DoubleSide }))); dish.position.set(1.1, 2.72, 0.5); asc.add(dish);
      const des = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 1.8, 8), gold); des.position.y = Y(LM_X + 2.7 + 0.9); des.rotation.y = Math.PI / 8; stack.add(des);
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2, top = V(Math.sin(a) * 2.0, Y(LM_X + 3.0), Math.cos(a) * 2.0), foot = V(Math.sin(a) * 4.1, Y(LM_X + 6.7), Math.cos(a) * 4.1);
        const leg = beamMesh(top, foot, 0.14, gold); stack.add(leg);
        const strut = beamMesh(V(Math.sin(a) * 2.0, Y(LM_X + 4.4), Math.cos(a) * 2.0), foot.clone().lerp(top, 0.3), 0.07, dk); stack.add(strut);
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.16, 16), lam("pad", () => ({ color: "#b8a070" }))); pad.position.copy(foot).add(V(0, 0.12, 0)); stack.add(pad);
      }
    }
    stack.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });

    // ================= CABIN =================
    const Cb = this.sets.cabin, cb = new Batch();
    const X0 = C0[0], Z0 = C0[2];
    const front = lam("lmFront", () => ({ map: lmFront() })), sideL = lam("lmSideL", () => ({ map: lmSide("lmSideL") })), sideR = lam("lmSideR", () => ({ map: lmSide("lmSideR") }));
    const floorM = lam("lmFloor", () => ({ map: plateTex("lmFloor", "#6f747a", "#4c5056") })), ceil = lam("lmCeil", () => ({ map: plateTex("lmCeil", "#7a8086", "#555a60", 3) }));
    const WD = 2.45;
    cb.add(wall("z+", Z0 - 1.4, X0 - 1.9, X0 + 1.9, 0, WD), front);
    cb.add(wall("x+", X0 - 1.9, Z0 - 1.4, Z0 + 5, 0, WD, 2.5, 1), sideL);
    cb.add(wall("x-", X0 + 1.9, Z0 - 1.4, Z0 + 5, 0, WD, 2.5, 1), sideR);
    cb.add(quadUp(X0 - 1.9, X0 + 1.9, Z0 - 1.4, Z0 + 5, 3, 5), floorM);
    { const g = quadUp(X0 - 1.9, X0 + 1.9, Z0 - 1.4, Z0 + 5, 3, 5, WD); g.rotateX(Math.PI); g.translate(0, 2 * WD, 2 * Z0 + 3.6); cb.add(g, ceil); }
    // centre console / engine cover in front of the crew
    cb.add(boxGeo(V(X0 - 0.45, 0, Z0 - 1.4), V(X0 + 0.45, 0.95, Z0 - 0.85)), lam("lmConsole", () => ({ map: plateTex("lmConsole", "#5c6168", "#3c4046", 2) })));
    cb.add(boxGeo(V(X0 - 0.5, 0, Z0 + 0.2), V(X0 + 0.5, 0.42, Z0 + 1.0)), lam("engCover", () => ({ color: "#9aa0a6" })));
    cb.build(Cb, false);
    { // the round LiOH socket on the right wall: a grey plate, a ring, a dark round hole
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.62), lam("ecsPlate", () => ({ color: "#b5bac0" })));
      plate.position.set(SOCKET[0] - 0.01, SOCKET[1], SOCKET[2]); Cb.add(plate);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 12, 40), lam("ring", () => ({ color: "#d8dce0" })));
      ring.rotation.y = Math.PI / 2; ring.position.set(SOCKET[0] - 0.05, SOCKET[1], SOCKET[2]); Cb.add(ring);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.16, 40), new THREE.MeshBasicMaterial({ color: "#14161a" }));
      hole.rotation.y = -Math.PI / 2; hole.position.set(SOCKET[0] - 0.045, SOCKET[1], SOCKET[2]); Cb.add(hole);
      for (const dy of [-0.24, 0.24]) for (const dz of [-0.24, 0.24]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), lam("bolt", () => ({ color: "#6a6e74" }))); b.position.set(SOCKET[0] - 0.04, SOCKET[1] + dy, SOCKET[2] + dz); Cb.add(b); }
    }
    this.lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.15, 0.1), toneMapped: true });
    this.lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.05), this.lampMat); this.lamp.position.set(...LAMP); Cb.add(this.lamp);
    const lampRim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.03), lam("lampRim", () => ({ color: "#2a2d32" }))); lampRim.position.set(LAMP[0], LAMP[1], LAMP[2] - 0.02); Cb.add(lampRim);

    // ================= MISSION CONTROL =================
    const Mc = this.sets.control, mb = new Batch(), MX = M0[0], MZ = M0[2];
    const carpet = lam("carpet", () => ({ map: plateTex("carpet", "#3e4858", "#36404e", 8) })), tier = lam("tier", () => ({ color: "#4a5262" }));
    const cons = lam("console", () => ({ map: consoleTex() })), consTop = lam("consTop", () => ({ color: "#6e7c76" }));
    const mcWall = lam("mcWall", () => ({ map: plateTex("mcWall", "#8c7c68", "#7a6a58", 2) }));
    mb.add(quadUp(MX - 14, MX + 14, MZ - 9, MZ + 12, 6, 5), carpet);
    for (const r of ROWS) if (r.y > 0) mb.add(boxGeo(V(MX - 12, 0, MZ + r.z - 0.9), V(MX + 12, r.y, MZ + 12)), tier);
    for (const r of ROWS) {
      mb.add(boxGeo(V(MX - 9, r.y, MZ + r.z - 0.45), V(MX + 9, r.y + 0.78, MZ + r.z + 0.45), 2.25), cons);
      mb.add(boxGeo(V(MX - 9, r.y + 0.78, MZ + r.z - 0.45), V(MX + 9, r.y + 0.86, MZ + r.z + 0.1)), consTop);
    }
    mb.add(wall("z+", MZ - 9, MX - 14, MX + 14, 0, 7), lam("mcFront", () => ({ map: mcFrontTex() })));
    mb.add(wall("x-", MX + 14, MZ - 9, MZ + 12, 0, 7, 4, 1), mcWall);
    mb.add(wall("x+", MX - 14, MZ - 9, MZ + 12, 0, 7, 4, 1), mcWall);
    mb.add(wall("z-", MZ + 12, MX - 14, MX + 14, 0, 7, 4, 1), mcWall);
    mb.build(Mc, false);
    for (const r of ROWS) for (let x = -7.5; x <= 7.5; x += 1.5) { // little glowing screens on the console tops (seen from behind the rows)
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.95, 0.7) }));
      sc.scale.setScalar(0.7); sc.position.set(MX + x, r.y + 0.98, MZ + r.z + 0.02); sc.rotation.x = -0.35; sc.rotation.y = Math.PI; Mc.add(sc);
      const bx = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.26), lam("crt", () => ({ color: "#5e6a66" }))); bx.position.set(MX + x, r.y + 0.98, MZ + r.z + 0.17); bx.rotation.x = -0.35; Mc.add(bx);
    }

    // ================= ENGINEERS' TABLE =================
    const Tb = this.sets.table, tb = new Batch(), TX = T0[0], TZ = T0[2];
    tb.add(quadUp(TX - 8, TX + 8, TZ - 3, TZ + 8, 4, 3), lam("tFloor", () => ({ map: plateTex("tFloor", "#9a8f7a", "#887e6a", 6) })));
    tb.add(wall("z+", TZ - 3, TX - 8, TX + 8, 0, 4, 4, 1), lam("tWall", () => ({ map: plateTex("tWall", "#c8cdb6", "#b4b9a2", 4) })));
    tb.add(wall("z+", TZ - 2.97, TX - 1.6, TX + 1.6, 1.1, 2.7), lam("chalk", () => ({ map: chalkTex() })));
    const wood = lam("tTable", () => ({ color: "#8a6a48" }));
    tb.add(boxGeo(V(TX - 1.3, 0.74, TZ - 0.55), V(TX + 1.3, 0.8, TZ + 0.55)), wood);
    for (const [dx, dz] of [[-1.2, -0.45], [1.2, -0.45], [-1.2, 0.45], [1.2, 0.45]]) tb.add(boxGeo(V(TX + dx - 0.04, 0, TZ + dz - 0.04), V(TX + dx + 0.04, 0.74, TZ + dz + 0.04)), wood);
    tb.build(Tb, false);
    { const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 32), lam("clock", () => ({ color: "#f4f1e6" }))); clock.rotation.x = Math.PI / 2; clock.position.set(TX + 2.4, 2.6, TZ - 2.95); Tb.add(clock); }

    // ================= OCEAN =================
    const Oc = this.sets.ocean;
    const wNear = waterNear(), wFar = waterFar();
    for (const t of [wNear, wFar]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.WU = {
      wNearC: { value: new THREE.Color() }, wMidC: { value: new THREE.Color() }, wFarC: { value: new THREE.Color() },
      wCrest: { value: new THREE.Color() }, wTrough: { value: new THREE.Color() }, wGlint: { value: new THREE.Color() },
      wShade: { value: new THREE.Vector3(0.5, 0.56, 0.72) }, wNearTex: { value: wNear }, wFarTex: { value: wFar }, wTime: { value: 0 },
    };
    const waterM = new THREE.MeshLambertMaterial({ color: 0xffffff });
    waterM.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.WU);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", WATER_DECL).replace("#include <map_fragment>", WATER_COL)
        .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.directDiffuse = diffuseColor.rgb * mix(wShade, vec3(1.0), sunVis);\n  reflectedLight.indirectDiffuse = vec3(0.0);");
    };
    waterM.customProgramCacheKey = () => "ocean1";
    const wm = new THREE.Mesh(quadUp(O0[0] - 1200, O0[0] + 1200, O0[2] - 1200, O0[2] + 1200, 1, 1, 0), waterM); wm.receiveShadow = true; Oc.add(wm);
    { // the capsule: command module cone, heat shield down
      const cm = new THREE.Mesh(new THREE.CylinderGeometry(0.42, SM_R - 0.02, CM_H, 48), lam("cmBurnt", () => ({ map: cmTex(), color: "#a39a8e" }))); cm.position.y = CM_H / 2 + 0.25; this.capsule.add(cm);
      const hs = new THREE.Mesh(new THREE.SphereGeometry(SM_R * 1.25, 32, 12, 0, TAU, Math.PI * 0.78, Math.PI * 0.22), lam("heat", () => ({ color: "#7a5a3c" }))); hs.position.y = 2.0; this.capsule.add(hs);
      this.capsule.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
      Oc.add(this.capsule);
      const chM = lam("chute", () => ({ map: chuteTex(), side: THREE.DoubleSide }));
      const lp: number[] = [];
      for (let k = 0; k < 3; k++) {
        const g = new THREE.Group(), a = (k / 3) * TAU + 0.4;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(6.5, 32, 12, 0, TAU, 0, Math.PI * 0.42), chM); dome.scale.y = 0.75; g.add(dome);
        g.position.set(Math.sin(a) * 5.2, 26, Math.cos(a) * 5.2); g.rotation.set(Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.22);
        g.traverse((o) => { o.castShadow = true; }); this.chutes.push(g); Oc.add(g);
        for (let j = 0; j < 8; j++) lp.push(0, 0, 0, 0, 0, 0);
      }
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(lp), 3));
      this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: "#3a3440" })); this.lines.frustumCulled = false; this.lines.layers.set(NOINK); Oc.add(this.lines);
      // recovery ship on the horizon
      const ship = new THREE.Group(), grey = lam("ship", () => ({ color: "#7d8590" }));
      const hull = new THREE.Mesh(new THREE.BoxGeometry(60, 6, 12), grey); hull.position.y = 3; ship.add(hull);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(62, 1, 14), lam("shipDeck", () => ({ color: "#5e646c" }))); deck.position.y = 6.5; ship.add(deck);
      const isl = new THREE.Mesh(new THREE.BoxGeometry(8, 9, 4), grey); isl.position.set(8, 11, 5); ship.add(isl);
      ship.position.set(O0[0] - 140, 0, O0[2] - 380); ship.rotation.y = 0.3; Oc.add(ship);
    }
    this.cloudMaps = [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3, d = 820 + (i % 3) * 80;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 170 + (i % 4) * 40;
      m.position.set(O0[0] + Math.cos(a) * d, 90 + (i % 4) * 40, O0[2] + Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); Oc.add(m);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(SUN_SHOT[s.set]?.az ?? L.az), el = THREE.MathUtils.degToRad(SUN_SHOT[s.set]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = s.place === "cabin" || s.place === "table" ? 0.05 : 0.2; cam.far = 2600; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    for (const k in this.sets) this.sets[k].visible = k === s.place;
    // ---- light rig ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    const Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 10, 60);
    this.sun.position.copy(focus).addScaledVector(sunDir, 260); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 560; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...K.bounce); TONE.uSat.value = K.sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const space = s.place === "space";
    this.stars.visible = space; this.stars.position.copy(cam.position);
    for (const m of this.clouds) m.lookAt(cam.position.x, m.position.y, cam.position.z);
    const W = this.WU, wc = K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t;
    // ---- the sector-4 panel: on before the blast, flying off in the bang shot, gone after ----
    if (space) {
      const after = s.set === "hide" || s.set === "record" || (s.set === "bang" && t >= TB);
      const sB = t - TB;
      if (s.set === "bang" && sB >= 0) {
        this.panel.visible = sB < 3.5;
        // stack-local axes: y = world x, z = world z (outward), -x = world up
        this.panel.position.set(-0.6 * sB, (SM_X0 + SM_X1) / 2 + 0.6 * sB, 4.2 * sB + 1.5 * sB * sB);
        this.panel.rotation.set(0.9 * sB, 0.4 * sB, 1.3 * sB);
      } else {
        this.panel.visible = !after; this.panel.position.set(0, (SM_X0 + SM_X1) / 2, 0); this.panel.rotation.set(0, 0, 0);
      }
      this.bayInside.visible = after;
    }
    // ---- the CO2 / master-alarm lamp ----
    const lv = lampAt(id, t), red = s.set === "problem";
    this.lampMat.color.setRGB(red ? 0.25 + 5.5 * lv : 0.25 + 4.5 * lv, red ? 0.05 + 0.3 * lv : 0.16 + 2.4 * lv, red ? 0.04 + 0.2 * lv : 0.05 + 0.4 * lv);
    // ---- splashdown: capsule under its chutes ----
    if (s.place === "ocean") {
      const y = capsuleY(t);
      this.capsule.position.set(O0[0], y, O0[2]); this.capsule.rotation.set(0.05 * Math.sin(t * 1.3), 0, 0.06 * Math.sin(t * 1.1));
      const lpos = this.lines.geometry.attributes.position.array as Float32Array;
      let li = 0;
      this.chutes.forEach((g, k) => {
        const a = (k / 3) * TAU + 0.4, after = Math.max(0, -y) > 0 ? 1 : 0;
        const drop = after ? Math.min(1, (t - (SHOTS[SID.splash - 1].a / FPS + 2.6)) / 1.5) : 0;
        g.position.set(O0[0] + Math.sin(a) * (5.2 + 6 * Math.max(0, drop)), y + 22 - 18 * Math.max(0, drop), O0[2] + Math.cos(a) * (5.2 + 6 * Math.max(0, drop)));
        g.rotation.set(Math.cos(a) * (0.22 + 1.2 * Math.max(0, drop)), 0, -Math.sin(a) * (0.22 + 1.2 * Math.max(0, drop)));
        for (let j = 0; j < 8; j++) {
          const b = (j / 8) * TAU, rr = 6.5 * Math.sin(Math.PI * 0.42);
          const p0 = V(Math.sin(b) * rr, 6.5 * 0.75 * Math.cos(Math.PI * 0.42), Math.cos(b) * rr).applyEuler(g.rotation).add(g.position);
          lpos.set([p0.x, p0.y, p0.z, O0[0], y + CM_H + 0.3, O0[2]], li); li += 6;
        }
      });
      this.lines.geometry.attributes.position.needsUpdate = true;
    }
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, kk] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, kk, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const fx = this.fx(fi++);
      fx.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      fx.use(!!p.soft);
      fx.mesh.visible = true;
      fx.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) fx.mesh.rotation.set(-Math.PI / 2 + (p.tiltX ?? 0), 0, p.rot ?? 0);
      else { fx.mesh.quaternion.copy(cam.quaternion); fx.mesh.rotateZ(p.rot ?? 0); }
      fx.mesh.scale.set(p.w, p.h, 1);
      fused.push(fx);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const fx of fused) fx.bind();
    return focus;
  }
}

/** per-set sun override (az from the lens axis, el) */
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  hook: { az: 125, el: 25 }, est: { az: 140, el: 28 }, bang: { az: 130, el: 30 }, hide: { az: 120, el: 24 }, record: { az: 150, el: 20 },
  sock: { az: 150, el: 40 }, problem: { az: 150, el: 40 }, cold: { az: 150, el: 40 }, breath: { az: 150, el: 40 }, spare: { az: 150, el: 40 },
  square: { az: 160, el: 35 }, build: { az: 150, el: 40 }, end: { az: 160, el: 35 },
  houston: { az: 140, el: 45 }, table: { az: 150, el: 45 }, splash: { az: 120, el: 35 },
};
const beamMesh = (a: THREE.Vector3, b: THREE.Vector3, th: number, m: THREE.Material) => {
  const g = new THREE.BoxGeometry(th, a.distanceTo(b), th);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(a.clone().add(b).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
};

const WATER_DECL = `#include <common>
varying vec3 vWP;
uniform vec3 wNearC, wMidC, wFarC, wCrest, wTrough, wGlint, wShade;
uniform sampler2D wNearTex, wFarTex;
uniform float wTime;`;
const WATER_COL = `
  vec3 wV = vWP - cameraPosition;
  float wd = length(wV);
  float wDep = asin(clamp(-wV.y / wd, 0.0, 1.0));
  float wf = 1.0 - smoothstep(0.0, 0.42, wDep);
  vec3 wc = mix(mix(wNearC, wMidC, smoothstep(0.0, 0.55, wf)), wFarC, smoothstep(0.55, 1.0, wf));
  vec2 wp = vWP.xz + vec2(0.15 * wTime, 0.05 * wTime);
  vec4 mk = mix(texture2D(wNearTex, wp / 8.0), texture2D(wFarTex, wp / 40.0 + 0.37), smoothstep(25.0, 90.0, wd));
  wc = mix(wc, wTrough, mk.g * 0.6);
  wc = mix(wc, wCrest, mk.r * 0.7);
  wc = mix(wc, wGlint, mk.b * (0.3 + 0.5 * wf));
  diffuseColor.rgb = wc;`;
export { SID };
