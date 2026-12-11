// The Western Australian wheat belt, 1932: painted ground textures and the static scenery (paddock, road, wheat rows,
// wire fence, the farmhouse with its verandah, tank stand and shed, gum trees, saltbush, termite mounds, the dam's earth
// bank, the lookout rise, the army camp). Everything static goes into merged batches; things that move live in world.ts.
import * as THREE from "three";
import { Batch, V, lam, boxGeo, quad, tri, house, Ray, setSight, inTheWay, corrugated } from "./build";
import { ctex, rng, rep } from "./paint";
import { NOINK as NOINK_LAYER } from "./ink";
import { FENCE_Z, GAP_X0, GAP_X1, WHEAT, YARD, HOUSE, TANKSTAND, WINDPUMP, DAM, DAM_R, RISE, RISE_H, RISE_R, CAMP, TABLE } from "./story";

const TAU = Math.PI * 2;
const U = (r: () => number, a: number, b: number) => a + (b - a) * r();
const wrap = (S: number, x: number, y: number, m: number, fn: (x: number, y: number) => void) => {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox > -m && x + ox < S + m && y + oy > -m && y + oy < S + m) fn(x + ox, y + oy);
};

// ---------------- textures ----------------
/** dry paddock: straw grass over red earth, bare patches, pebbles, tufts (tile 10 m) */
export const paddockHD = () => ctex("paddockHD", 1024, 1024, (g, r) => {
  const S = 1024;
  g.fillStyle = "#c9a167"; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) { // red earth patches and pale straw blotches
    const x = U(r, 0, S), y = U(r, 0, S), rad = U(r, 60, 220), red = r() < 0.55;
    wrap(S, x, y, rad * 1.5, (xx, yy) => {
      const gr = g.createRadialGradient(xx, yy, 0, xx, yy, rad);
      gr.addColorStop(0, red ? "rgba(176,98,58,0.55)" : "rgba(222,196,138,0.5)"); gr.addColorStop(1, red ? "rgba(176,98,58,0)" : "rgba(222,196,138,0)");
      g.fillStyle = gr; g.beginPath(); g.ellipse(xx, yy, rad * 1.4, rad, r() * 3, 0, TAU); g.fill();
    });
  }
  g.lineCap = "round";
  for (let i = 0; i < 1600; i++) { // straw tufts
    const x = U(r, 0, S), y = U(r, 0, S), h = U(r, 8, 18), lean = U(r, -4, 4), light = r() < 0.45;
    wrap(S, x, y, 24, (xx, yy) => {
      g.strokeStyle = light ? "rgba(236,214,150,0.55)" : "rgba(150,110,60,0.45)"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(xx - 4 + lean, yy - h); g.lineTo(xx, yy); g.lineTo(xx + 4 + lean, yy - h * 0.8); g.stroke();
    });
  }
  for (let i = 0; i < 220; i++) { // pebbles
    const x = U(r, 0, S), y = U(r, 0, S), rr = U(r, 2, 5);
    wrap(S, x, y, 8, (xx, yy) => { g.fillStyle = r() < 0.5 ? "#a8704a" : "#e0c8a0"; g.beginPath(); g.ellipse(xx, yy, rr * 1.3, rr, 0, 0, TAU); g.fill(); });
  }
});
/** the dirt road: pale ochre, two darker wheel ruts along u (tile 8 m along, one image across the 6 m width) */
export const roadHD = () => ctex("roadHD", 1024, 512, (g, r) => {
  g.fillStyle = "#d9b27c"; g.fillRect(0, 0, 1024, 512);
  for (const y of [150, 362]) {
    const gr = g.createLinearGradient(0, y - 50, 0, y + 50);
    gr.addColorStop(0, "rgba(170,110,66,0)"); gr.addColorStop(0.5, "rgba(170,110,66,0.55)"); gr.addColorStop(1, "rgba(170,110,66,0)");
    g.fillStyle = gr; g.fillRect(0, y - 50, 1024, 100);
  }
  for (let i = 0; i < 500; i++) { const x = U(r, 0, 1024), y = U(r, 0, 512); g.fillStyle = r() < 0.5 ? "rgba(150,96,58,0.35)" : "rgba(245,225,185,0.45)"; g.beginPath(); g.ellipse(x, y, U(r, 2, 9), U(r, 1.5, 4), 0, 0, TAU); g.fill(); }
  const e = g.createLinearGradient(0, 0, 0, 512); // grassy verges fade in at both edges
  e.addColorStop(0, "rgba(196,160,100,0.9)"); e.addColorStop(0.1, "rgba(196,160,100,0)"); e.addColorStop(0.9, "rgba(196,160,100,0)"); e.addColorStop(1, "rgba(196,160,100,0.9)");
  g.fillStyle = e; g.fillRect(0, 0, 1024, 512);
});
/** wheat row skin: u along the row (2 m per tile), v around the ridge (0 and 1 at the ground, 0.5 on top) */
export const wheatHD = () => ctex("wheatHD", 512, 512, (g, r) => {
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, "#a77a2c"); gr.addColorStop(0.3, "#d9a843"); gr.addColorStop(0.5, "#f0c862"); gr.addColorStop(0.7, "#d9a843"); gr.addColorStop(1, "#a77a2c");
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  g.lineCap = "round";
  for (let i = 0; i < 900; i++) { // stalk strokes, leaning a little
    const x = U(r, 0, 512), y = U(r, 0, 512), l = U(r, 14, 30), light = r() < 0.5;
    wrap(512, x, y, 40, (xx, yy) => {
      g.strokeStyle = light ? "rgba(250,222,140,0.55)" : "rgba(150,100,36,0.45)"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + U(r, -4, 4), yy - l); g.stroke();
    });
  }
  for (let i = 0; i < 260; i++) { // ears of grain, mostly on the crown
    const x = U(r, 0, 512), y = 256 + (r() - 0.5) * 300;
    wrap(512, x, y, 12, (xx, yy) => { g.fillStyle = r() < 0.5 ? "#f6d77a" : "#c99a3e"; g.beginPath(); g.ellipse(xx, yy, 3.5, 8, U(r, -0.4, 0.4), 0, TAU); g.fill(); });
  }
});
/** pale gum bark: cream with grey-pink peel patches */
const barkGum = () => ctex("barkGum", 256, 512, (g, r) => {
  g.fillStyle = "#ebe4d6"; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.5 ? "rgba(170,150,150,0.35)" : "rgba(210,170,140,0.35)"; g.beginPath(); g.ellipse(U(r, 0, 256), U(r, 0, 512), U(r, 10, 30), U(r, 20, 60), 0, 0, TAU); g.fill(); }
});
const gumLeaf = (i: number) => ctex("gumLeaf" + i, 256, 128, (g, r) => {
  const base = ["#7e9a66", "#6f8f5c", "#8aa472"][i % 3];
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "#a6bb84"); gr.addColorStop(0.45, base); gr.addColorStop(1, "#5a7650");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  for (let k = 0; k < 60; k++) { const x = U(r, 0, 256), y = U(r, 8, 120); g.strokeStyle = y < 64 ? "rgba(220,235,190,0.3)" : "rgba(40,60,40,0.25)"; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, U(r, 4, 9), Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
});
const canvasTex = () => ctex("tentCanvas", 256, 256, (g, r) => {
  g.fillStyle = "#d8ccaa"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 30; i++) { g.fillStyle = r() < 0.5 ? "rgba(160,140,100,0.18)" : "rgba(255,250,230,0.2)"; g.fillRect(0, U(r, 0, 256), 256, U(r, 2, 6)); }
  g.fillStyle = "rgba(90,70,50,0.35)"; g.fillRect(0, 0, 256, 4); g.fillRect(0, 252, 256, 4);
});
const crateTex = () => ctex("crate", 256, 256, (g) => {
  g.fillStyle = "#9c7a4a"; g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#7a5a34"; for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 5);
  g.strokeStyle = "#5a3e22"; g.lineWidth = 14; g.strokeRect(7, 7, 242, 242);
  g.fillStyle = "#2f3a2a"; g.fillRect(70, 110, 116, 36); // stencil band (no words)
});
export const crateMat = () => lam("crateHD", () => ({ map: crateTex() }));
export const canvasMat = () => lam("tentHD", () => ({ map: canvasTex(), side: THREE.DoubleSide }));

