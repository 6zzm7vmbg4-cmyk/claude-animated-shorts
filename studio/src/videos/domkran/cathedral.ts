// Cologne Cathedral in every state the short needs, plus the medieval crane (the "Domkran") on the south tower.
// Built from boxes, prisms and cones with painted gothic wall textures (ashlar courses, pointed lancet windows with
// tracery), so the world ink pass draws the silhouettes, buttresses and ledges. Each part is its own group, toggled
// per shot by world.ts: choir, 1248 footings, provisional low nave, full nave + transept + crossing spire, south
// stump (scaled during the climb), north stump, finished upper towers + spires, scaffolds. The crane is a jointed
// group (slewing housing, treadwheel, jib, rope + hook + stone) posed per frame.
import * as THREE from "three";
import { Batch, boxGeo, quad, tri, V, lam } from "./build";
import { ctex, rng, beamHD, roofHD } from "./paint";
import { ST, NT, TW, TOP, SPIRE, V3 } from "./story";

// ---------------- painted gothic walls ----------------
const STONE = ["#d5c6a9", "#cbbb9e", "#dccfb4", "#c4b394", "#d0c0a2"], MORTAR = "#a8977b";
/** ashlar wall wm x hm metres with `tiers` rows of pointed windows (win: number per row, 0 = blank wall) */
export const gothicTex = (key: string, wm: number, hm: number, rows: { y0: number; y1: number; n: number; w: number }[], dark = "#3b4660") => {
  const PX = Math.min(48, 2048 / Math.max(wm, hm)), W = Math.round(wm * PX), H = Math.round(hm * PX), m = (v: number) => v * PX;
  return ctex("goth" + key, W, H, (g, r) => {
    g.fillStyle = MORTAR; g.fillRect(0, 0, W, H);
    const ch = m(0.55);
    for (let y = 0, row = 0; y < H; y += ch, row++) {
      let x = -((row * 37) % 5) * m(0.3);
      while (x < W) {
        const bw = m(0.9 + r() * 0.8);
        g.fillStyle = STONE[Math.floor(r() * STONE.length)];
        g.fillRect(x + 1.5, y + 1.5, bw - 3, ch - 3);
        g.fillStyle = "rgba(255,250,235,0.12)"; g.fillRect(x + 1.5, y + 1.5, bw - 3, 2);
        x += bw;
      }
    }
    // soft weathering streaks
    for (let i = 0; i < (wm * hm) / 60 + 4; i++) {
      const x = r() * W, y = r() * H * 0.7, w = m(0.3 + r() * 0.8), h = m(3 + r() * 9);
      const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, "rgba(90,78,60,0.18)"); gr.addColorStop(1, "rgba(90,78,60,0)");
      g.fillStyle = gr; g.fillRect(x, y, w, h);
    }
    for (const rw of rows) {
      if (!rw.n) continue;
      const y0 = H - m(rw.y1), y1 = H - m(rw.y0), ww = m(rw.w);
      for (let i = 0; i < rw.n; i++) {
        const cx = ((i + 0.5) / rw.n) * W, x0 = cx - ww / 2, x1 = cx + ww / 2, ap = y0 + ww * 0.85;
        const arch = (inset: number) => {
          g.beginPath();
          g.moveTo(x0 + inset, y1 - inset * 0.3);
          g.lineTo(x0 + inset, ap);
          g.quadraticCurveTo(x0 + inset, y0 + inset * 1.2 + ww * 0.15, cx, y0 + inset * 1.2);
          g.quadraticCurveTo(x1 - inset, y0 + inset * 1.2 + ww * 0.15, x1 - inset, ap);
          g.lineTo(x1 - inset, y1 - inset * 0.3);
          g.closePath();
        };
        arch(-m(0.25)); g.fillStyle = "#b8a88a"; g.fill();               // moulded surround
        arch(0); g.fillStyle = "#4a4038"; g.fill();                        // reveal
        arch(m(0.16)); g.fillStyle = dark; g.fill();                       // glass
        const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "rgba(120,150,190,0.35)"); gr.addColorStop(1, "rgba(20,25,40,0.25)");
        g.fillStyle = gr; g.fill();
        // tracery: mullions + a rose in the head
        g.strokeStyle = "#cdbd9f"; g.lineWidth = Math.max(2, m(0.12));
        const nm = ww > m(2.4) ? 3 : 1;
        for (let k = 1; k <= nm; k++) { const x = x0 + (k / (nm + 1)) * ww; g.beginPath(); g.moveTo(x, y1); g.lineTo(x, ap + ww * 0.1); g.stroke(); }
        g.beginPath(); g.arc(cx, ap - ww * 0.05, ww * 0.22, 0, 6.3); g.stroke();
        g.lineWidth = Math.max(2, m(0.06)); g.beginPath(); g.moveTo(x0, (y1 + ap) / 2); g.lineTo(x1, (y1 + ap) / 2); g.stroke();
      }
    }
  });
};
const wallMat = (key: string, wm: number, hm: number, rows: { y0: number; y1: number; n: number; w: number }[]) =>
  lam("gm" + key, () => ({ map: gothicTex(key, wm, hm, rows) }));
