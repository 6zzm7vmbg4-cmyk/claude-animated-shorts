// Berlin, 9 November 1989, as one three.js scene: sky, the railway cut with the Wall on both rims, the Boesebruecke
// (steel arch bridge of Bornholmer Strasse) with the GDR checkpoint at its east end (booths, canopy, floodlights, the
// barrier), tenement streets on both sides, the TV tower far off; and three lit interior sets far from the street:
// the press room of the International Press Centre, a corridor, a West Berlin living room. update(id, f, camera)
// poses everything for shot `id` at frame f (a pure function of id + f).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, Kit, Ray, kitClone, house, prop, setSight, block } from "./build";
import { ctex, cobbleHD, stoneHD, cloudHD, rep, beam, rng } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHOTS, camAt, V3, FOREGROUND, ShotDef, SID, BAR_Z, BAR_X0, BAR_LEN, BAR_Y, BOOTH, CANOPY_Z0, CANOPY_Z1, CANOPY_Y,
  WALL_E, WALL_W, CUT_Z, CUT_Y, BRIDGE_HW, TVTOWER, PR, TABLE_Z, SEAT_Z, CORR, LR, TVCAM, gateAt,
} from "./story";

// ---------------- assets ----------------
const KENNEY = ["plant_bushDetailed", "plant_bush", "lantern", "cart"];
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
const asphaltTex = () => ctex("asphalt", 512, 512, (g, r) => {
  g.fillStyle = "#6c6a72"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "20,20,30"},${0.04 + r() * 0.05})`; g.fillRect(r() * 512, r() * 512, 2 + r() * 4, 2 + r() * 4); }
  for (let i = 0; i < 6; i++) { g.strokeStyle = "rgba(30,30,40,0.25)"; g.lineWidth = 3; g.beginPath(); g.moveTo(r() * 512, r() * 512); g.lineTo(r() * 512, r() * 512); g.stroke(); }
});
/** the Wall seen from the West: grey-white concrete panels with seams and bright 1980s graffiti */
const wallTex = (graffiti: boolean) => ctex("wall" + (graffiti ? "G" : "P"), 1024, 512, (g, r) => {
  g.fillStyle = "#d9d6cc"; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(90,90,100,${0.03 + r() * 0.05})`; g.beginPath(); g.ellipse(r() * 1024, r() * 512, 20 + r() * 60, 8 + r() * 30, 0, 0, 6.3); g.fill(); }
  if (graffiti) {
    const cols = ["#e8452c", "#f2c230", "#3a8fd8", "#5fbf4a", "#d84a9a", "#ff8a1e", "#7a4ad8"];
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = cols[i % cols.length]; g.lineWidth = 10 + r() * 18; g.lineCap = "round";
      const x = r() * 1024, y = 120 + r() * 340;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) g.quadraticCurveTo(x + (r() - 0.3) * 160, y + (r() - 0.5) * 140, x + (k + 1) * (30 + r() * 40), y + (r() - 0.5) * 80);
      g.stroke();
    }
    for (let i = 0; i < 6; i++) { g.fillStyle = cols[(i * 3) % cols.length]; g.beginPath(); g.ellipse(r() * 1024, 200 + r() * 250, 30 + r() * 50, 24 + r() * 40, 0, 0, 6.3); g.fill(); g.lineWidth = 6; g.strokeStyle = "#241726"; g.stroke(); }
  }
  g.fillStyle = "rgba(60,60,70,0.55)"; for (let x = 0; x <= 1024; x += 128) g.fillRect(x - 3, 0, 6, 512);
});
const sandTex = () => ctex("sand", 512, 512, (g, r) => {
  g.fillStyle = "#c9b28a"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(120,95,60,${0.08 + r() * 0.1})`; g.lineWidth = 2; const y = r() * 512; g.beginPath(); g.moveTo(0, y); g.lineTo(512, y + (r() - 0.5) * 6); g.stroke(); }
});
const stripeTex = () => ctex("stripes", 512, 64, (g) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#f4f1ea" : "#d8343a"; g.fillRect(i * 64, 0, 64, 64); }
});
const wallpaperTex = () => ctex("wallpaper", 512, 512, (g) => {
  g.fillStyle = "#e3c58a"; g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#cf9f5a"; for (let y = 0; y < 512; y += 64) for (let x = (y / 64) % 2 ? 32 : 0; x < 512; x += 64) { g.beginPath(); g.ellipse(x, y, 14, 18, 0, 0, 6.3); g.fill(); }
});
const curtainTex = () => ctex("curtain", 512, 512, (g) => {
  for (let x = 0; x < 512; x += 32) { const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, "#4f78a8"); gr.addColorStop(0.5, "#6f98c8"); gr.addColorStop(1, "#43699a"); g.fillStyle = gr; g.fillRect(x, 0, 32, 512); }
});
const nightWinTex = () => ctex("nightWin", 256, 256, (g, r) => {
  g.fillStyle = "#1a2650"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) { g.fillStyle = r() > 0.5 ? "#ffd27a" : "#ffe9b0"; g.fillRect(r() * 240, 120 + r() * 120, 8, 10); }
  g.fillStyle = "#e9e2d0"; g.fillRect(124, 0, 8, 256); g.fillRect(0, 124, 256, 8);
});
const smokeTex = () => ctex("smoke", 256, 256, (g) => {
  for (const [x, y, rr, c] of [[90, 150, 60, "#8f8d96"], [150, 120, 70, "#a3a1aa"], [170, 165, 55, "#8f8d96"], [120, 100, 50, "#b4b2ba"]] as const) {
    g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rr, rr * 0.85, 0, 0, 6.3); g.fill();
  }
});

/** every lens position of the film looking at its subject (houses that block one are left out) */
const sightLines = (): Ray[] => {
  const out: Ray[] = [];
  for (const s of SHOTS) for (let f = s.a - 8; f < s.b + 8; f += 2) {
    const c = camAt(s.id, Math.max(0, f)), o = V(...c.pos), look = V(...c.look);
    if (o.x > 500) continue; // interior sets
    const fw = look.clone().sub(o), len = fw.length();
    fw.normalize();
    const rt = fw.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fw);
    const ty = Math.tan((c.fov * Math.PI) / 360), tx = ty * (9 / 16);
    for (const [sx, sy] of [[0, 0], [-0.6, 0], [0.6, 0], [0, 0.6], [0, -0.4]])
      out.push({ o, d: fw.clone().addScaledVector(rt, sx * tx).addScaledVector(up, sy * ty), len, core: sx === 0 && sy === 0 });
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
/** vertical quad facing +z (or -z with back), x0..x1, y0..y1 at z */
const quadZ = (x0: number, x1: number, y0: number, y1: number, z: number, u = 1, v = 1, back = false) => {
  const g = new THREE.BufferGeometry(), P = back ? [x1, y0, z, x0, y0, z, x0, y1, z, x1, y0, z, x0, y1, z, x1, y1, z] : [x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z];
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(Array(6).fill([0, 0, back ? -1 : 1]).flat(), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
};
/** vertical quad facing +x (or -x), z0..z1, y0..y1 at x */
const quadX = (z0: number, z1: number, y0: number, y1: number, x: number, u = 1, v = 1, back = false) => {
  const g = new THREE.BufferGeometry(), P = back ? [x, y0, z0, x, y0, z1, x, y1, z1, x, y0, z0, x, y1, z1, x, y1, z0] : [x, y0, z1, x, y0, z0, x, y1, z0, x, y0, z1, x, y1, z0, x, y1, z1];
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(Array(6).fill([back ? -1 : 1, 0, 0]).flat(), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
};
const beamMesh = (a: THREE.Vector3, b: THREE.Vector3, th: number) => {
  const g = new THREE.BoxGeometry(th, a.distanceTo(b), th);
  const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()), V(1, 1, 1));
  return g.applyMatrix4(m);
};
const glow = (c: string, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false });

/** the arch height of the bridge truss over the deck at z */
const archY = (z: number) => 6.2 * (1 - (z / 36) ** 2);

export class World {
  root = new THREE.Group();
  underFlood = false;
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden" | "night", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private boom = new THREE.Group();
  private nightGlow: THREE.Object3D[] = [];
  private tally: THREE.Mesh;
  private smoke: { m: THREE.Mesh; mat: THREE.MeshLambertMaterial; top: V3; k: number }[] = [];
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
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)), night: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.night.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    // ---- ground: streets on both sides, the railway cut with the death strip ----
    const b = new Batch(), r = rng(1989);
    const asph = lam("asphalt", () => ({ map: rep(asphaltTex(), 1, 1) }));
    const walk = lam("walkHD", () => ({ map: stoneHD("walkHD", ["#c9c3b8", "#c1bbb0", "#d1cbc0", "#bab3a6"], "#9a9488") }));
    const cob = lam("cobbleHD", () => ({ map: cobbleHD(), color: "#b9b2a8" }));
    const sand = lam("sand", () => ({ map: rep(sandTex(), 1, 1) }));
    const retain = lam("retain", () => ({ map: stoneHD("retainHD", ["#9c9488", "#948c80", "#a39b8f", "#8c8478"], "#6f675c") }));
    for (const sgn of [1, -1]) {
      const z0 = sgn > 0 ? CUT_Z : -600, z1 = sgn > 0 ? 600 : -CUT_Z;
      b.add(quadUp(-600, 600, z0, z1, 300, (z1 - z0) / 2), cob);                       // yards / squares
      b.add(quadUp(-BRIDGE_HW, BRIDGE_HW, z0, z1, 4, (z1 - z0) / 4, 0.02), asph);        // Bornholmer Strasse
      for (const sx of [-1, 1]) b.add(quadUp(sx > 0 ? BRIDGE_HW : -BRIDGE_HW - 4, sx > 0 ? BRIDGE_HW + 4 : -BRIDGE_HW, z0, z1, 2, (z1 - z0) / 2, 0.12), walk);
    }
    // the cut: floor (sand + gravel, tracks), retaining walls
    b.add(quadUp(-600, 600, -CUT_Z, CUT_Z, 120, 14, CUT_Y), sand);
    b.add(quadZ(-600, 600, CUT_Y, 0, -CUT_Z, 300, 3.5), retain);
    b.add(quadZ(-600, 600, CUT_Y, 0, CUT_Z, 300, 3.5, true), retain);
    const rail = lam("rail", () => ({ color: "#5a5660" })), sleeper = lam("sleeper", () => ({ color: "#6a5040" }));
    for (const tz of [-18, -12, 8, 14]) {
      for (const dz of [-0.72, 0.72]) b.add(boxGeo(V(-600, CUT_Y, tz + dz - 0.06), V(600, CUT_Y + 0.18, tz + dz + 0.06)), rail);
      for (let x = -300; x < 300; x += 2.4) b.add(boxGeo(V(x, CUT_Y - 0.02, tz - 1.2), V(x + 0.3, CUT_Y + 0.06, tz + 1.2)), sleeper);
    }
    // ---- the Wall on both rims (east: hinterland wall, west: border wall, graffiti facing the West) ----
    const wallP = lam("wallP", () => ({ map: wallTex(false) })), wallG = lam("wallG", () => ({ map: wallTex(true) })), pipe = lam("wallPipe", () => ({ color: "#d6d3ca" }));
    for (const [zw, gap] of [[WALL_E, 13.5], [WALL_W, 9.5]] as const) {
      for (const [xa, xb] of [[-420, -gap], [gap, 420]]) {
        const front = zw < 0 ? wallG : wallP; // the face toward -z (the West) of the west wall carries the graffiti
        b.add(quadZ(xa, xb, 0, 3.4, zw - 0.12, (xb - xa) / 9.6, 1, true), front);
        b.add(quadZ(xa, xb, 0, 3.4, zw + 0.12, (xb - xa) / 9.6, 1), wallP);
        b.add(boxGeo(V(xa, 3.3, zw - 0.12), V(xb, 3.42, zw + 0.12)), pipe);
        b.add(new THREE.CylinderGeometry(0.28, 0.28, xb - xa, 10, 1, true).rotateZ(Math.PI / 2).translate((xa + xb) / 2, 3.6, zw), pipe);
      }
    }
    // death-strip lamps along the cut and a watchtower
    const post = lam("lampPost", () => ({ color: "#4a4e58" })), glowM = glow("#ffcf86", 3.2);
    for (let x = -300; x <= 300; x += 32) for (const z of [-28, 28]) {
      if (Math.abs(x) < 14) continue;
      b.add(boxGeo(V(x - 0.12, CUT_Y, z - 0.12), V(x + 0.12, CUT_Y + 11, z + 0.12)), post);
      b.add(boxGeo(V(x - 0.12, CUT_Y + 10.8, z - 1.4 * Math.sign(z)), V(x + 0.12, CUT_Y + 11.0, z)), post);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.4), glowM); h.position.set(x, CUT_Y + 10.7, z - 1.3 * Math.sign(z)); h.layers.set(NOINK); this.nightGlow.push(h); R.add(h);
    }
    { // BT-11 watchtower in the strip
      const tw = lam("tower", () => ({ color: "#d8d4c8" })), dark = lam("towerWin", () => ({ color: "#2a3040" }));
      const [tx, tz] = [-46, 20];
      b.add(boxGeo(V(tx - 0.65, CUT_Y, tz - 0.65), V(tx + 0.65, CUT_Y + 9, tz + 0.65), 2), tw);
      b.add(boxGeo(V(tx - 1.3, CUT_Y + 9, tz - 1.3), V(tx + 1.3, CUT_Y + 11.2, tz + 1.3), 2), tw);
      for (const s of [-1, 1]) { b.add(quadZ(tx - 1.0, tx + 1.0, CUT_Y + 9.7, CUT_Y + 10.8, tz + s * 1.31, 1, 1, s < 0), dark); b.add(quadX(tz - 1.0, tz + 1.0, CUT_Y + 9.7, CUT_Y + 10.8, tx + s * 1.31, 1, 1, s < 0), dark); }
      b.add(boxGeo(V(tx - 1.5, CUT_Y + 11.2, tz - 1.5), V(tx + 1.5, CUT_Y + 11.45, tz + 1.5)), lam("towerRoof", () => ({ color: "#5a5e68" })));
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.5, 12), glow("#fff2c8", 4)); sl.position.set(tx, CUT_Y + 11.7, tz); sl.layers.set(NOINK); this.nightGlow.push(sl); R.add(sl);
    }
    // ---- the Boesebruecke: deck, sidewalks, railings, two riveted arch trusses, piers ----
    const steel = twoTone(new THREE.MeshLambertMaterial({ color: "#5d7270" }), 0.12);
    b.add(boxGeo(V(-BRIDGE_HW - 4, -1.3, -CUT_Z - 1), V(BRIDGE_HW + 4, 0.0, CUT_Z + 1)), steel);
    b.add(quadUp(-BRIDGE_HW, BRIDGE_HW, -CUT_Z - 1, CUT_Z + 1, 4, 18, 0.02), asph);
    for (const sx of [-1, 1]) b.add(quadUp(sx > 0 ? BRIDGE_HW : -BRIDGE_HW - 4, sx > 0 ? BRIDGE_HW + 4 : -BRIDGE_HW, -CUT_Z - 1, CUT_Z + 1, 2, 36, 0.14), walk);
    const truss: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      const x = sx * (BRIDGE_HW + 0.3);
      let prev: THREE.Vector3 | null = null;
      for (let z = -36; z <= 36.01; z += 3) {
        const top = V(x, 0.4 + archY(z), z), bot = V(x, 0.1, z);
        if (prev) { truss.push(beamMesh(prev, top, 0.45)); truss.push(beamMesh(V(x, 0.15, z - 3), bot, 0.35)); truss.push(beamMesh(V(x, 0.15, z - 3), top, 0.16)); }
        truss.push(beamMesh(bot, top, 0.2));
        prev = top;
      }
      for (const z of [-12, 12]) truss.push(new THREE.BoxGeometry(1.6, -CUT_Y - 1.3, 2.4).translate(x * 0.6, (CUT_Y - 1.3) / 2, z));
      // railing along the outer sidewalk edge
      truss.push(new THREE.BoxGeometry(0.08, 0.08, 72).translate(sx * (BRIDGE_HW + 3.9), 1.1, 0));
      for (let z = -35; z <= 35; z += 1.5) truss.push(new THREE.BoxGeometry(0.05, 1.0, 0.05).translate(sx * (BRIDGE_HW + 3.9), 0.6, z));
    }
    for (const g of truss) b.add(g, steel);
    // bridge lamps
    for (const z of [-24, -8, 8, 24]) for (const sx of [-1, 1]) {
      b.add(boxGeo(V(sx * (BRIDGE_HW + 3.5) - 0.08, 0, z - 0.08), V(sx * (BRIDGE_HW + 3.5) + 0.08, 5.5, z + 0.08)), post);
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), glowM); h.position.set(sx * (BRIDGE_HW + 3.2), 5.5, z); h.layers.set(NOINK); this.nightGlow.push(h); R.add(h);
    }
    // ---- the checkpoint (GUeSt Bornholmer Strasse) ----
    const boothM = lam("booth", () => ({ color: "#e6e2d6" })), canopyM = lam("canopy", () => ({ color: "#d9d6cc" })), winM = glow("#ffe0a0", 2.2);
    for (const sx of [-1, 1]) {
      const [bx, , bz] = BOOTH, x = sx * bx;
      b.add(boxGeo(V(x - 1.3, 0, bz - 1.25), V(x + 1.3, 2.6, bz + 1.25), 2), boothM);
      b.add(boxGeo(V(x - 1.45, 2.6, bz - 1.4), V(x + 1.45, 2.85, bz + 1.4)), lam("boothRoof", () => ({ color: "#5a5e68" })));
      const wx = x - sx * 1.31;
      const w = new THREE.Mesh(quadX(bz - 0.9, bz + 0.9, 1.0, 2.1, wx, 1, 1, sx > 0), winM); w.layers.set(NOINK); this.nightGlow.push(w); R.add(w);
      b.add(boxGeo(V(Math.min(wx, wx - sx * 0.35), 0.95, bz - 0.9), V(Math.max(wx, wx - sx * 0.35), 1.02, bz + 0.9)), lam("counter", () => ({ color: "#8a7a6a" }))); // window counter
    }
    b.add(boxGeo(V(-12.5, CANOPY_Y, CANOPY_Z0), V(12.5, CANOPY_Y + 0.6, CANOPY_Z1), 3), canopyM);
    for (const x of [-11.5, 0, 11.5]) for (const z of [CANOPY_Z0 + 0.6, CANOPY_Z1 - 0.6]) if (x !== 0) b.add(boxGeo(V(x - 0.2, 0, z - 0.2), V(x + 0.2, CANOPY_Y, z + 0.2)), post);
    for (let z = CANOPY_Z0 + 1.5; z < CANOPY_Z1; z += 3) for (let x = -9; x <= 9; x += 4.5) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.5), glow("#fff4d8", 1.6)); l.position.set(x, CANOPY_Y - 0.03, z); l.layers.set(NOINK); this.nightGlow.push(l); R.add(l); }
    // floodlight masts
    for (const [x, z] of [[-14, 42], [14, 42], [-14, 62], [14, 62]]) {
      b.add(boxGeo(V(x - 0.15, 0, z - 0.15), V(x + 0.15, 12, z + 0.15)), post);
      const h = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.5), glow("#fff0cc", 3.4)); h.position.set(x, 12, z); h.layers.set(NOINK); this.nightGlow.push(h); R.add(h);
    }
    // the barrier: pivot post + striped boom (animated)
    b.add(boxGeo(V(BAR_X0 - 0.35, 0, BAR_Z - 0.35), V(BAR_X0 + 0.35, 1.25, BAR_Z + 0.35)), lam("barPost", () => ({ color: "#d8343a" })));
    b.add(boxGeo(V(BAR_X0 + BAR_LEN - 0.12, 0, BAR_Z - 0.12), V(BAR_X0 + BAR_LEN + 0.12, 0.95, BAR_Z + 0.12)), post); // rest fork
    const boomM = lam("boom", () => ({ map: rep(stripeTex(), 3, 1) }));
    const boom = new THREE.Mesh(new THREE.BoxGeometry(BAR_LEN, 0.18, 0.18).translate(BAR_LEN / 2, 0, 0), boomM);
    boom.castShadow = true; this.boom.add(boom); this.boom.position.set(BAR_X0, BAR_Y, BAR_Z); R.add(this.boom);
    // low fences guiding the lanes
    for (const sx of [-1, 1]) for (let z = 45; z < 62; z += 2.2) b.add(boxGeo(V(sx * 11.8 - 0.04, 0, z), V(sx * 11.8 + 0.04, 1.1, z + 2)), post);
    // ---- the TV tower, far off (East Berlin landmark), unaffected by fog so it reads as a silhouette ----
    {
      const tvM = new THREE.MeshLambertMaterial({ color: "#b9b8c4", fog: false }), ballM = new THREE.MeshLambertMaterial({ color: "#a9aec0", fog: false });
      const [tx, , tz] = TVTOWER;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 6, 200, 16).translate(tx, 100, tz), tvM);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 16).translate(tx, 205, tz), ballM);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.6, 60, 8).translate(tx, 250, tz), tvM);
      for (const m of [shaft, ball, ant]) { m.layers.set(NOINK); R.add(m); }
      const red = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), glow("#ff4030", 5)); red.position.set(tx, 281, tz); red.layers.set(NOINK); this.nightGlow.push(red); R.add(red);
    }
    b.build(R);

    // ---- town: Prenzlauer Berg (east) and Wedding (west), 5-storey tenements ----
    setSight(sightLines());
    const tb = new Batch();
    const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length) % a.length];
    const styles = [0, 1, 2, 4, 5, 6, 7];
    for (const sz of [1, -1]) {
      // rows facing the cut
      for (const sx of [-1, 1]) {
        let x = BRIDGE_HW + 5.5;
        while (x < 240) {
          const w = pick([8, 9, 10]), h = pick([14, 15.4, 16.8]);
          house(tb, sx * (x + w / 2), sz * (CUT_Z + 22), sz > 0 ? Math.PI : 0, w, 12, h, pick(styles));
          x += w + 0.05;
        }
      }
      // along Bornholmer Strasse, fronts on the sidewalks
      for (const sx of [-1, 1]) {
        let z = CUT_Z + 30 + (sz > 0 ? 6 : 0);
        while (z < 300) {
          const w = pick([8, 9, 10]), h = pick([14, 15.4, 16.8]);
          if (!(sz > 0 && z < 70)) house(tb, sx * (BRIDGE_HW + 4 + 6), sz * (z + w / 2), sx > 0 ? -Math.PI / 2 : Math.PI / 2, w, 12, h, pick(styles));
          z += w + 0.05;
        }
      }
      // back rows for the aerial
      for (const zr of [90, 120, 150, 185]) for (const sx of [-1, 1]) {
        let x = 24 + r() * 6;
        while (x < 260) {
          const w = pick([8, 9, 10]), h = pick([14, 15.4, 16.8]);
          if (r() > 0.12) house(tb, sx * (x + w / 2), sz * zr, sz > 0 ? Math.PI : 0, w, 12, h, pick(styles));
          x += w + 0.3 + r() * 3;
        }
      }
    }
    // the checkpoint's back buildings on the east side (offices)
    block(tb, -22, 52, Math.PI / 2, 14, 8, 6, "office", false);
    block(tb, 22, 52, -Math.PI / 2, 14, 8, 6, "office2", false);
    // street lamps along the street on both sides
    for (let z = 66; z < 260; z += 18) for (const sx of [-1, 1]) for (const sz of [1, -1]) {
      prop(tb, kit, "lantern", sx * (BRIDGE_HW + 0.8), 0, sz * z, 4.2);
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), glow("#ffc070", 3.0)); h.position.set(sx * (BRIDGE_HW + 0.8), 4.05, sz * z); h.layers.set(NOINK); this.nightGlow.push(h); R.add(h);
    }
    tb.build(R);
    setSight([]);

    // chimney smoke over the roofs (November coal heating in East Berlin)
    const smokeT = smokeTex();
    for (const [top3, nk] of [[[-60, 24, 120], 6], [[50, 24, 150], 6]] as const)
      for (let k = 0; k < nk; k++) {
        const mat = new THREE.MeshLambertMaterial({ map: smokeT, transparent: true, depthWrite: false });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.layers.set(NOINK);
        this.smoke.push({ m, mat, top: top3 as unknown as V3, k: k / nk }); R.add(m);
      }

    // ---- interior sets (no shadow casting: the sun would black them out) ----
    const ib = new Batch();
    this.tally = this.buildInteriors(ib);
    ib.build(R, false);
    R.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.position.x > 500) o.castShadow = false; });

    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private buildInteriors(ib: Batch) {
    const R = this.root;
    const wallM = lam("prWall", () => ({ color: "#e6dcc4" })), floorM = lam("prFloor", () => ({ map: rep(beam(), 4, 4), color: "#b07a52" }));
    const ceilM = lam("prCeil", () => ({ color: "#efe9dc" })), curtain = lam("prCurtain", () => ({ map: rep(curtainTex(), 4, 1) }));
    const tableM = lam("prTable", () => ({ color: "#3f5a86" })), topM = lam("prTop", () => ({ color: "#d9c9a8" })), dark = lam("prDark", () => ({ color: "#2a2a30" }));
    const lampM = glow("#fff6e0", 1.6);
    // press room: x 992..1008, z -6..8, h 4.6
    const [px, , pz] = PR, x0 = px - 8, x1 = px + 8, z0 = pz - 6, z1 = pz + 8, H = 4.6;
    ib.add(quadUp(x0, x1, z0, z1, 6, 6, 0), floorM);
    ib.add(quadZ(x0, x1, 0, H, z0, 4, 1), curtain);
    ib.add(quadZ(x0, x1, 0, H, z1, 1, 1, true), wallM);
    ib.add(quadX(z0, z1, 0, H, x0), wallM); ib.add(quadX(z0, z1, 0, H, x1, 1, 1, true), wallM);
    const ceil = quadUp(x0, x1, z0, z1, 1, 1, H); ceil.rotateX(Math.PI); ceil.translate(0, 2 * H, z0 + z1); ib.add(ceil, ceilM);
    for (let x = x0 + 2; x < x1; x += 4) for (let z = z0 + 2; z < z1; z += 4) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.6), lampM); l.position.set(x, H - 0.05, z); l.layers.set(NOINK); R.add(l); }
    // the emblem panel behind the podium (plain disc, no insignia)
    ib.add(new THREE.CircleGeometry(0.7, 32).translate(px, 3.2, z0 + 0.02), lam("prEmblem", () => ({ color: "#e9d9a0" })));
    // podium table with a blue skirt
    ib.add(boxGeo(V(px - 3.6, 0, TABLE_Z - 0.5), V(px + 3.6, 0.74, TABLE_Z + 0.5)), tableM);
    ib.add(boxGeo(V(px - 3.65, 0.74, TABLE_Z - 0.55), V(px + 3.65, 0.78, TABLE_Z + 0.55)), topM);
    // microphones on the table in front of Schabowski
    for (const [mx, mz] of [[px - 0.35, TABLE_Z + 0.1], [px - 0.12, TABLE_Z + 0.25], [px + 0.12, TABLE_Z + 0.2], [px + 0.36, TABLE_Z + 0.05], [px + 2.1, TABLE_Z + 0.1], [px - 2.1, TABLE_Z + 0.1]]) {
      ib.add(new THREE.CylinderGeometry(0.06, 0.08, 0.03, 10).translate(mx, 0.795, mz), dark);
      ib.add(beamMesh(V(mx, 0.8, mz), V(mx, 1.05, mz - 0.16), 0.025), dark);
      ib.add(new THREE.SphereGeometry(0.045, 10, 8).translate(mx, 1.07, mz - 0.18), dark);
    }
    // water glasses
    for (const gx of [px - 1.0, px - 2.6]) ib.add(new THREE.CylinderGeometry(0.04, 0.035, 0.12, 10).translate(gx, 0.84, TABLE_Z + 0.2), lam("glass", () => ({ color: "#cfe3ee" })));
    // reporters' chairs (rows at z 0.6 .. 5)
    const chairM = lam("prChair", () => ({ color: "#7a4a3a" }));
    for (const z of [0.6, 2.0, 3.4, 4.8]) for (let x = px - 5.2; x <= px + 5.3; x += 1.3) {
      ib.add(boxGeo(V(x - 0.24, 0.38, z - 0.05), V(x + 0.24, 0.44, z + 0.45)), chairM);
      ib.add(boxGeo(V(x - 0.24, 0.44, z + 0.4), V(x + 0.24, 0.95, z + 0.46)), chairM);
      for (const [dx, dz] of [[-0.2, 0], [0.2, 0], [-0.2, 0.4], [0.2, 0.4]]) ib.add(boxGeo(V(x + dx - 0.02, 0, z + dz - 0.02), V(x + dx + 0.02, 0.38, z + dz + 0.02)), dark);
    }
    // the GDR TV camera on its tripod, red light on top
    const [cx, , cz] = TVCAM;
    for (const a of [0, 2.1, 4.2]) ib.add(beamMesh(V(cx + 0.55 * Math.sin(a), 0, cz + 0.55 * Math.cos(a)), V(cx, 1.15, cz), 0.04), dark);
    const camM = lam("tvcam", () => ({ color: "#8a8e98" }));
    const body = new THREE.BoxGeometry(0.42, 0.42, 0.75), lens = new THREE.CylinderGeometry(0.11, 0.13, 0.3, 14).rotateX(Math.PI / 2);
    const yaw = Math.atan2(px - cx, (-4.3) - cz), m = new THREE.Matrix4().compose(V(cx, 1.38, cz), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(1, 1, 1));
    ib.add(body, camM, m); ib.add(lens, dark, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.5)));
    const tally = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), glow("#ff2a1a", 6)); tally.position.set(cx, 1.66, cz); tally.layers.set(NOINK); R.add(tally);
    // ---- corridor (handoff): along x at CORR, walls at z = -1.8 and z = 4 ----
    const [qx, , qz] = CORR, cw = lam("corrWall", () => ({ color: "#d9cfae" })), door = lam("corrDoor", () => ({ color: "#7a5236" }));
    ib.add(quadUp(qx - 10, qx + 10, qz - 1.8, qz + 4, 8, 3, 0), lam("corrFloor", () => ({ map: rep(beam(), 8, 3), color: "#8a5a3a" })));
    ib.add(quadZ(qx - 10, qx + 10, 0, 3.4, qz - 1.8, 1, 1), cw);
    ib.add(quadZ(qx - 10, qx + 10, 0, 3.4, qz + 4, 1, 1, true), cw);
    ib.add(boxGeo(V(qx - 10, 0, qz - 1.8), V(qx + 10, 1.0, qz - 1.75)), lam("corrDado", () => ({ color: "#6a7a5a" })));
    ib.add(boxGeo(V(qx + 0.9, 0, qz - 1.82), V(qx + 2.1, 2.3, qz - 1.74)), door);
    ib.add(boxGeo(V(qx - 3.6, 0, qz - 1.82), V(qx - 2.4, 2.3, qz - 1.74)), door);
    const cc = quadUp(qx - 10, qx + 10, qz - 1.8, qz + 4, 1, 1, 3.4); cc.rotateX(Math.PI); cc.translate(0, 6.8, 2 * qz + 2.2); ib.add(cc, ceilM);
    for (const x of [qx - 4, qx, qx + 4]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), lampM); l.position.set(x, 3.15, qz + 1); l.layers.set(NOINK); R.add(l); }
    // ---- West Berlin living room ----
    const [lx, , lz] = LR, wp = lam("lrWall", () => ({ map: rep(wallpaperTex(), 3, 2) }));
    ib.add(quadUp(lx - 4, lx + 4, lz - 4, lz + 3, 4, 4, 0), lam("lrFloor", () => ({ color: "#8a5a6a" })));
    ib.add(quadZ(lx - 4, lx + 4, 0, 2.7, lz - 4, 1, 1), wp);
    ib.add(quadZ(lx - 4, lx + 4, 0, 2.7, lz + 3, 1, 1, true), wp);
    ib.add(quadX(lz - 4, lz + 3, 0, 2.7, lx - 4), wp); ib.add(quadX(lz - 4, lz + 3, 0, 2.7, lx + 4, 1, 1, true), wp);
    const lc = quadUp(lx - 4, lx + 4, lz - 4, lz + 3, 1, 1, 2.7); lc.rotateX(Math.PI); lc.translate(0, 5.4, 2 * lz - 1); ib.add(lc, ceilM);
    const win = new THREE.Mesh(quadX(lz - 1.4, lz + 0.4, 1.0, 2.2, lx - 3.98), lam("nightWin", () => ({ map: nightWinTex() }))); R.add(win);
    const sofa = lam("sofa", () => ({ color: "#5a7a4a" }));
    ib.add(boxGeo(V(lx - 1.6, 0, lz + 0.9), V(lx + 1.0, 0.42, lz + 1.8)), sofa);
    ib.add(boxGeo(V(lx - 1.6, 0.42, lz + 1.6), V(lx + 1.0, 0.95, lz + 1.9)), sofa);
    for (const s of [-1.7, 1.0]) ib.add(boxGeo(V(lx + s, 0, lz + 0.9), V(lx + s + 0.15, 0.62, lz + 1.9)), sofa);
    ib.add(boxGeo(V(lx - 2.4, 0, lz - 3.4), V(lx - 1.2, 0.6, lz - 2.8)), lam("cabinet", () => ({ color: "#8a5a34" })));
    ib.add(boxGeo(V(lx + 0.4, 0, lz - 1.2), V(lx + 1.4, 0.42, lz - 0.6)), lam("lrTable", () => ({ color: "#a06a44" })));
    ib.add(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8).translate(lx + 2.6, 0.75, lz + 1.6), dark);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 0.35, 16), glow("#ffd890", 1.4)); shade.position.set(lx + 2.6, 1.6, lz + 1.6); shade.layers.set(NOINK); R.add(shade);
    return tally;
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
    cam.fov = c.fov; cam.near = 0.1; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const inside = c.pos[0] > 500;
    // ---- light rig ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 110);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 260); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 560; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.sun.castShadow = !inside;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...K.bounce); TONE.uSat.value = K.sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = inside ? 60 : L.fogNear; this.fog.far = inside ? 400 : L.fogFar;
    scene.fog = this.fog; scene.background = null;
    this.sunDisc.visible = s.light === "golden";
    if (this.sunDisc.visible) { this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900); this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7))); }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i]; m.lookAt(cam.position.x, m.position.y, cam.position.z);
      (m.material as THREE.MeshBasicMaterial).map = this.cloudMaps[s.light][i % 4];
      m.visible = s.light !== "night";
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    const night = s.light === "night";
    for (const g of this.nightGlow) g.visible = night || (s.light === "golden" && g.position.y > 270);
    this.tally.visible = Math.floor(t * 2) % 2 === 0 || s.set === "live";
    for (const sm of this.smoke) {
      const u = (t * 0.11 + sm.k) % 1, sz = 3 + u * 9;
      sm.m.position.set(sm.top[0] - u * 18, sm.top[1] + u * 13 + u * u * 4, sm.top[2] + u * 3);
      sm.m.scale.set(sz, sz, 1); sm.m.quaternion.copy(cam.quaternion);
      sm.mat.opacity = (night ? 0.35 : 0.65) * (1 - u) ** 1.2;
    }
    // ---- the barrier ----
    this.boom.rotation.set(0, 0, gateAt(id, t) * 1.35);
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 1.6 * sc2))) continue;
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

const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
/** per-set key-light override (az from the lens axis, el). Interiors: a soft key from above-behind the lens */
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  memo: { az: 150, el: 60 }, est: { az: 60, el: 6 }, press: { az: 140, el: 55 }, yawn: { az: 150, el: 55 }, handoff: { az: 140, el: 55 },
  read: { az: 150, el: 55 }, ask: { az: 150, el: 55 }, shuffle: { az: 150, el: 55 }, live: { az: 140, el: 55 }, westtv: { az: 130, el: 45 },
  hook: { az: 150, el: 40 }, guards: { az: 130, el: 40 }, didnt: { az: 150, el: 42 }, check: { az: 140, el: 36 }, crowd: { az: 160, el: 45 },
  jaeger: { az: 130, el: 40 }, stamp: { az: 130, el: 40 }, open: { az: 150, el: 40 }, end: { az: 140, el: 40 },
};
export { SID };
