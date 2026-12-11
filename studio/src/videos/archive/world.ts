// Severinstrasse, Cologne, March 2009, as one three.js scene: sky, the old-town rows with the cathedral on the
// skyline, the railway pit in the street, the archive (three slabs) and the two houses next to it that drop into a
// funnel of rubble, the painted cut-away face for the underground beats, the archive stacks / restorers' workshop
// (an open-top interior set) and a beach with a sandcastle for the analogy. update(id, f, camera) poses everything
// for shot `id` at frame f (a pure function of id + f).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import {
  Batch, boxGeo, V, lam, Kit, Ray, quad, house, buildCologne, archFacade, archSide, panelWall, asphalt, barrierTex, shelfTex,
  flatBlock, clock1358,
} from "./build";
import { rep, ctex, stoneHD, beam, waterNear, waterFar, cloudHD, cobbleHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHOTS, camAt, V3, ShotDef, SID, ARCH, HOUSES, PIT, CRATER, XS, GW_Y, CLOCK, CRANE, FREEZER, INT, DESK, BEACH, WATER_Y,
  W as Wd, slabFall, houseFall, rubbleUp, rubbleH, sAt, seepAt, sandAt, voidStreet, voidArch, waveAt, castleDrop, smooth,
} from "./story";

// ---------------- assets ----------------
const KENNEY = ["plant_bushDetailed", "plant_bush", "lantern", "cart", "stall-red", "stall-green", "stall-bench"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

// ---------------- painted textures ----------------
const latticeTex = (col: string) => ctex("lattice" + col, 256, 256, (g) => {
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = col; g.lineWidth = 14;
  g.strokeRect(7, 7, 242, 242);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(256, 256); g.moveTo(256, 0); g.lineTo(0, 256); g.stroke();
});
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const rubbleTex = () => ctex("rubble", 512, 512, (g, r) => {
  g.fillStyle = "#b9ae9a"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) { // broken slabs and chunks
    const x = r() * 512, y = r() * 512, w = 12 + r() * 46, h = 8 + r() * 30, a = r() * 3;
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = ["#c9bfa8", "#a99e8a", "#d6ccb4", "#9a9080", "#8a7f70", "#c4785a"][Math.floor(r() * 6)];
    g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeStyle = "rgba(40,30,30,0.55)"; g.lineWidth = 2; g.strokeRect(-w / 2, -h / 2, w, h);
    g.restore();
  }
  for (let i = 0; i < 70; i++) { // paper
    const x = r() * 512, y = r() * 512;
    g.save(); g.translate(x, y); g.rotate(r() * 3);
    g.fillStyle = r() > 0.3 ? "#f6f1e4" : "#e8d9a8"; g.fillRect(-9, -6, 18, 12);
    g.restore();
  }
  g.strokeStyle = "#5a4a44"; g.lineWidth = 2;
  for (let i = 0; i < 26; i++) { g.beginPath(); const x = r() * 512, y = r() * 512; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 80, y + (r() - 0.5) * 80); g.stroke(); }
});
const earthTex = () => ctex("earthWall", 512, 512, (g, r) => {
  g.fillStyle = "#b08a5a"; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) { g.fillStyle = ["#a7804f", "#bb9663", "#9c7547", "#c2a06c"][(y / 64) % 4]; g.fillRect(0, y, 512, 40 + r() * 30); }
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${r() > 0.5 ? "90,70,50" : "230,210,170"},0.5)`; g.beginPath(); g.arc(r() * 512, r() * 512, 2 + r() * 5, 0, 6.3); g.fill(); }
});
const sandTex = () => ctex("beachSand", 512, 512, (g, r) => {
  g.fillStyle = "#e6c98e"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1400; i++) { g.fillStyle = r() > 0.5 ? "rgba(255,240,200,0.35)" : "rgba(170,130,80,0.25)"; g.fillRect(r() * 512, r() * 512, 2 + r() * 2, 2 + r() * 2); }
  for (let i = 0; i < 14; i++) { g.strokeStyle = "rgba(190,150,100,0.35)"; g.lineWidth = 3; g.beginPath(); const y = r() * 512; g.moveTo(0, y); g.bezierCurveTo(170, y + 20, 340, y - 20, 512, y + 6); g.stroke(); }
});
const foamTex = () => ctex("waveFoam", 64, 256, (g) => {
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.08, "#f4fbff"); gr.addColorStop(0.16, "#8fd0dc");
  gr.addColorStop(1, "#3f8fb0");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
});
const containerTex = (col: string) => ctex("container" + col, 256, 128, (g) => {
  g.fillStyle = col; g.fillRect(0, 0, 256, 128);
  g.fillStyle = "rgba(0,0,0,0.14)"; for (let x = 0; x < 256; x += 12) g.fillRect(x, 0, 5, 128);
  g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, 0, 256, 6); g.fillRect(0, 122, 256, 6);
});

// ---------------- the cut-away face (section set) ----------------
const SZ0 = -25, SZ1 = 35, SY0 = -40, SW = 3072, SH = 2048, SP = SW / (SZ1 - SZ0);
const sx = (z: number) => (z - SZ0) * SP, sy = (y: number) => -y * SP;
const INKC = "#241726";
type SecState = { seep: number; sand: number; vs: number; va: number; ph: number };
const drawSection = (g: CanvasRenderingContext2D, st: SecState) => {
  const R = (z0: number, y0: number, z1: number, y1: number, fill: string, ol = 0) => {
    g.fillStyle = fill; g.fillRect(sx(z0), sy(y1), (z1 - z0) * SP, (y1 - y0) * SP);
    if (ol) { g.lineWidth = ol; g.strokeStyle = INKC; g.strokeRect(sx(z0), sy(y1), (z1 - z0) * SP, (y1 - y0) * SP); }
  };
  // soil: Rhine sand and gravel in bands
  const bands: [number, string][] = [[0, "#8a6a4a"], [-1.8, "#c9a46a"], [-7, "#d4b27a"], [-13, "#bf975f"], [-19, "#cfae76"], [-25, "#b98f58"], [-32, "#c7a26b"]];
  bands.forEach(([y, c], i) => R(SZ0, i + 1 < bands.length ? bands[i + 1][0] : SY0, SZ1, y, c));
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 1400; i++) { // pebbles
    const z = SZ0 + rnd() * (SZ1 - SZ0), y = -2 - rnd() * 38, rr = 3 + rnd() * 9;
    g.fillStyle = rnd() > 0.5 ? "rgba(120,96,70,0.55)" : "rgba(240,222,186,0.55)"; g.beginPath(); g.ellipse(sx(z), sy(y), rr * 1.3, rr, rnd() * 3, 0, 6.3); g.fill();
  }
  // groundwater: blue wash below the water table, wavy top line
  g.fillStyle = "rgba(70,140,215,0.38)"; g.fillRect(0, sy(GW_Y), SW, SH - sy(GW_Y));
  g.strokeStyle = "#2f6fc0"; g.lineWidth = 9; g.beginPath();
  for (let z = SZ0; z <= SZ1; z += 0.25) { const y = GW_Y + 0.18 * Math.sin(z * 2.2); if (z === SZ0) g.moveTo(sx(z), sy(y)); else g.lineTo(sx(z), sy(y)); }
  g.stroke();
  g.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 40; i++) { const z = SZ0 + ((i * 7.3) % (SZ1 - SZ0)), y = GW_Y - 3 - ((i * 5.1) % 26); g.fillRect(sx(z), sy(y), 46, 6); g.fillRect(sx(z) + 10, sy(y) + 14, 46, 6); }
  // road surface and the archive's basement
  R(SZ0, -0.6, 8, 0, "#5e5c60", 6);
  R(8, -4.5, 24, 0, "#b5ad9c", 8);
  g.strokeStyle = "rgba(36,23,38,0.4)"; g.lineWidth = 4; for (let z = 10; z < 24; z += 3) { g.beginPath(); g.moveTo(sx(z), sy(0)); g.lineTo(sx(z), sy(-4.5)); g.stroke(); }
  R(24, -0.6, SZ1, 0, "#5e5c60", 6);
  // the pit: far wall, struts, floor
  R(PIT.z0, -PIT.d, PIT.z1, 0, "#9e988e");
  g.strokeStyle = "rgba(60,52,46,0.6)"; g.lineWidth = 5; for (let z = PIT.z0 + 1.2; z < PIT.z1; z += 1.4) { g.beginPath(); g.moveTo(sx(z), sy(0)); g.lineTo(sx(z), sy(-PIT.d)); g.stroke(); }
  for (const y of [-4, -11, -18]) { R(PIT.z0, y - 0.5, PIT.z1, y + 0.5, "#e0952a", 5); }
  R(PIT.z0, -PIT.d - 0.6, PIT.z1, -PIT.d, "#7a6a58", 5);
  // water on the pit floor and the sand pile it carries in
  if (st.seep > 0) {
    const wy = -PIT.d + 0.4 + 1.4 * st.seep;
    g.fillStyle = "rgba(70,140,215,0.75)"; g.fillRect(sx(PIT.z0), sy(wy), (PIT.z1 - PIT.z0) * SP, (wy + PIT.d) * SP);
  }
  if (st.sand > 0) {
    const h = 5.5 * st.sand;
    g.fillStyle = "#d8b070"; g.beginPath(); g.moveTo(sx(PIT.z1), sy(-PIT.d)); g.lineTo(sx(PIT.z1), sy(-PIT.d + h));
    g.quadraticCurveTo(sx(PIT.z1 - 2.5), sy(-PIT.d + h * 0.8), sx(PIT.z1 - 3 - 3.5 * st.sand), sy(-PIT.d)); g.closePath(); g.fill();
    g.lineWidth = 7; g.strokeStyle = INKC; g.stroke();
  }
  // the hollow washing out under the street, then under the archive
  const gz = PIT.z1 + PIT.wt / 2, gy = -28;
  const blob = (cz: number, cy: number, rz: number, ry: number) => { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, w = 1 + 0.08 * Math.sin(a * 5 + cz); const z = cz + rz * w * Math.cos(a), y = cy + ry * w * Math.sin(a); if (i) g.lineTo(sx(z), sy(y)); else g.moveTo(sx(z), sy(y)); } g.closePath(); };
  const hollows: [number, number, number, number][] = [];
  if (st.seep > 0.2) hollows.push([gz + 1.4, gy + 0.5, 1.6 * st.seep, 2.4 * st.seep]);
  if (st.vs > 0) hollows.push([gz + 1.6 + 1.4 * st.vs, gy + 4 + 8 * st.vs, 1.6 + 2.0 * st.vs, 3 + 8 * st.vs]);
  if (st.va > 0) hollows.push([9 + 5 * st.va, -16 + 3 * st.va, 3 + 6.5 * st.va, 4 + 6.5 * st.va], [gz + 3 + 3 * st.va, -20, 2 + 3 * st.va, 7]);
  if (hollows.length) {
    g.save();
    g.fillStyle = "#5a4232"; for (const h of hollows) { blob(...h); g.fill(); }
    g.lineWidth = 9; g.strokeStyle = INKC; for (const h of hollows) { blob(...h); g.stroke(); }
    g.fillStyle = "#4a3428"; for (const h of hollows) { blob(h[0], h[1], h[2] - 0.15, h[3] - 0.15); g.fill(); }
    g.fillStyle = "rgba(216,176,112,0.85)"; // grains trickling down inside
    for (let i = 0; i < 30 * hollows.length; i++) { const h = hollows[i % hollows.length], a = (i * 2.399) % 6.28, k = ((i * 0.37 + st.ph) % 1); g.fillRect(sx(h[0] + h[2] * 0.6 * Math.cos(a)) , sy(h[1] + h[3] * (0.7 - 1.4 * k)), 8, 8); }
    g.restore();
  }
  // diaphragm walls (deeper than the pit), with the flaw in the archive-side wall
  R(PIT.z0 - PIT.wt, -33, PIT.z0, 0, "#8f8b84", 8);
  R(PIT.z1, -26, PIT.z1 + PIT.wt, 0, "#8f8b84", 8);
  R(PIT.z1, -33, PIT.z1 + PIT.wt, -30, "#8f8b84", 8);
  g.fillStyle = "#1e1618"; g.beginPath(); // ragged hole
  [[PIT.z1, -26], [PIT.z1 + 0.5, -26.6], [PIT.z1 + PIT.wt, -26.2], [PIT.z1 + PIT.wt, -30], [PIT.z1 + 0.6, -29.4], [PIT.z1, -30]].forEach(([z, y], i) => (i ? g.lineTo(sx(z), sy(y)) : g.moveTo(sx(z), sy(y))));
  g.closePath(); g.fill(); g.lineWidth = 7; g.strokeStyle = INKC; g.stroke();
  // water and sand jetting through the gap into the pit
  if (st.seep > 0) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const k = (i / n + st.ph) % 1, z = PIT.z1 - 0.2 - 3.5 * k, y = -27.5 - 0.6 * Math.sin(i) - 5 * k * k;
      if (y < -PIT.d + 0.3) continue;
      g.fillStyle = i % 3 === 0 && st.sand > 0 ? "#d8b070" : "rgba(90,160,230,0.95)";
      g.beginPath(); g.ellipse(sx(z), sy(y), 22 * st.seep + 6, 12 * st.seep + 4, 0.4, 0, 6.3); g.fill();
    }
    // flow arrows through the soil toward the gap
    g.lineCap = "round"; g.lineJoin = "round";
    for (const [y0, z0, ze, ye] of [[-20, 15, 7.5, -24.5], [-28, 17, 8.5, -28.2], [-36, 14, 7.5, -32]] as const) {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push([z0 + (ze - z0) * u, y0 + (ye - y0) * u + 0.5 * Math.sin(u * 5)]); }
      const draw = (w: number, c: string, dash: boolean) => {
        g.setLineDash(dash ? [60, 40] : []); g.lineDashOffset = -st.ph * 400; g.lineWidth = w; g.strokeStyle = c; g.beginPath();
        pts.forEach(([z, y], i) => (i ? g.lineTo(sx(z), sy(y)) : g.moveTo(sx(z), sy(y)))); g.stroke();
      };
      g.globalAlpha = st.seep; draw(30, "#ffffff", true); draw(16, "#2f6fc0", true); g.setLineDash([]);
      const [ez, ey] = pts[pts.length - 1], [pz, py] = pts[pts.length - 3], a = Math.atan2(sy(ey) - sy(py), sx(ez) - sx(pz));
      g.fillStyle = "#2f6fc0"; g.strokeStyle = "#ffffff"; g.lineWidth = 8; g.beginPath();
      g.moveTo(sx(ez) + 40 * Math.cos(a), sy(ey) + 40 * Math.sin(a)); g.lineTo(sx(ez) + 40 * Math.cos(a + 2.4), sy(ey) + 40 * Math.sin(a + 2.4)); g.lineTo(sx(ez) + 40 * Math.cos(a - 2.4), sy(ey) + 40 * Math.sin(a - 2.4)); g.closePath(); g.stroke(); g.fill();
      g.globalAlpha = 1;
    }
  }
  // cracks in the basement once the ground under it has gone
  if (st.va > 0.5) { g.strokeStyle = INKC; g.lineWidth = 7; g.beginPath(); g.moveTo(sx(12), sy(0)); g.lineTo(sx(12.8), sy(-1.6)); g.lineTo(sx(12.2), sy(-2.8)); g.lineTo(sx(13.1), sy(-4.5)); g.moveTo(sx(17), sy(-4.5)); g.lineTo(sx(16.4), sy(-2.6)); g.stroke(); }
  // ground line
  g.fillStyle = INKC; g.fillRect(0, 0, SW, 10);
};

/** every lens position of the film looking at its subject (houses that block one are left out) */
const sightLines = (): Ray[] => {
  const out: Ray[] = [];
  for (const s of SHOTS) for (let f = s.a - 8; f < s.b + 8; f += 2) {
    const c = camAt(s.id, Math.max(0, f)), o = V(...c.pos), look = V(...c.look);
    const fw = look.clone().sub(o), len = fw.length();
    fw.normalize();
    const rt = fw.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fw);
    const ty = Math.tan((c.fov * Math.PI) / 360), tx = ty * (9 / 16);
    for (const [sx2, sy2] of [[0, 0], [-0.6, 0], [0.6, 0], [0, 0.6], [0, -0.4]])
      out.push({ o, d: fw.clone().addScaledVector(rt, sx2 * tx).addScaledVector(up, sy2 * ty), len, core: sx2 === 0 && sy2 === 0 });
  }
  return out;
};

const quadUp = (x0: number, x1: number, z0: number, z1: number, u: number, v: number, y = 0) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
};
const beamMesh = (a: THREE.Vector3, b: THREE.Vector3, th: number, m: THREE.Material) => {
  const g = new THREE.BoxGeometry(th, a.distanceTo(b), th);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(a.clone().add(b).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
};
const shadowAll = (o: THREE.Object3D) => o.traverse((c) => { c.castShadow = true; c.receiveShadow = true; });
/** an object rotating about a pivot: outer group at the pivot, content inside offset back */
const pivoted = (parent: THREE.Object3D, p: THREE.Vector3) => {
  const outer = new THREE.Group(), inner = new THREE.Group();
  outer.position.copy(p); inner.position.copy(p).multiplyScalar(-1); outer.add(inner); parent.add(outer);
  return { outer, inner, p };
};

// rubble grid
const RX0 = CRATER.x0, RX1 = PIT.x1, RZ0 = PIT.z0, RZ1 = CRATER.z1, RD = 0.5;
const RNX = Math.round((RX1 - RX0) / RD) + 1, RNZ = Math.round((RZ1 - RZ0) / RD) + 1;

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
  private sunDisc: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private nw = new THREE.Group(); // north-west house row (hidden for the cut-away)
  private slabs: { outer: THREE.Group; p: THREE.Vector3 }[] = [];
  private houses: { outer: THREE.Group; p: THREE.Vector3 }[] = [];
  private lip = new THREE.Group(); private northA = new THREE.Group(); private crater = new THREE.Group();
  private struts = new THREE.Group(); private rubble: THREE.Mesh; private pitWater: THREE.Mesh;
  private freezer = new THREE.Group();
  private section: THREE.Mesh; private secCv: HTMLCanvasElement; private secTex: THREE.CanvasTexture; private secKey = "";
  private castle = new THREE.Group(); private wave: THREE.Mesh; private wet: THREE.Mesh;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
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
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunDisc.renderOrder = -0.5; this.sunDisc.frustumCulled = false; this.sunDisc.layers.set(NOINK); R.add(this.sunDisc);
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    R.add(this.hemi, this.sun, this.sun.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    // ---- ground: road, sidewalks, yards; pit wall caps ----
    const b = new Batch();
    const road = lam("asphalt", () => ({ map: asphalt() })), walk = lam("walkHD", () => ({ map: stoneHD("walkHD", ["#cfc6b8", "#c6bcad", "#d6cdc0", "#bfb5a6"], "#9f9586") }));
    const yard = lam("yardHD", () => ({ map: cobbleHD(), color: "#cbbca6" })), cap = lam("wallCap", () => ({ color: "#c2bdb2" }));
    const P = PIT, wt = P.wt, C = CRATER;
    const rq = (x0: number, x1: number, z0: number, z1: number, m: THREE.Material, t = 4, y = 0, bb = b) => bb.add(quadUp(x0, x1, z0, z1, (x1 - x0) / t, (z1 - z0) / t, y), m);
    rq(-200, 200, -9.5, P.z0 - wt, road); rq(-200, P.x0 - wt, P.z0 - wt, P.z1 + wt, road); rq(P.x1 + wt, 200, P.z0 - wt, P.z1 + wt, road);
    rq(-200, C.x0, P.z1 + wt, 5, road); rq(C.x1, 200, P.z1 + wt, 5, road);
    rq(-200, 200, -12, -9.5, walk, 3, 0.1); rq(-200, C.x0, 5, 8, walk, 3, 0.1); rq(C.x1, 200, 5, 8, walk, 3, 0.1);
    rq(-200, C.x0, 8, 200, yard, 8, -0.02); rq(C.x1, 200, 8, 200, yard, 8, -0.02); rq(C.x0, C.x1, C.z1, 200, yard, 8, -0.02); rq(-200, 200, -200, -12, yard, 8, -0.02);
    // pit wall caps (the north cap in front of the archive belongs to the lip that falls)
    rq(P.x0 - wt, P.x1 + wt, P.z0 - wt, P.z0, cap, 2, 0.04); rq(P.x0 - wt, P.x0, P.z0, P.z1, cap, 2, 0.04); rq(P.x1, P.x1 + wt, P.z0, P.z1, cap, 2, 0.04);
    rq(C.x1, P.x1 + wt, P.z1, P.z1 + wt, cap, 2, 0.04);
    // ---- the pit: diaphragm walls (inner faces), floor; struts ----
    const pw = lam("panelWall", () => ({ map: panelWall() })), d = -P.d;
    b.add(quad(V(P.x0, d, P.z0), V(P.x1, d, P.z0), V(P.x1, 0, P.z0), V(P.x0, 0, P.z0), (P.x1 - P.x0) / 2.5, P.d / 5), pw); // south wall, facing +z
    b.add(quad(V(P.x1, d, P.z0), V(P.x1, d, P.z1), V(P.x1, 0, P.z1), V(P.x1, 0, P.z0), (P.z1 - P.z0) / 2.5, P.d / 5), pw); // east end
    b.add(quad(V(P.x0, d, P.z1), V(P.x0, d, P.z0), V(P.x0, 0, P.z0), V(P.x0, 0, P.z1), (P.z1 - P.z0) / 2.5, P.d / 5), pw); // west end
    b.add(quad(V(P.x1, d, P.z1), V(C.x1, d, P.z1), V(C.x1, 0, P.z1), V(P.x1, 0, P.z1), (P.x1 - C.x1) / 2.5, P.d / 5), pw); // north wall, east part
    b.add(quadUp(P.x0, P.x1, P.z0, P.z1, (P.x1 - P.x0) / 4, (P.z1 - P.z0) / 4, d), lam("pitFloor", () => ({ color: "#8a7a64" })));
    const nb = new Batch();
    nb.add(quad(V(C.x1, d, P.z1), V(P.x0, d, P.z1), V(P.x0, 0, P.z1), V(C.x1, 0, P.z1), (C.x1 - P.x0) / 2.5, P.d / 5), pw); // north wall in front of the archive
    nb.build(this.northA); R.add(this.northA);
    const steel = lam("strut", () => ({ color: "#e0952a" }));
    for (let x = P.x0 + 3; x < P.x1; x += 6) for (const y of [-3.5, -11]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, P.z1 - P.z0, 12).rotateX(Math.PI / 2), steel);
      m.position.set(x, y, (P.z0 + P.z1) / 2); m.userData.x = x; this.struts.add(m);
    }
    for (const y of [-3.5, -11]) for (const z of [P.z0 + 0.35, P.z1 - 0.35]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(P.x1 - P.x0, 0.7, 0.7), lam("waling", () => ({ color: "#c9572e" })));
      m.position.set((P.x0 + P.x1) / 2, y, z); this.struts.add(m);
    }
    shadowAll(this.struts); R.add(this.struts);
    // barrier fence along the south edge and the ends
    const bar = lam("barrier", () => ({ map: barrierTex(), side: THREE.DoubleSide })), post = lam("post", () => ({ color: "#d8d4cc" }));
    const fence = (bb: Batch, x0: number, z0: number, x1: number, z1: number) => {
      const L = Math.hypot(x1 - x0, z1 - z0);
      bb.add(quad(V(x0, 0.55, z0), V(x1, 0.55, z1), V(x1, 1.0, z1), V(x0, 1.0, z0), L / 2.5, 1), bar);
      for (let k = 0; k <= Math.ceil(L / 2.5); k++) { const u = Math.min(1, (k * 2.5) / L); bb.add(boxGeo(V(x0 + (x1 - x0) * u - 0.05, 0, z0 + (z1 - z0) * u - 0.05), V(x0 + (x1 - x0) * u + 0.05, 1.05, z0 + (z1 - z0) * u + 0.05)), post); }
    };
    fence(b, P.x0 - 0.6, P.z0 - wt - 0.3, P.x1 + 0.6, P.z0 - wt - 0.3);
    fence(b, P.x0 - wt - 0.3, P.z0 - wt, P.x0 - wt - 0.3, P.z1 + wt);
    fence(b, P.x1 + wt + 0.3, P.z0 - wt, P.x1 + wt + 0.3, P.z1 + wt);
    // ---- the lip in front of the archive (sidewalk + wall cap + fence), falls with it ----
    const lb = new Batch();
    rq(C.x0, C.x1, P.z1 + wt, 5, road, 4, 0, lb); rq(C.x0, C.x1, 5, 8, walk, 3, 0.1, lb); rq(P.x0 - wt, C.x1, P.z1, P.z1 + wt, cap, 2, 0.04, lb);
    fence(lb, P.x0 - 0.6, P.z1 + wt + 0.3, C.x1, P.z1 + wt + 0.3);
    lb.build(this.lip); R.add(this.lip);
    // ---- crane, site office, street clock ----
    const yl = lam("craneLattice", () => ({ map: latticeTex("#e8b81e"), alphaTest: 0.5, side: THREE.DoubleSide }));
    const [cx, , cz] = CRANE, MH = 44;
    for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]])
      b.add(quad(V(cx + ax, 0, cz + az), V(cx + bx, 0, cz + bz), V(cx + bx, MH, cz + bz), V(cx + ax, MH, cz + az), 1, MH / 2), yl);
    for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, 1, -1, 1]]) {
      b.add(quad(V(cx - 34, MH, cz + az * 0.75), V(cx + 12, MH, cz + az * 0.75), V(cx + 12, MH + 1.5, cz + az * 0.75), V(cx - 34, MH + 1.5, cz + az * 0.75), 46 / 1.5, 1), yl);
      void bx; void bz; void ax;
    }
    b.add(boxGeo(V(cx - 34, MH + 1.4, cz - 0.8), V(cx + 12, MH + 1.6, cz + 0.8)), lam("craneTop", () => ({ color: "#e8b81e" })));
    b.add(boxGeo(V(cx + 7, MH - 1.2, cz - 1.4), V(cx + 12, MH + 1.4, cz + 1.4)), lam("counterW", () => ({ color: "#8a8a8a" })));
    b.add(boxGeo(V(cx - 1.4, MH - 3, cz + 1.0), V(cx + 1.4, MH, cz + 3.0)), lam("craneCab", () => ({ color: "#e8b81e" })));
    b.add(new THREE.CylinderGeometry(0.04, 0.04, 30, 4).translate(cx - 22, MH - 15, cz), lam("cable", () => ({ color: "#2a2a2a" })));
    b.add(boxGeo(V(cx - 22.4, MH - 31, cz - 0.3), V(cx - 21.6, MH - 30, cz + 0.3)), lam("hookBlock", () => ({ color: "#e0952a" })));
    const ofc = lam("office", () => ({ map: containerTex("#3f6fb5") })), roofG = lam("contTop", () => ({ color: "#d8dde4" }));
    flatBlock(b, 58, -10.6, 6, 2.4, 2.6, ofc, ofc, roofG);
    flatBlock(b, 58, -10.6, 6, 2.4, 2.6, ofc, ofc, roofG, 0, 2.6);
    b.add(new THREE.CylinderGeometry(0.07, 0.09, CLOCK[1], 8).translate(CLOCK[0], CLOCK[1] / 2, CLOCK[2]), lam("clockPost", () => ({ color: "#3d414c" })));
    const ck = lam("clock1358", () => ({ map: clock1358() })), rim = lam("clockRim", () => ({ color: "#3d414c" }));
    b.add(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 32).rotateX(Math.PI / 2).translate(CLOCK[0], CLOCK[1], CLOCK[2]), rim);
    b.add(new THREE.CircleGeometry(0.44, 32).rotateY(Math.PI).translate(CLOCK[0], CLOCK[1], CLOCK[2] - 0.075), ck);
    b.add(new THREE.CircleGeometry(0.44, 32).translate(CLOCK[0], CLOCK[1], CLOCK[2] + 0.075), ck);
    // ---- interior set: the stacks + the workshop ----
    const [ix, , iz] = INT;
    rq(ix - 8, ix + 8, iz - 12, iz + 14, lam("lino", () => ({ color: "#b9c0c4" })), 2, 0.01);
    rq(-420, -200, -520, -200, lam("intGround", () => ({ color: "#a8a49a" })), 20, -0.03);
    const wallM = lam("intWall", () => ({ color: "#e8e2d4" }));
    b.add(boxGeo(V(ix - 8, 0, iz + 14), V(ix + 8, 4.2, iz + 14.3)), wallM);
    b.add(boxGeo(V(ix - 8.3, 0, iz - 12), V(ix - 8, 4.2, iz + 14.3)), wallM);
    b.add(boxGeo(V(ix + 8, 0, iz - 12), V(ix + 8.3, 3.0, iz + 14.3)), wallM);
    const sh = lam("shelf", () => ({ map: shelfTex() })), shTop = lam("shelfTop", () => ({ color: "#6a6e76" }));
    for (const rx of [-4.6, -1.5, 1.5]) {
      const x0 = ix + rx - 0.32, x1 = ix + rx + 0.32, z0 = iz - 10, z1 = iz + 7, hh = 2.5;
      b.add(quad(V(x0, 0, z0), V(x0, 0, z1), V(x0, hh, z1), V(x0, hh, z0), (z1 - z0) / 2, 1), sh);
      b.add(quad(V(x1, 0, z1), V(x1, 0, z0), V(x1, hh, z0), V(x1, hh, z1), (z1 - z0) / 2, 1), sh);
      b.add(boxGeo(V(x0, hh, z0), V(x1, hh + 0.06, z1)), shTop);
      b.add(boxGeo(V(x0, 0, z1), V(x1, hh, z1 + 0.05)), shTop);
      b.add(boxGeo(V(x0, 0, z0 - 0.05), V(x1, hh, z0)), shTop);
    }
    const wood = lam("deskWood", () => ({ map: beam(), color: "#d8c0a0" }));
    b.add(boxGeo(V(DESK[0] - 0.9, 0.86, DESK[2] - 0.55), V(DESK[0] + 0.9, 0.92, DESK[2] + 0.55)), lam("deskTop", () => ({ color: "#f2efe6" })));
    for (const [dx, dz] of [[-0.82, -0.47], [0.82, -0.47], [-0.82, 0.47], [0.82, 0.47]]) b.add(boxGeo(V(DESK[0] + dx - 0.03, 0, DESK[2] + dz - 0.03), V(DESK[0] + dx + 0.03, 0.86, DESK[2] + dz + 0.03)), wood);
    b.add(boxGeo(V(DESK[0] - 0.9, 0, DESK[2] + 2.2), V(DESK[0] + 0.9, 1.6, DESK[2] + 2.7)), lam("drawers", () => ({ color: "#9aa4ae" })));
    // ---- beach ----
    const [bx2, , bz2] = BEACH;
    rq(bx2 - 160, bx2 + 160, bz2 - 7, bz2 + 160, lam("sand", () => ({ map: sandTex() })), 3, 0);
    b.build(R);
    // the town
    buildCologne(R, kit, sightLines(), this.nw); R.add(this.nw);

    // ---- the archive: three slabs tipping about their front bottom edge ----
    const roofA = lam("archRoof", () => ({ color: "#9a948a" })), sideA = lam("archSide", () => ({ map: archSide() }));
    for (let k = 0; k < 3; k++) {
      const x0 = ARCH.x0 + k * 6, x1 = x0 + 6, z0 = ARCH.z0, z1 = ARCH.z1, h = ARCH.h;
      const pv = pivoted(R, V((x0 + x1) / 2, 0, z0)), ab = new Batch();
      const fr = lam("archFront" + k, () => ({ map: archFacade(k) }));
      ab.add(quad(V(x1, 0, z0), V(x0, 0, z0), V(x0, h, z0), V(x1, h, z0)), fr);
      ab.add(quad(V(x0, 0, z0), V(x0, 0, z1), V(x0, h, z1), V(x0, h, z0), (z1 - z0) / 10.7, h / 14), sideA);
      ab.add(quad(V(x1, 0, z1), V(x1, 0, z0), V(x1, h, z0), V(x1, h, z1), (z1 - z0) / 10.7, h / 14), sideA);
      ab.add(quad(V(x0, 0, z1), V(x1, 0, z1), V(x1, h, z1), V(x0, h, z1), 0.6, h / 14), sideA);
      ab.add(quad(V(x0, h, z1), V(x1, h, z1), V(x1, h, z0), V(x0, h, z0)), roofA);
      ab.add(boxGeo(V(x0, h, z0 - 0.15), V(x1, h + 0.7, z0 + 0.25)), lam("archParapet", () => ({ color: "#b8aa8e" })));
      ab.build(pv.inner);
      this.slabs.push(pv);
    }
    // ---- the two houses next to it, tipping toward the archive ----
    HOUSES.forEach((hs, i) => {
      const pv = pivoted(R, V(hs.x0, 0, ARCH.z0 + 6)), hb = new Batch();
      house(hb, (hs.x0 + hs.x1) / 2, ARCH.z0 + 6, Math.PI, hs.x1 - hs.x0, 12, hs.h, [5, 1][i], 0, true);
      hb.build(pv.inner);
      this.houses.push(pv);
    });
    // ---- crater walls + rubble funnel + standing groundwater (after the fall) ----
    const ew = lam("earthWall", () => ({ map: earthTex() })), cb = new Batch(), dd = -12;
    cb.add(quad(V(C.x0, dd, C.z1), V(C.x0, dd, P.z1), V(C.x0, 0, P.z1), V(C.x0, 0, C.z1), (C.z1 - P.z1) / 6, 2), ew); // west, facing +x
    cb.add(quad(V(C.x1, dd, P.z1), V(C.x1, dd, C.z1), V(C.x1, 0, C.z1), V(C.x1, 0, P.z1), (C.z1 - P.z1) / 6, 2), ew); // east
    cb.add(quad(V(C.x1, dd, C.z1), V(C.x0, dd, C.z1), V(C.x0, 0, C.z1), V(C.x1, 0, C.z1), (C.x1 - C.x0) / 6, 2), ew); // back
    cb.build(this.crater); R.add(this.crater);
    {
      const g = new THREE.BufferGeometry(), n = RNX * RNZ, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), idx: number[] = [];
      for (let j = 0; j < RNZ; j++) for (let i = 0; i < RNX; i++) {
        const k = j * RNX + i, x = RX0 + i * RD, z = RZ0 + j * RD, h = rubbleH(x, z);
        pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z; uv[k * 2] = x / 6; uv[k * 2 + 1] = z / 6;
        const sh2 = 0.82 + 0.18 * Math.max(0, Math.min(1, (h + 6) / 9)) + 0.06 * Math.sin(x * 2.1 + z * 1.7);
        col[k * 3] = sh2; col[k * 3 + 1] = sh2 * 0.98; col[k * 3 + 2] = sh2 * 0.95;
      }
      for (let j = 0; j < RNZ - 1; j++) for (let i = 0; i < RNX - 1; i++) { const a = j * RNX + i, c2 = a + 1, e = a + RNX, f2 = e + 1; idx.push(a, e, c2, c2, e, f2); }
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      g.setIndex(idx); g.computeVertexNormals();
      this.rubble = new THREE.Mesh(g, twoTone(new THREE.MeshLambertMaterial({ map: rep(rubbleTex(), 1, 1), vertexColors: true })));
      this.rubble.castShadow = true; this.rubble.receiveShadow = true; R.add(this.rubble);
    }
    this.pitWater = new THREE.Mesh(quadUp(P.x0, 8, P.z0, P.z1, 1, 1, WATER_Y), twoTone(new THREE.MeshPhongMaterial({ color: "#6f8a86", specular: "#b8d0d0", shininess: 60 }), 0.15));
    this.pitWater.receiveShadow = true; R.add(this.pitWater);
    // ---- the freezer container (after) ----
    {
      const fb = new Batch(), wm = lam("freezerSide", () => ({ map: containerTex("#eef2f6") })), [fx, , fz] = FREEZER;
      flatBlock(fb, fx, fz, 6, 2.4, 2.7, wm, wm, lam("contTop", () => ({ color: "#d8dde4" })));
      fb.add(quad(V(fx + 3.02, 0.1, fz - 1.1), V(fx + 3.02, 0.1, fz + 1.1), V(fx + 3.02, 2.6, fz + 1.1), V(fx + 3.02, 2.6, fz - 1.1)), lam("freezerIn", () => ({ color: "#3a4e72" })));
      for (const s2 of [-1, 1]) fb.add(boxGeo(V(fx + 3.0, 0.05, fz + s2 * 1.2 - 0.04 + (s2 < 0 ? -1.15 : 0)), V(fx + 3.06, 2.62, fz + s2 * 1.2 + 0.04 + (s2 > 0 ? 1.15 : 0))), wm);
      fb.build(this.freezer); R.add(this.freezer);
    }
    // ---- the cut-away face ----
    this.secCv = document.createElement("canvas"); this.secCv.width = SW; this.secCv.height = SH;
    this.secTex = new THREE.CanvasTexture(this.secCv); this.secTex.colorSpace = THREE.SRGBColorSpace; this.secTex.anisotropy = 8;
    const sg = new THREE.PlaneGeometry(SZ1 - SZ0, -SY0); // faces +z before rotation; turn it to face -x
    sg.rotateY(-Math.PI / 2); sg.translate(XS, SY0 / 2, (SZ0 + SZ1) / 2);
    this.section = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: this.secTex, fog: false }));
    this.section.layers.set(NOINK); R.add(this.section);
    // ---- the sandcastle, the wave, the sea ----
    {
      const sm = lam("castleSand", () => ({ map: rep(sandTex(), 0.2, 0.2), color: "#e8c890" })), cg = this.castle;
      const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, sm); m.position.set(x, y, z); cg.add(m); };
      add(new THREE.CylinderGeometry(0.36, 0.46, 0.14, 24), 0, 0.07, 0);
      add(new THREE.BoxGeometry(0.34, 0.3, 0.34), 0, 0.29, 0);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) add(new THREE.BoxGeometry(0.06, 0.06, 0.06), -0.14 + i * 0.093, 0.47, j ? 0.14 : -0.14);
      for (const [x, z] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) {
        add(new THREE.CylinderGeometry(0.075, 0.085, 0.38, 16), x, 0.33, z);
        add(new THREE.ConeGeometry(0.095, 0.16, 16), x, 0.6, z);
      }
      add(new THREE.BoxGeometry(0.1, 0.12, 0.02), 0, 0.2, 0.172);
      shadowAll(cg); cg.position.set(...BEACH); R.add(cg);
      this.wet = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#a8875a", transparent: true, opacity: 0.0, depthWrite: false }));
      this.wet.position.set(BEACH[0], 0.012, BEACH[2]); this.wet.receiveShadow = true; R.add(this.wet);
      // the swash: an opaque sheet of shallow water with a white foam lip at its front edge (v = 1 at the front)
      const wm = new THREE.MeshBasicMaterial({ map: foamTex(), color: new THREE.Color(0.85, 0.85, 0.85) }); // unlit: stays water-blue in the golden light
      const wg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI); // foam (canvas top) toward +z
      this.wave = new THREE.Mesh(wg, wm); this.wave.receiveShadow = true; this.wave.renderOrder = 1; R.add(this.wave);
    }
    // sea (shader from the harbour of the molasses short)
    const wNear = waterNear(), wFar = waterFar();
    for (const t of [wNear, wFar]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.WU = {
      wNearC: { value: new THREE.Color() }, wMidC: { value: new THREE.Color() }, wFarC: { value: new THREE.Color() },
      wCrest: { value: new THREE.Color() }, wTrough: { value: new THREE.Color() }, wGlint: { value: new THREE.Color() },
      wShade: { value: new THREE.Vector3(0.5, 0.56, 0.72) }, wNearTex: { value: wNear }, wFarTex: { value: wFar }, wTime: { value: 0 },
    };
    const waterM = new THREE.MeshLambertMaterial({ color: 0xffffff });
    waterM.onBeforeCompile = (sh2) => {
      Object.assign(sh2.uniforms, this.WU);
      sh2.vertexShader = sh2.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh2.fragmentShader = sh2.fragmentShader.replace("#include <common>", WATER_DECL).replace("#include <map_fragment>", WATER_COL)
        .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.directDiffuse = diffuseColor.rgb * mix(wShade, vec3(1.0), sunVis);\n  reflectedLight.indirectDiffuse = vec3(0.0);");
    };
    waterM.customProgramCacheKey = () => "sea1";
    const wmesh = new THREE.Mesh(quadUp(bx2 - 900, bx2 + 900, bz2 - 900, bz2 - 7, 1, 1, -0.12), waterM);
    wmesh.receiveShadow = true; R.add(wmesh);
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
    const t = f / FPS, s = SHOTS[id - 1], L = LIGHTS[s.light], sB = sAt(id, t);
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = s.set === "sand" ? 0.05 : 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    // ---- light rig ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 110);
    if (s.light === "golden" && s.set !== "sand") Rr = Math.max(Rr, 30);
    if (s.set === "sand") Rr = 4;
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
    this.sunDisc.visible = s.light === "golden" && s.set === "sand";
    if (this.sunDisc.visible) { this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900); this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7))); }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i]; m.lookAt(cam.position.x, m.position.y, cam.position.z);
      (m.material as THREE.MeshBasicMaterial).map = this.cloudMaps[s.light][i % 4];
    }
    const W = this.WU, wc = K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t;
    // ---- the street: before / falling / after ----
    const pre = s.site === "pre", after = s.site === "after", fallS = pre ? -1 : sB;
    this.nw.visible = s.set !== "section";
    this.slabs.forEach((sl, k) => {
      const [dr, tl] = after ? [30, 0.5] : pre ? [0, 0] : slabFall(fallS, k);
      sl.outer.position.set(sl.p.x, -dr, sl.p.z); sl.outer.rotation.set(-tl, 0, 0);
      sl.outer.visible = !after && dr < 22;
    });
    this.houses.forEach((hs, i) => {
      const [dr, tl] = after ? [30, 0.4] : pre ? [0, 0] : houseFall(fallS, i);
      hs.outer.position.set(hs.p.x, -dr, hs.p.z); hs.outer.rotation.set(0, 0, tl);
      hs.outer.visible = !after && dr < 18;
    });
    const gone = after || (!pre && fallS > 0.2);
    this.lip.visible = !gone;
    this.northA.visible = !(after || (!pre && fallS > 0.5));
    this.crater.visible = after || (!pre && fallS > 0);
    const ru = after ? 1 : pre ? 0 : rubbleUp(fallS);
    this.rubble.visible = ru > 0.001; this.rubble.position.y = -7 * (1 - ru);
    this.pitWater.visible = after;
    this.struts.children.forEach((m) => { m.visible = !(after && (m.userData.x === undefined || m.userData.x < 24)); });
    this.freezer.visible = after;
    // ---- the cut-away ----
    this.section.visible = s.set === "section";
    if (this.section.visible) {
      const q = (v: number) => Math.round(v * 40) / 40;
      const st: SecState = { seep: q(seepAt(t)), sand: q(sandAt(t)), vs: q(voidStreet(t)), va: q(voidArch(t)), ph: q((t * 0.8) % 1) };
      const key = JSON.stringify(st);
      if (key !== this.secKey) {
        const g = this.secCv.getContext("2d")!;
        g.clearRect(0, 0, SW, SH); drawSection(g, st); this.secTex.needsUpdate = true; this.secKey = key;
      }
    }
    // ---- the beach ----
    const wv = s.set === "sand" ? waveAt(t) : 0, drop = s.set === "sand" ? castleDrop(t) : 0;
    this.castle.position.set(BEACH[0], -0.03 * smooth(wv * 2 - 1) - 0.42 * drop, BEACH[2]);
    this.castle.rotation.set(0, 0.5, 0);
    const front = BEACH[2] - 7 + 8.2 * wv, back = BEACH[2] - 7.5;
    this.wave.visible = wv > 0.01;
    this.wave.position.set(BEACH[0], 0.012, (front + back) / 2); this.wave.scale.set(30, 1, Math.max(0.01, front - back));
    (this.wet.material as THREE.MeshLambertMaterial).opacity = s.set === "sand" ? 0.55 * smooth((t - (Wd(116) + 0.3)) / 0.6) : 0;
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st2 = stage(id, t, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st2.places) {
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
    for (const p of st2.fx) {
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
  hook: { az: 125, el: 36 }, est: { az: 140, el: 40 }, pit: { az: 150, el: 58 }, section: { az: 120, el: 40 }, warn: { az: 130, el: 36 },
  fall: { az: 120, el: 36 }, mourn: { az: 140, el: 30 }, sand: { az: 150, el: 22 }, ww2: { az: 140, el: 40 }, site: { az: 130, el: 40 },
  dig: { az: 140, el: 44 }, freeze: { az: 130, el: 38 }, restore: { az: -150, el: 62 }, court: { az: 130, el: 36 }, pay: { az: 130, el: 36 },
  end: { az: 140, el: 14 }, finale: { az: -150, el: 55 },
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