const plainStone = () => wallMat("plain", 8, 8, []);
const slate = () => lam("domRoof", () => ({ map: roofHD("#6c7380", true), side: THREE.DoubleSide }));
const lead = () => lam("domLead", () => ({ color: "#7d8590" }));
const capStone = () => lam("domCap", () => ({ color: "#e2d6bd" }));

/** a box with gothic textures on its four sides: x0..x1, z0..z1, y0..y1; rows of windows per face (long faces / short faces) */
const gbox = (b: Batch, key: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number,
  rowsX: { y0: number; y1: number; n: number; w: number }[], rowsZ = rowsX, top = true) => {
  const w = x1 - x0, d = z1 - z0, h = y1 - y0;
  const mx = wallMat(`${key}x${w}_${h}`, w, h, rowsX), mz = wallMat(`${key}z${d}_${h}`, d, h, rowsZ);
  b.add(quad(V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1)), mx);
  b.add(quad(V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0)), mx);
  b.add(quad(V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0)), mz);
  b.add(quad(V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1)), mz);
  if (top) b.add(quad(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0)), plainStone());
};
const ledge = (b: Batch, x0: number, x1: number, y: number, z0: number, z1: number, o = 0.35) =>
  b.add(boxGeo(V(x0 - o, y - 0.3, z0 - o), V(x1 + o, y + 0.15, z1 + o)), capStone());
/** pinnacle: a slim square shaft with a pointed cap */
const pinnacle = (b: Batch, x: number, y: number, z: number, s: number, h: number) => {
  b.add(boxGeo(V(x - s / 2, y, z - s / 2), V(x + s / 2, y + h * 0.45, z + s / 2)), plainStone());
  b.add(new THREE.ConeGeometry(s * 0.72, h * 0.6, 4).rotateY(Math.PI / 4).translate(x, y + h * 0.45 + h * 0.3, z), capStone());
};
/** pitched roof along x over x0..x1, z0..z1 from eave y to ridge yr, gable ends filled with wall */
const roofX = (b: Batch, x0: number, x1: number, z0: number, z1: number, y: number, yr: number, wall: THREE.Material, o = 0.6) => {
  const zc = (z0 + z1) / 2, rm = slate(), ru = (x1 - x0) / 4, rv = Math.hypot((z1 - z0) / 2, yr - y) / 4;
  b.add(quad(V(x0 - o, y, z1 + o), V(x1 + o, y, z1 + o), V(x1 + o, yr, zc), V(x0 - o, yr, zc), ru, rv), rm);
  b.add(quad(V(x1 + o, y, z0 - o), V(x0 - o, y, z0 - o), V(x0 - o, yr, zc), V(x1 + o, yr, zc), ru, rv), rm);
  b.add(tri(V(x0, y, z0), V(x0, y, z1), V(x0, yr, zc)), wall);
  b.add(tri(V(x1, y, z1), V(x1, y, z0), V(x1, yr, zc)), wall);
};
/** pitched roof along z */
const roofZ = (b: Batch, x0: number, x1: number, z0: number, z1: number, y: number, yr: number, wall: THREE.Material, o = 0.6) => {
  const xc = (x0 + x1) / 2, rm = slate(), ru = (z1 - z0) / 4, rv = Math.hypot((x1 - x0) / 2, yr - y) / 4;
  b.add(quad(V(x1 + o, y, z1 + o), V(x1 + o, y, z0 - o), V(xc, yr, z0 - o), V(xc, yr, z1 + o), ru, rv), rm);
  b.add(quad(V(x0 - o, y, z0 - o), V(x0 - o, y, z1 + o), V(xc, yr, z1 + o), V(xc, yr, z0 - o), ru, rv), rm);
  b.add(tri(V(x0, y, z1), V(x1, y, z1), V(xc, yr, z1)), wall);
  b.add(tri(V(x1, y, z0), V(x0, y, z0), V(xc, yr, z0)), wall);
};
/** a gothic basilica bay run along x: high central vessel (z +-c), aisles to +-a, buttress piers with pinnacles and
 *  flying buttresses every `bay` metres */