// ---------------- pieces ----------------
const geoCache = new Map<string, THREE.BufferGeometry>();
const sphere = (q: number) => { const k = "s" + q; let g = geoCache.get(k); if (!g) { g = new THREE.SphereGeometry(1, [18, 12, 8][q], [12, 8, 6][q]); geoCache.set(k, g); } return g; };
const cyl = () => { let g = geoCache.get("cyl"); if (!g) { g = new THREE.CylinderGeometry(0.62, 1, 1, 9, 1, true).translate(0, 0.5, 0); geoCache.set("cyl", g); } return g; };
/** limb from a to b with base radius r0 (tapers to .62) */
const limb = (b: Batch, m: THREE.Material, a: THREE.Vector3, c: THREE.Vector3, r0: number) => {
  const d = c.clone().sub(a), L = d.length();
  b.add(cyl(), m, new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(r0, L, r0)));
};
/** a gum tree: pale crooked trunk forking into 2-3 limbs, each holding a flattish clump of grey-green lobes */
export const gum = (b: Batch, x: number, z: number, h: number, seed: number, far = false) => {
  seed = Math.abs(Math.round(seed)) + 1; const r = rng(seed), q = far ? 2 : 1, bark = lam("gumBark", () => ({ map: barkGum() }));
  const leaf = lam("gumLeaf" + (seed % 3), () => ({ map: gumLeaf(seed % 3) }));
  const base = V(x, -0.2, z), fork = V(x + U(r, -0.4, 0.4) * h * 0.1, h * U(r, 0.38, 0.48), z + U(r, -0.4, 0.4) * h * 0.1);
  limb(b, bark, base, fork, 0.05 * h);
  const n = 2 + Math.floor(r() * 2), a0 = r() * TAU;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i * TAU) / n + U(r, -0.4, 0.4), out = h * U(r, 0.2, 0.32);
    const tip = V(fork.x + Math.cos(a) * out, h * U(r, 0.68, 0.82), fork.z + Math.sin(a) * out);
    limb(b, bark, fork, tip, 0.028 * h);
    const cr = h * U(r, 0.16, 0.22);
    for (let k = 0; k < 4; k++) {
      const p = V(tip.x + U(r, -1, 1) * cr * 0.7, tip.y + U(r, -0.1, 0.35) * cr, tip.z + U(r, -1, 1) * cr * 0.7), s = cr * U(r, 0.55, 0.85);
      b.add(sphere(q), leaf, new THREE.Matrix4().compose(p, new THREE.Quaternion(), V(s, s * 0.62, s)));
    }
  }
};
/** saltbush: a low clump of three or four grey-green lobes */
export const saltbush = (b: Batch, x: number, z: number, s: number, seed: number) => {
  const r = rng(seed), m = lam("saltbush", () => ({ color: "#8fa08a" }));
  for (let k = 0; k < 3 + (seed % 2); k++) {
    const rr = s * U(r, 0.35, 0.55);
    b.add(sphere(2), m, new THREE.Matrix4().compose(V(x + U(r, -0.4, 0.4) * s, rr * 0.5, z + U(r, -0.4, 0.4) * s), new THREE.Quaternion(), V(rr, rr * 0.8, rr)));
  }
};
/** wheat ridge along z at x, from z0 to z1 (z0 < z1): a half-round row, smooth normals, uv u along the row */
const ridge = (pos: number[], nrm: number[], uv: number[], x: number, z0: number, z1: number, w = 0.4, h = 0.8) => {
  const N = 6;
  for (let i = 0; i < N; i++) {
    const a0 = (Math.PI * i) / N, a1 = (Math.PI * (i + 1)) / N;
    const P = (a: number, z: number) => [x - w * Math.cos(a), h * Math.sin(a), z];
    const Nn = (a: number) => { const nx = -Math.cos(a) / w, ny = Math.sin(a) / h, l = Math.hypot(nx, ny); return [nx / l, ny / l, 0]; };
    const A = P(a0, z0), B = P(a1, z0), C = P(a1, z1), D = P(a0, z1);
    pos.push(...A, ...D, ...C, ...A, ...C, ...B);
    const na = Nn(a0), nb = Nn(a1);
    nrm.push(...na, ...na, ...nb, ...na, ...nb, ...nb);
    const u0 = z0 / 2, u1 = z1 / 2, v0 = i / N, v1 = (i + 1) / N;
    uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
};

// ---------------- the whole place ----------------
export const buildOutback = (root: THREE.Object3D, rays: Ray[]) => {
  setSight(rays);
  const b = new Batch(), r = rng(1932);
  // ---- ground, road ----
  const pad = lam("paddock", () => ({ map: rep(paddockHD(), 1, 1) }));
  const gq = (x0: number, x1: number, z0: number, z1: number, y: number, tile: number) =>
    quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), (x1 - x0) / tile, (z1 - z0) / tile);
  b.add(gq(-1500, 1500, -1500, 1500, 0, 10), pad);
  b.add(quad(V(-1500, 0.02, 3), V(1500, 0.02, 3), V(1500, 0.02, -3), V(-1500, 0.02, -3), 3000 / 8, 1), lam("road", () => ({ map: roadHD() })));
  // ---- wheat: rows along z, the paddock floor between them a darker stubble ----
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [];
  for (let x = WHEAT.x0; x <= WHEAT.x1; x += 0.86) {
    const inYard = x > YARD.x0 && x < YARD.x1;
    ridge(pos, nrm, uv, x, WHEAT.z0, inYard ? YARD.z0 : WHEAT.z1, 0.42, 0.78 + 0.06 * Math.sin(x * 0.37));
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); wg.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  wg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const wheatM = lam("wheat", () => ({ map: wheatHD() }));
  const wheat = new THREE.Mesh(wg, wheatM); wheat.receiveShadow = true; wheat.castShadow = true; root.add(wheat);
  b.add(gq(WHEAT.x0, WHEAT.x1, WHEAT.z0, WHEAT.z1, 0.03, 6), lam("stubble", () => ({ color: "#9c7238" })));
  // beyond the paddock: a far wheat band then bush on the horizon
  b.add(gq(-1500, 1500, -420, WHEAT.z0, 0.04, 20), lam("farWheat", () => ({ color: "#ddb260" })));
  // ---- the wire fence between road and wheat ----
  const post = lam("post", () => ({ color: "#8c7a66" })), wire = lam("wire", () => ({ color: "#5a5a60" }));
  for (let x = -160; x <= 160; x += 3) {
    if (x > GAP_X0 + 0.5 && x < GAP_X1 - 0.5) continue;
    b.add(boxGeo(V(x - 0.06, 0, FENCE_Z - 0.06), V(x + 0.06, 1.2, FENCE_Z + 0.06)), post);
  }
  for (const y of [0.45, 0.75, 1.05]) for (const [x0, x1] of [[-160, GAP_X0], [GAP_X1, 160]])
    b.add(boxGeo(V(x0, y - 0.012, FENCE_Z - 0.012), V(x1, y + 0.012, FENCE_Z + 0.012)), wire);
  // ---- farmyard: weatherboard house with a verandah, tank stand, shed ----
  house(b, HOUSE[0], HOUSE[2], 0, 11, 8, 3.2, 8);
  const vr = lam("verandah", () => ({ map: rep(corrugated("corrugV"), 2, 1), side: THREE.DoubleSide })), wood = lam("timber", () => ({ color: "#9a7a58" }));
  const hz = HOUSE[2] + 4, hx = HOUSE[0];
  b.add(quad(V(hx - 6, 2.45, hz + 2.6), V(hx + 6, 2.45, hz + 2.6), V(hx + 6, 3.05, hz), V(hx - 6, 3.05, hz)), vr);
  for (let k = -5.6; k <= 5.6; k += 2.8) b.add(boxGeo(V(hx + k - 0.07, 0, hz + 2.45), V(hx + k + 0.07, 2.45, hz + 2.59)), wood);
  b.add(boxGeo(V(hx - 6, 0, hz), V(hx + 6, 0.25, hz + 2.6)), wood);
  const [tx, , tz] = TANKSTAND;
  for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) b.add(boxGeo(V(tx + dx - 0.1, 0, tz + dz - 0.1), V(tx + dx + 0.1, 3.2, tz + dz + 0.1)), wood);
  b.add(boxGeo(V(tx - 1.6, 3.2, tz - 1.6), V(tx + 1.6, 3.4, tz + 1.6)), wood);
  b.add(new THREE.CylinderGeometry(1.45, 1.45, 2.3, 28, 1).translate(tx, 4.55, tz), lam("tankIron", () => ({ map: rep(corrugated("corrugT"), 3, 0.5) })));
  b.add(new THREE.ConeGeometry(1.55, 0.5, 28).translate(tx, 5.95, tz), lam("tankLid", () => ({ color: "#9aa2a8" })));
  b.add(boxGeo(V(HOUSE[0] - 16, 0, HOUSE[2] - 9), V(HOUSE[0] - 10, 3, HOUSE[2] - 4)), lam("shedIron", () => ({ map: rep(corrugated("corrugS"), 2, 1) })));
  b.add(quad(V(HOUSE[0] - 16.3, 3, HOUSE[2] - 3.7), V(HOUSE[0] - 9.7, 3, HOUSE[2] - 3.7), V(HOUSE[0] - 9.7, 3.6, HOUSE[2] - 9.3), V(HOUSE[0] - 16.3, 3.6, HOUSE[2] - 9.3)), vr);
  // windpump tower (the wheel turns in world.ts)
  const steel = lam("pumpSteel", () => ({ color: "#7d8288" })), [wx, , wz] = WINDPUMP, TOP = 9.5;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) limb(b, steel, V(wx + dx * 1.2, 0, wz + dz * 1.2), V(wx + dx * 0.25, TOP, wz + dz * 0.25), 0.06);
  for (const y of [2.5, 5, 7.5]) { const k = 1.2 - (0.95 * y) / TOP; b.add(boxGeo(V(wx - k, y - 0.04, wz - k), V(wx + k, y + 0.04, wz + k)), steel); }
  b.add(boxGeo(V(wx - 0.4, TOP, wz - 0.4), V(wx + 0.4, TOP + 0.3, wz + 0.4)), steel);
  // ---- the dam's earth bank (water in world.ts) ----
  const bank = new THREE.TorusGeometry(1, 0.22, 10, 48).rotateX(Math.PI / 2);
  b.add(bank, lam("bankT", () => ({ map: rep(paddockHD(), 2, 2), color: "#f0c8a0" })), new THREE.Matrix4().compose(V(DAM[0], -0.2, DAM[2]), new THREE.Quaternion(), V(DAM_R[0] + 2.2, 3, DAM_R[1] + 2.2)));
  b.add(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), lam("damMud", () => ({ color: "#8a6a4a" })), new THREE.Matrix4().compose(V(DAM[0], 0.015, DAM[2]), new THREE.Quaternion(), V(DAM_R[0] + 1.5, 1, DAM_R[1] + 1.5)));
  // ---- the lookout rise, termite mounds ----
  { // the rise: no world ink (from above its rim reads as a drawn circle)
    const rise = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12, 0, TAU, 0, Math.PI / 2), lam("rise", () => ({ map: rep(paddockHD(), 1.4, 1.4) })));
    rise.position.set(RISE[0], 0, RISE[2]); rise.scale.set(RISE_R, RISE_H, RISE_R); rise.receiveShadow = true; rise.layers.set(NOINK_LAYER); root.add(rise);
  }
  const mound = lam("mound", () => ({ color: "#b8693e" }));
  for (const [mx, mz, mh] of [[-24, 34, 1.4], [30, 48, 1.1], [-8, 86, 1.6], [44, 74, 1.2], [-70, 52, 1.3], [96, 70, 1.0], [12, 30, 0.9]] as const) {
    if (inTheWay(mx - 0.6, mx + 0.6, 0, mh, mz - 0.6, mz + 0.6, true)) continue;
    b.add(new THREE.ConeGeometry(0.55, mh, 10).translate(mx, mh / 2, mz), mound);
    b.add(new THREE.SphereGeometry(0.5, 10, 6).translate(mx + 0.3, 0.35, mz), mound);
  }
  // ---- the camp: two ridge tents, the major's table, crates ----
  const canv = canvasMat(), crate = crateMat();
  for (const [cx, cz, yaw] of [[CAMP[0] - 9, CAMP[2] - 9, 0.5], [CAMP[0] + 8, CAMP[2] - 11, -0.35]] as const) {
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(cx, 0, cz), L = 2.2, Wd = 1.6, Ht = 1.9;
    b.add(quad(V(-L, 0, Wd), V(L, 0, Wd), V(L, Ht, 0), V(-L, Ht, 0)), canv, m);
    b.add(quad(V(L, 0, -Wd), V(-L, 0, -Wd), V(-L, Ht, 0), V(L, Ht, 0)), canv, m);
    b.add(tri(V(-L, 0, -Wd), V(-L, 0, Wd), V(-L, Ht, 0)), canv, m);
    b.add(tri(V(L, 0, Wd), V(L, 0, -Wd), V(L, Ht, 0)), canv, m);
    b.add(boxGeo(V(-L - 0.3, 0, -0.03), V(-L - 0.24, Ht + 0.2, 0.03)), wood, m);
    b.add(boxGeo(V(L + 0.24, 0, -0.03), V(L + 0.3, Ht + 0.2, 0.03)), wood, m);
  }
  const [qx, , qz] = TABLE;
  b.add(boxGeo(V(qx - 0.75, 0.74, qz - 0.42), V(qx + 0.75, 0.8, qz + 0.42)), wood);
  for (const [dx, dz] of [[-0.68, -0.36], [0.68, -0.36], [-0.68, 0.36], [0.68, 0.36]]) b.add(boxGeo(V(qx + dx - 0.03, 0, qz + dz - 0.03), V(qx + dx + 0.03, 0.74, qz + dz + 0.03)), wood);
  for (const [cx, cz, s] of [[qx + 1.5, qz - 0.6, 0.5], [qx + 1.6, qz - 0.6, 0.5], [qx - 1.7, qz - 1.4, 0.55], [qx - 1.7, qz - 1.4, 0.55]] as const)
    b.add(boxGeo(V(cx - s / 2, 0, cz - s * 0.35), V(cx + s / 2, s * 0.75, cz + s * 0.35)), crate);
  b.add(boxGeo(V(qx + 1.25, 0.37, qz - 0.95), V(qx + 1.75, 0.75, qz - 0.25)), crate);
  // ---- gums: road verges, the scrub, around the yard, the camp and the dam; a far line on the horizon ----
  const tree = (x: number, z: number, h: number, seed: number) => {
    const rad = 0.32 * h;
    if (inTheWay(x - rad, x + rad, 0, h, z - rad, z + rad, true)) return;
    gum(b, x, z, h, seed, Math.hypot(x, z) > 160);
  };
  const clear = (x: number, z: number) =>
    Math.abs(z) < 6 || (Math.hypot((x - DAM[0]) / (DAM_R[0] + 5), (z - DAM[2]) / (DAM_R[1] + 5)) < 1) || Math.hypot(x - RISE[0], z - RISE[2]) < RISE_R + 3 ||
    Math.hypot(x - CAMP[0], z - CAMP[2]) < 9;
  for (let i = 0; i < 90; i++) {
    const x = U(r, -200, 220), z = U(r, 8, 200);
    if (clear(x, z) || Math.abs(z - 22) < 5) continue; // keep the chase lane open
    tree(x, z, U(r, 8, 14), 100 + i);
  }
  for (const [x, z, h] of [[24, -36, 12], [50, -36, 11], [56, -14, 10], [-58, 12, 12], [-36, 27, 11], [92, 18, 10], [60, 44, 12], [18, 9, 9], [-22, 8.5, 10], [4, 52, 9]] as const) tree(x, z, h, Math.round(x * 7 + z * 3));
  for (let x = -400; x < 400; x += U(r, 10, 26)) tree(x, -170 - U(r, 4, 40), U(r, 10, 16), 500 + Math.round(x));
  for (let i = 0; i < 40; i++) { const a = U(r, 0, TAU), d = U(r, 260, 420); tree(Math.cos(a) * d, Math.sin(a) * d, U(r, 12, 18), 900 + i); }
  // ---- saltbush across the scrub ----
  for (let i = 0; i < 520; i++) {
    const x = U(r, -160, 180), z = U(r, 6.5, 150);
    if (clear(x, z) || (Math.abs(z - 22) < 3.5 && x > -50 && x < 80)) continue;
    const s = U(r, 0.6, 1.2);
    if (inTheWay(x - s, x + s, 0, s, z - s, z + s)) continue;
    saltbush(b, x, z, s, 3000 + i);
  }
  b.build(root);
  setSight([]);
  return wheat;
};