const basilica = (b: Batch, key: string, x0: number, x1: number, c: number, a: number, hHigh: number, hAisle: number, ridge: number, bay = 7.5) => {
  const L = x1 - x0, nb = Math.max(1, Math.round(L / bay));
  gbox(b, key + "hi", x0, x1, hAisle, hHigh, -c, c, [{ y0: 4, y1: hHigh - hAisle - 3, n: nb, w: 4.2 }], [{ y0: 4, y1: hHigh - hAisle - 3, n: 2, w: 4 }]);
  for (const s of [-1, 1]) gbox(b, key + "ai", x0, x1, 0, hAisle, s < 0 ? -a : c, s < 0 ? -c : a, [{ y0: 3, y1: hAisle - 3, n: nb, w: 3.2 }], [{ y0: 3, y1: hAisle - 3, n: 2, w: 3 }], false);
  // aisle lean-to roofs
  const rm = slate();
  for (const s of [-1, 1]) {
    const ze = s * (a + 0.5), zi = s * c;
    b.add(s > 0 ? quad(V(x0, hAisle, ze), V(x1, hAisle, ze), V(x1, hAisle + 5, zi), V(x0, hAisle + 5, zi), L / 4, 3)
      : quad(V(x1, hAisle, ze), V(x0, hAisle, ze), V(x0, hAisle + 5, zi), V(x1, hAisle + 5, zi), L / 4, 3), rm);
  }
  ledge(b, x0, x1, hHigh, -c, c, 0.5);
  roofX(b, x0, x1, -c, c, hHigh, ridge, wallMat(key + "gab", 8, 8, []));
  // buttresses + flyers
  for (let i = 0; i <= nb; i++) {
    const x = x0 + (i / nb) * L;
    for (const s of [-1, 1]) {
      const zo = s * (a + 1.2);
      b.add(boxGeo(V(x - 0.9, 0, Math.min(zo, s * a) - 0.01), V(x + 0.9, hAisle + 8, Math.max(zo, s * a) + 0.01)), plainStone());
      pinnacle(b, x, hAisle + 8, zo - s * 0.6, 1.3, 6);
      // flying buttress: a slab from the pier top to the high wall
      const p0 = V(x, hAisle + 6, s * (a - 0.4)), p1 = V(x, hHigh - 5, s * c);
      const g = new THREE.BoxGeometry(0.9, 0.9, p0.distanceTo(p1));
      const mm = new THREE.Matrix4().lookAt(p0, p1, V(0, 1, 0)).setPosition(p0.clone().add(p1).multiplyScalar(0.5));
      b.add(g, plainStone(), mm);
    }
  }
};

// ---------------- the cathedral ----------------
export type DomParts = {
  choir: THREE.Group; footings: THREE.Group; naveLow: THREE.Group; naveFull: THREE.Group;
  south: THREE.Group; southTop: THREE.Group; north: THREE.Group; spires: THREE.Group; scaffold: THREE.Group; facadeLow: THREE.Group;
};
const grp = (root: THREE.Object3D, fn: (b: Batch) => void) => { const g = new THREE.Group(), b = new Batch(); fn(b); b.build(g); root.add(g); return g; };

/** tower body from y0 to y1 with corner buttresses, tiers of windows, ledges (centre cx, cz, footprint w) */
const towerBody = (b: Batch, key: string, cx: number, cz: number, w: number, y0: number, y1: number, tiers: number) => {
  const h = y1 - y0, c = w / 2 - 2.6, rows = Array.from({ length: tiers }, (_, i) => {
    const th = h / tiers; return { y0: i * th + th * 0.22, y1: i * th + th * 0.85, n: 2, w: Math.min(4.5, c * 0.55) };
  });
  gbox(b, key, cx - c, cx + c, y0, y1, cz - c, cz + c, rows, rows, false);
  // corner buttresses, stepping in at every tier
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (let i = 0; i < tiers; i++) {
      const th = h / tiers, ya = y0 + i * th, yb = ya + th, k = 1 - i * 0.1, bw = 4.2 * k;
      const ox = cx + sx * (c + 0.6), oz = cz + sz * (c + 0.6);
      b.add(boxGeo(V(ox - bw / 2 - (sx > 0 ? 0 : 0.6), ya, oz - bw / 2 - (sz > 0 ? 0 : 0.6)), V(ox + bw / 2 + (sx > 0 ? 0.6 : 0), yb, oz + bw / 2 + (sz > 0 ? 0.6 : 0))), plainStone());
      b.add(new THREE.ConeGeometry(bw * 0.55, 1.6, 4).rotateY(Math.PI / 4).translate(ox, yb + 0.8, oz), capStone());
    }
  }
  for (let i = 1; i <= tiers; i++) ledge(b, cx - c, cx + c, y0 + (i * h) / tiers, cz - c, cz + c, 0.45);
};

export const buildCathedral = (root: THREE.Object3D): DomParts => {
  const wallsPlain = wallMat("gable", 8, 8, []);
  // the choir (finished 1322): high vessel, aisles, and a polygonal apse with its ambulatory
  const choir = grp(root, (b) => {
    basilica(b, "choir", 100, 134, 7.5, 21, 43, 19, 60);
    // apse: 7 sides of a 14-gon around (134, 0)
    const n = 14, R1 = 7.5, R2 = 21;
    for (let i = 0; i < 7; i++) {
      const a0 = -Math.PI / 2 + (i * Math.PI) / 7, a1 = a0 + Math.PI / 7;
      const p = (R: number, a: number, y: number) => V(134 + R * Math.cos(a), y, R * Math.sin(a));
      const hm = wallMat("apsehi", 2 * R1 * Math.sin(Math.PI / n) + 0.01, 24, [{ y0: 4, y1: 21, n: 1, w: 2.4 }]);
      const lm = wallMat("apselo", 2 * R2 * Math.sin(Math.PI / n) + 0.01, 19, [{ y0: 3, y1: 16, n: 1, w: 4 }]);
      b.add(quad(p(R1, a1, 19), p(R1, a0, 19), p(R1, a0, 43), p(R1, a1, 43)), hm);
      b.add(quad(p(R2, a1, 0), p(R2, a0, 0), p(R2, a0, 19), p(R2, a1, 19)), lm);
      b.add(quad(p(R2 + 0.5, a1, 19), p(R2 + 0.5, a0, 19), p(R1, a0, 24), p(R1, a1, 24)), slate());
      b.add(tri(p(R1 + 0.6, a1, 43), p(R1 + 0.6, a0, 43), V(134, 60, 0)), slate());
      const am = (a0 + a1) / 2, px = 134 + (R2 + 1) * Math.cos(am), pz = (R2 + 1) * Math.sin(am);
      b.add(boxGeo(V(px - 0.9, 0, pz - 0.9), V(px + 0.9, 27, pz + 0.9)), plainStone());
      pinnacle(b, px, 27, pz, 1.3, 6);
      const p0 = V(px, 25, pz), p1 = p(R1, am, 38), g = new THREE.BoxGeometry(0.9, 0.9, p0.distanceTo(p1));
      b.add(g, plainStone(), new THREE.Matrix4().lookAt(p0, p1, V(0, 1, 0)).setPosition(p0.clone().add(p1).multiplyScalar(0.5)));
    }
    // small ridge turret
    b.add(new THREE.ConeGeometry(1.2, 9, 8).translate(128, 64.5, 0), lead());
  });
  // 1248: the choir's first courses of stone
  const footings = grp(root, (b) => {
    const h = 3.2, m = wallMat("foot", 10, h, []);
    for (const [x0, x1, z0, z1] of [[100, 134, 19.5, 21], [100, 134, -21, -19.5], [100, 101.5, -21, 21]] as const) {
      b.add(quad(V(x0, 0, z1), V(x1, 0, z1), V(x1, h, z1), V(x0, h, z1)), m); b.add(quad(V(x1, 0, z0), V(x0, 0, z0), V(x0, h, z0), V(x1, h, z0)), m);
      b.add(quad(V(x0, 0, z0), V(x0, 0, z1), V(x0, h, z1), V(x0, h, z0)), m); b.add(quad(V(x1, 0, z1), V(x1, 0, z0), V(x1, h, z0), V(x1, h, z1)), m);
      b.add(quad(V(x0, h, z1), V(x1, h, z1), V(x1, h, z0), V(x0, h, z0)), plainStone());
    }
    for (let x = 104; x < 134; x += 7.5) for (const z of [-7.5, 7.5]) b.add(boxGeo(V(x - 1, 0, z - 1), V(x + 1, 1.6, z + 1)), plainStone());
    // stone piles and blocks waiting
    const r = rng(1248);
    for (let i = 0; i < 16; i++) { const x = 114 + r() * 10, z = 22 + r() * 6, s = 0.6 + r() * 0.5; b.add(boxGeo(V(x, 0, z), V(x + s * 1.4, s, z + s)), plainStone()); }
  });
  // 1473-1842: the nave built only to aisle height, under a provisional roof
  const naveLow = grp(root, (b) => {
    gbox(b, "navelo", 24, 100, 0, 13, -21, 21, [{ y0: 3, y1: 11, n: 10, w: 3 }], [{ y0: 3, y1: 11, n: 4, w: 3 }], false);
    roofX(b, 23.5, 100, -21, 21, 13, 21, wallsPlain, 0.8);
    for (let x = 24; x <= 100; x += 7.6) for (const s of [-1, 1]) b.add(boxGeo(V(x - 0.9, 0, s > 0 ? 21 : -22.6), V(x + 0.9, 11, s > 0 ? 22.6 : -21)), plainStone());
  });
  // 1880: the full nave, transept and crossing spire
  const naveFull = grp(root, (b) => {
    basilica(b, "nave", 24, 88, 7.5, 21, 43, 19, 60);
    basilica(b, "nave2", 104, 100.01, 7.5, 21, 43, 19, 60); // (degenerate, keeps the material cache warm)
    gbox(b, "transept", 88, 100, 0, 43, -38, 38, [{ y0: 22, y1: 40, n: 2, w: 3.6 }], [{ y0: 6, y1: 38, n: 1, w: 7 }]);
    roofZ(b, 88, 100, -38, 38, 43, 58, wallMat("trgab", 12, 15, [{ y0: 1, y1: 11, n: 1, w: 3 }]));
    ledge(b, 88, 100, 43, -38, 38, 0.5);
    for (const s of [-1, 1]) for (const dx of [88, 100]) pinnacle(b, dx, 43, s * 38, 2.4, 12);
    b.add(new THREE.CylinderGeometry(2.2, 2.6, 12, 8).translate(94, 64, 0), lead());
    b.add(new THREE.ConeGeometry(2.4, 40, 8).translate(94, 90, 0), lead());
  });
  // west front between the towers, medieval (low) and finished
  const facadeLow = grp(root, (b) => {
    gbox(b, "frontlo", 1, 24, 0, 13, -8, 8, [{ y0: 1, y1: 10, n: 1, w: 6 }], [{ y0: 2, y1: 11, n: 1, w: 3 }], false);
    roofZ(b, 1, 24, -8, 8, 13, 19, wallsPlain);
  });
  // the south tower stump 0..TOP (world.ts scales it in y during the climb); its top (parapet, floor) is separate
  const south = grp(root, (b) => towerBody(b, "stS", ST[0], ST[2], TW, 0, TOP, 4));
  const southTop = grp(root, (b) => {
    const c = TW / 2 - 2.6 + 0.6, y = 0;
    b.add(boxGeo(V(ST[0] - c, y - 0.3, ST[2] - c), V(ST[0] + c, y + 0.05, ST[2] + c)), lam("towerFloor", () => ({ map: beamHD(), color: "#b9a084" })));
    for (const [x0, x1, z0, z1] of [[-c, c, -c, -c + 0.5], [-c, c, c - 0.5, c], [-c, -c + 0.5, -c, c], [c - 0.5, c, -c, c]] as const)
      b.add(boxGeo(V(ST[0] + x0, y, ST[2] + z0), V(ST[0] + x1, y + 1.0, ST[2] + z1)), plainStone());
  });
  const north = grp(root, (b) => towerBody(b, "stN", NT[0], NT[2], TW, 0, 10, 1));
  // the finished towers above the stump: square stages to 98 m, octagon to 112 m, openwork spire + finial to 157 m
  const spires = grp(root, (b) => {
    for (const [cx, cz] of [[ST[0], ST[2]], [NT[0], NT[2]]] as const) {
      if (cz < 0) towerBody(b, "stN2", cx, cz, TW, 10, TOP, 3);
      towerBody(b, "up" + (cz > 0 ? "S" : "N"), cx, cz, TW - 3, TOP, 98, 2);
      const oct = new THREE.CylinderGeometry(7.2, 7.8, 14, 8, 1, true).rotateY(Math.PI / 8).translate(cx, 105, cz);
      b.add(oct, wallMat("oct", 6, 14, [{ y0: 2, y1: 12, n: 1, w: 3 }]));
      ledge(b, cx - 7, cx + 7, 112, cz - 7, cz + 7, 0.3);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; pinnacle(b, cx + 8.2 * Math.cos(a), 98, cz + 8.2 * Math.sin(a), 1.6, 12); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) pinnacle(b, cx + sx * 8.4, 98, cz + sz * 8.4, 2.4, 16);
      // openwork spire: 8 ribs with crockets, a darker see-through skin between them
      const sp = new THREE.ConeGeometry(7.0, 40, 8, 6, true).rotateY(Math.PI / 8).translate(cx, 132, cz);
      b.add(sp, lam("spireSkin", () => ({ map: spireTex(), side: THREE.DoubleSide })));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, p0 = V(cx + 7.4 * Math.cos(a), 112, cz + 7.4 * Math.sin(a)), p1 = V(cx, 152, cz);
        const g = new THREE.BoxGeometry(0.7, 0.7, p0.distanceTo(p1));
        b.add(g, capStone(), new THREE.Matrix4().lookAt(p0, p1, V(0, 1, 0)).setPosition(p0.clone().add(p1).multiplyScalar(0.5)));
        for (let k = 1; k < 7; k++) { const q = p0.clone().lerp(p1, k / 7); b.add(new THREE.ConeGeometry(0.5, 1.3, 4).translate(q.x, q.y + 0.4, q.z), capStone()); }
      }
      // the finial ("Kreuzblume")
      b.add(new THREE.CylinderGeometry(0.6, 0.9, 3, 8).translate(cx, 153.5, cz), capStone());
      for (let i = 0; i < 4; i++) b.add(new THREE.SphereGeometry(0.9, 10, 6).scale(1, 0.55, 1).translate(cx + 1.0 * Math.cos((i * Math.PI) / 2), 154.5, cz + 1.0 * Math.sin((i * Math.PI) / 2)), capStone());
      b.add(new THREE.ConeGeometry(0.7, 2.6, 8).translate(cx, 156.3, cz), capStone());
    }
    gbox(b, "fronthi", 1, 24, 0, 40, -8, 8, [{ y0: 2, y1: 14, n: 1, w: 7 }, { y0: 18, y1: 36, n: 1, w: 6 }], [{ y0: 16, y1: 36, n: 1, w: 4 }], false);
    roofZ(b, 1, 24, -8, 8, 40, 52, wallMat("frgab", 16, 12, [{ y0: 1, y1: 8, n: 1, w: 3 }]));
  });
  // 1842-1868 scaffolds: timber poles and planks up the nave walls and around the stump
  const scaffold = grp(root, (b) => {
    const wood = lam("scaffWood", () => ({ color: "#a47a4c" }));
    const pole = (x: number, z: number, h: number) => b.add(boxGeo(V(x - 0.15, 0, z - 0.15), V(x + 0.15, h, z + 0.15)), wood);
    const plank = (x0: number, x1: number, y: number, z0: number, z1: number) => b.add(boxGeo(V(x0, y, z0), V(x1, y + 0.12, z1)), wood);
    for (const s of [-1, 1]) {
      for (let x = 26; x <= 98; x += 4) { pole(x, s * 23.4, 34); pole(x, s * 25.2, 34); }
      for (let y = 4; y <= 32; y += 4) plank(26, 98, y, s > 0 ? 23.2 : -25.4, s > 0 ? 25.4 : -23.2);
    }
    const c = TW / 2 + 2.2;
    for (let k = -c; k <= c; k += 3.6) for (const [x, z] of [[ST[0] + k, ST[2] + c], [ST[0] + k, ST[2] - c], [ST[0] + c, ST[2] + k], [ST[0] - c, ST[2] + k]] as const) {
      b.add(boxGeo(V(x - 0.15, 44, z - 0.15), V(x + 0.15, TOP + 6, z + 0.15)), wood);
    }
    for (let y = 46; y <= TOP + 4; y += 3.4) for (const s of [-1, 1]) {
      plank(ST[0] - c, ST[0] + c, y, ST[2] + s * c - 0.8, ST[2] + s * c + 0.8);
      b.add(boxGeo(V(ST[0] + s * c - 0.8, y, ST[2] - c), V(ST[0] + s * c + 0.8, y + 0.12, ST[2] + c)), wood);
    }
  });
  return { choir, footings, naveLow, naveFull, south, southTop, north, spires, scaffold, facadeLow };
};
const spireTex = () => ctex("spireSkin", 512, 1024, (g) => {
  g.fillStyle = "#cbbb9c"; g.fillRect(0, 0, 512, 1024);
  g.fillStyle = "#3b4256";
  for (let y = 40; y < 1000; y += 120) for (let x = 20; x < 512; x += 64) {
    g.beginPath(); g.moveTo(x, y + 90); g.lineTo(x, y + 30); g.quadraticCurveTo(x + 22, y, x + 44, y + 30); g.lineTo(x + 44, y + 90); g.fill();
  }
});

// ---------------- the crane ----------------
/** weathered oak (old) / fresh timber (the 1816 replacement jib) / rotten (the 1816 inspection) */
const woodTex = (kind: "old" | "new" | "rot") => ctex("cranewood_" + kind, 256, 512, (g, r) => {
  const base = kind === "new" ? "#c9995e" : "#7a6450";
  g.fillStyle = base; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 26; i++) { // grain
    g.strokeStyle = kind === "new" ? "rgba(120,72,30,0.35)" : "rgba(40,30,22,0.35)"; g.lineWidth = 1 + r() * 3;
    const x = r() * 256; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 10 * (r() - 0.5), 170, x + 14 * (r() - 0.5), 340, x + 8 * (r() - 0.5), 512); g.stroke();
  }
  for (let y = 0; y < 512; y += 128) { g.fillStyle = "rgba(30,22,16,0.7)"; g.fillRect(0, y, 256, 5); }
  if (kind === "rot") for (let i = 0; i < 18; i++) {
    g.fillStyle = r() > 0.5 ? "rgba(52,64,40,0.75)" : "rgba(30,24,18,0.8)";
    g.beginPath(); g.ellipse(r() * 256, r() * 512, 14 + r() * 30, 20 + r() * 50, r(), 0, 6.3); g.fill();
  }
});
const woodMat = (kind: "old" | "new" | "rot") => lam("cw" + kind, () => ({ map: woodTex(kind) }));
const beamBetween = (a: THREE.Vector3, b2: THREE.Vector3, th: number, m: THREE.Material) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(th, th, a.distanceTo(b2)), m);
  mesh.position.copy(a.clone().add(b2).multiplyScalar(0.5)); mesh.lookAt(b2); return mesh;
};
export const JIB_LEN = 20, JIB_PITCH = 0.5; // m, radians above horizontal
export const JIB_PIVOT = V(1.8, 5.0, 0);     // local to the slewing housing
export class Crane {
  root = new THREE.Group();   // at the crane foot (tower top centre), world space
  slew = new THREE.Group();   // turns about y
  base = new THREE.Group(); housing = new THREE.Group(); roof = new THREE.Group(); wheel = new THREE.Group(); wheelAxle = new THREE.Group();
  jib = new THREE.Group();    // pivot at JIB_PIVOT; +x along the jib
  rope: THREE.Mesh; hook = new THREE.Group(); stone: THREE.Mesh;
  jibMeshes: THREE.Mesh[] = [];
  constructor(parent: THREE.Object3D) {
    const old = woodMat("old"), dark = lam("craneDark", () => ({ color: "#4a3a2e" }));
    this.root.position.set(ST[0], TOP, ST[2]);
    // the standing frame: four corner posts and braces on the tower floor (fixed)
    for (const [x, z] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]] as const) {
      this.base.add(beamBetween(V(x, 0, z), V(x * 0.4, 3.2, z * 0.4), 0.45, old));
    }
    this.base.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 3.6, 8).translate(0, 1.8, 0), old));
    // the slewing housing: a timber house with a pitched roof
    const hw = 2.4, hh = 5.2;
    const box = new THREE.Mesh(new THREE.BoxGeometry(2 * hw, hh, 2 * hw).translate(0, 3.2 + hh / 2, 0), old);
    this.housing.add(box);
    for (const y of [3.2, 3.2 + hh]) this.housing.add(new THREE.Mesh(new THREE.BoxGeometry(2 * hw + 0.3, 0.3, 2 * hw + 0.3).translate(0, y, 0), dark));
    for (const [x, z] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]] as const) this.housing.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, hh, 0.32).translate(x, 3.2 + hh / 2, z), dark));
    const roofG = new THREE.BufferGeometry(), y0 = 3.2 + hh, yr = y0 + 2.6, o = 0.5;
    roofG.setAttribute("position", new THREE.Float32BufferAttribute([
      -hw - o, y0, hw + o, hw + o, y0, hw + o, hw + o, yr, 0, -hw - o, y0, hw + o, hw + o, yr, 0, -hw - o, yr, 0,
      hw + o, y0, -hw - o, -hw - o, y0, -hw - o, -hw - o, yr, 0, hw + o, y0, -hw - o, -hw - o, yr, 0, hw + o, yr, 0,
      -hw, y0, -hw, -hw, y0, hw, -hw, yr, 0, hw, y0, hw, hw, y0, -hw, hw, yr, 0,
    ], 3));
    roofG.setAttribute("uv", new THREE.Float32BufferAttribute(Array(36).fill(0).map((_, i) => [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1][i % 12]), 2));
    roofG.computeVertexNormals();
    this.roof.add(new THREE.Mesh(roofG, lam("craneRoof", () => ({ map: roofHD("#6f6258", false), side: THREE.DoubleSide }))));
    // the treadwheel on the housing's side (axis along x): two rims, spokes, treads
    const R = 2.5, wm = lam("wheelWood", () => ({ color: "#8a6a4c" }));
    for (const x of [-0.7, 0.7]) this.wheelAxle.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 6, 28).rotateY(Math.PI / 2).translate(x, 0, 0), wm));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (const x of [-0.7, 0.7]) this.wheelAxle.add(beamBetween(V(x, 0, 0), V(x, R * Math.sin(a), R * Math.cos(a)), 0.14, wm));
    }
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; this.wheelAxle.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.26).translate(0, R * Math.sin(a), R * Math.cos(a)).rotateX(0), wm)); }
    this.wheelAxle.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.8, 8).rotateZ(Math.PI / 2), dark));
    this.wheel.position.set(0, 3.2 + R + 0.3, -hw - 1.1);
    this.wheel.rotation.y = Math.PI / 2; // axle across the housing side
    this.wheel.add(this.wheelAxle);
    // the jib ("Schnabel"): a long beam with a brace and a pulley head
    const jm = old;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(JIB_LEN, 0.6, 0.6).translate(JIB_LEN / 2, 0, 0), jm);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(JIB_LEN * 0.45, 0.4, 0.4).translate(JIB_LEN * 0.225, 0, 0), jm);
    brace.position.set(0.6, -2.4, 0); brace.rotation.z = 0.32;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 14).rotateX(Math.PI / 2).translate(JIB_LEN, 0, 0), dark);
    this.jib.add(beam, brace, head); this.jibMeshes = [beam, brace];
    this.jib.position.copy(JIB_PIVOT); this.jib.rotation.z = JIB_PITCH;
    // rope + hook + a stone block (rope hangs in world-vertical; posed in world.ts)
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 5).translate(0, -0.5, 0), dark);
    this.hook.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.08, 6, 12, Math.PI * 1.4), dark));
    this.stone = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 0.9).translate(0, -0.9, 0), plainStone());
    this.hook.add(this.stone);
    this.slew.add(this.housing, this.roof, this.wheel, this.jib);
    this.root.add(this.base, this.slew, this.rope, this.hook);
    this.root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    parent.add(this.root);
  }
  /** jib timber: old / new / rot */
  jibWood(kind: "old" | "new" | "rot") { const m = woodMat(kind); for (const j of this.jibMeshes) j.material = m; }
  /** world position of the jib's pulley head */
  tip(out = new THREE.Vector3()) { this.root.updateMatrixWorld(true); return out.set(JIB_LEN, 0, 0).applyMatrix4(this.jib.matrixWorld); }
}
export const towerTopY = (h: number) => h;
export type { V3 };
