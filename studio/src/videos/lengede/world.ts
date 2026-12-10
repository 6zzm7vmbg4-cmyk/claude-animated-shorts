// Lengede, Lower Saxony, 1963, as one three.js diorama cut open along z = 0: fields and the village, the Mathilde
// headframe and mine buildings, the settling pond on its dikes, and under them (seen on the cut face) the strata with
// the main level, the shaft and the stepped old gallery ("Alter Mann"). The pond's water falls through a crack and
// rises in the galleries until the trapped air holds it. Inserts: a cut-open bathtub (the glass analogy) and the
// 2010 Chile rescue rig. update(id, f, camera) poses everything for shot `id` at frame f (pure function of id + f).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, Kit, Ray, kitClone, buildLengede } from "./build";
import { ctex, grassHD, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset, LightName } from "./lights";
import { TONE, CHAR, untone, twoTone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHOTS, camAt, V3, FOREGROUND, ShotDef, SID, secAt, OPENINGS, CRACK_RECT, BORE_RECT, RESCUE_RECT, Rect, SEC_D, POND,
  SHAFT_X, SHAFT_W, MAIN_Y, MAIN_H, OLD_X0, OLD_STEP, OLD_N, oldFloor, HEADFRAME, RIG, BORE_RIG, BORE_X, RESCUE_X, TUB, CHILE,
  LAMPS_Z, POCKET_ROOF, pondLevel, fallBottom, frontL, frontR, level, drillY, capsuleY, cageY, W, smooth, clamp01, TBREAK,
} from "./story";

// ---------------- assets ----------------
const KENNEY = ["plant_bushDetailed", "plant_bush", "tree_oak", "tree_default", "tree_fat", "tree_cone", "tree-high-round", "cart"];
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
const rockTex = () => ctex("rockHD", 512, 512, (g, r) => {
  g.fillStyle = "#7a6250"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${r() > 0.5 ? "150,120,95" : "60,45,38"},${0.12 + r() * 0.12})`;
    g.beginPath(); g.ellipse(r() * 512, r() * 512, 20 + r() * 50, 12 + r() * 30, r() * 3, 0, 6.3); g.fill();
  }
  g.strokeStyle = "rgba(40,28,24,0.55)"; g.lineWidth = 3; g.lineCap = "round";
  for (let i = 0; i < 14; i++) { let x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 60; y += 10 + r() * 30; g.lineTo(x, y); } g.stroke(); }
});
const fieldTex = (key: string, a: string, b: string) => ctex(key, 512, 512, (g, r) => {
  g.fillStyle = a; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) { g.fillStyle = b; g.fillRect(0, y, 512, 12 + r() * 4); }
  for (let i = 0; i < 300; i++) { g.fillStyle = "rgba(60,40,25,0.2)"; g.fillRect(r() * 512, r() * 512, 3, 3); }
});
const sandTex = () => ctex("sandHD", 512, 512, (g, r) => {
  g.fillStyle = "#d9b98a"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${r() > 0.5 ? "240,215,170" : "170,130,90"},0.25)`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 30 + r() * 60, 10 + r() * 20, 0, 0, 6.3); g.fill(); }
  for (let i = 0; i < 160; i++) { g.fillStyle = "rgba(120,90,60,0.35)"; g.beginPath(); g.arc(r() * 512, r() * 512, 2 + r() * 3, 0, 6.3); g.fill(); }
});
const tileTex = (key: string, base: string, grout: string, n = 8) => ctex(key, 512, 512, (g, r) => {
  g.fillStyle = grout; g.fillRect(0, 0, 512, 512);
  const s = 512 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    g.fillStyle = base; g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
    g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.08})`; g.fillRect(i * s + 6, j * s + 6, s * 0.4, 6);
  }
});
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const glowTex = () => ctex("glow", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});

// ---------------- the cut face: procedural strata, gallery openings discarded ----------------
const NH = 24;
const SECTION_DECL = `#include <common>
varying vec3 vWP;
uniform vec4 holes[${NH}];
uniform int nHoles;
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 lin(vec3 c){ return pow(c / 255.0, vec3(2.2)); }`;
const SECTION_COL = `
  for (int i = 0; i < ${NH}; i++) { if (i >= nHoles) break; vec4 h = holes[i];
    if (vWP.x > h.x && vWP.x < h.y && vWP.y > h.z && vWP.y < h.w) discard; }
  float y = vWP.y + 0.6 * sin(vWP.x * 0.11) + 0.35 * sin(vWP.x * 0.37 + 1.7);
  vec3 c; float b0, b1;
  if (y > -0.3) { c = lin(vec3(96.0, 150.0, 62.0)); b0 = 0.0; b1 = -0.3; }
  else if (y > -1.3) { c = lin(vec3(84.0, 60.0, 44.0)); b0 = -0.3; b1 = -1.3; }
  else if (y > -8.0) { c = lin(vec3(186.0, 128.0, 78.0)); b0 = -1.3; b1 = -8.0; }
  else if (y > -22.0) { c = lin(vec3(219.0, 186.0, 128.0)); b0 = -8.0; b1 = -22.0; }
  else if (y > -38.0) { c = lin(vec3(176.0, 166.0, 142.0)); b0 = -22.0; b1 = -38.0; }
  else if (y > -50.0) { c = lin(vec3(204.0, 194.0, 166.0)); b0 = -38.0; b1 = -50.0; }
  else if (y > -77.0) { c = lin(vec3(160.0, 84.0, 56.0)); b0 = -50.0; b1 = -77.0; }
  else { c = lin(vec3(96.0, 90.0, 100.0)); b0 = -77.0; b1 = -200.0; }
  // pebbles: one per 1.4 m cell, darker or lighter than the layer
  vec2 cell = floor(vWP.xy / 1.4), fr = fract(vWP.xy / 1.4);
  float hr = hsh(cell), rr = 0.12 + 0.16 * hsh(cell + 7.0);
  vec2 cp = vec2(0.25 + 0.5 * hsh(cell + 3.0), 0.25 + 0.5 * hsh(cell + 5.0));
  float peb = 1.0 - smoothstep(rr - 0.03, rr, length((fr - cp) * vec2(1.0, 1.6)));
  if (y < -1.3 && hr > 0.45) c *= mix(1.0, hr > 0.75 ? 1.18 : 0.72, peb);
  // fine bedding lines in the marl and the limestone
  if (y < -22.0 && y > -50.0) c *= 1.0 - 0.12 * (1.0 - smoothstep(0.0, 0.06, abs(fract(y / 2.3) - 0.5) - 0.44));
  // ink line on every layer boundary
  float e = min(abs(y - b0), abs(y - b1));
  c = mix(lin(vec3(42.0, 29.0, 26.0)), c, smoothstep(0.07, 0.13, e));
  diffuseColor.rgb = c;`;
const sectionMat = (holes: THREE.Vector4[]) => {
  const m = twoTone(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const base = m.onBeforeCompile;
  const U = { holes: { value: holes }, nHoles: { value: OPENINGS.length + 3 } };
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", SECTION_DECL).replace("#include <map_fragment>", SECTION_COL);
  };
  m.customProgramCacheKey = () => "section2";
  return { m, U };
};

/** inside walls of openings behind the cut: back wall, floor, roof and side walls, leaving out the stretches where a
 *  neighbouring opening continues (stairs, the shaft crossing). Faces point INTO the opening. */
const recess = (b: Batch, rects: Rect[], depth: number, mat: THREE.Material, floorMat = mat, roofMat = mat) => {
  const sub = (a0: number, a1: number, cuts: [number, number][]) => {
    let segs: [number, number][] = [[a0, a1]];
    for (const [c0, c1] of cuts) segs = segs.flatMap(([s0, s1]) => (c1 <= s0 || c0 >= s1 ? [[s0, s1]] : [[s0, Math.max(s0, c0)], [Math.min(s1, c1), s1]].filter(([u, v]) => v - u > 0.01)) as [number, number][]);
    return segs;
  };
  const z0 = -depth, z1 = 0;
  for (const R of rects) {
    const [x0, x1, y0, y1] = R;
    const others = rects.filter((o) => o !== R);
    b.add(new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, z0), mat); // back wall
    // floor (y0, facing up) and roof (y1, facing down)
    for (const [yy, up] of [[y0, true], [y1, false]] as const) {
      if (!up && yy > -0.01) continue; // open to the surface (pond, shaft, boreholes)
      const cuts = others.filter((o) => (up ? Math.abs(o[3] - yy) < 0.01 : Math.abs(o[2] - yy) < 0.01)).map((o) => [o[0], o[1]] as [number, number]);
      for (const [s0, s1] of sub(x0, x1, cuts)) {
        const g = new THREE.PlaneGeometry(s1 - s0, depth).rotateX(up ? -Math.PI / 2 : Math.PI / 2).translate((s0 + s1) / 2, yy, (z0 + z1) / 2);
        b.add(g, up ? floorMat : roofMat);
      }
    }
    // side walls (x0 facing +x, x1 facing -x)
    for (const [xx, right] of [[x0, true], [x1, false]] as const) {
      const cuts = others.filter((o) => (right ? Math.abs(o[1] - xx) < 0.01 : Math.abs(o[0] - xx) < 0.01)).map((o) => [o[2], o[3]] as [number, number]);
      for (const [s0, s1] of sub(y0, y1, cuts)) {
        const g = new THREE.PlaneGeometry(depth, s1 - s0).rotateY(right ? Math.PI / 2 : -Math.PI / 2).translate(xx, (s0 + s1) / 2, (z0 + z1) / 2);
        b.add(g, mat);
      }
    }
  }
};

/** every lens position of the film (village houses that would block one are left out) */
const sightLines = (): Ray[] => {
  const out: Ray[] = [];
  for (const s of SHOTS) for (let f = s.a - 8; f < s.b + 8; f += 3) {
    if (secAt(s.id, Math.max(0, f))) continue;
    const c = camAt(s.id, Math.max(0, f)), o = V(...c.pos), look = V(...c.look);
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
const beamMesh = (a: THREE.Vector3, b: THREE.Vector3, th: number, m: THREE.Material) => {
  const g = new THREE.BoxGeometry(th, a.distanceTo(b), th);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(a.clone().add(b).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
};
const beamGeo = (a: THREE.Vector3, b: THREE.Vector3, th: number) => {
  const g = new THREE.BoxGeometry(th, a.distanceTo(b), th);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  return g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V(1, 1, 1)));
};
const mulberry = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** a sheave wheel (rim, hub, spokes) in the x-y plane */
const wheel = (b: Batch, c: THREE.Vector3, R: number, m: THREE.Material, yaw = 0) => {
  const mt = new THREE.Matrix4().makeRotationY(yaw).setPosition(c);
  b.add(new THREE.TorusGeometry(R, R * 0.08, 8, 28), m, mt);
  b.add(new THREE.CylinderGeometry(R * 0.14, R * 0.14, R * 0.3, 12).rotateX(Math.PI / 2), m, mt);
  for (let k = 0; k < 6; k++) b.add(new THREE.BoxGeometry(R * 1.9, R * 0.06, R * 0.06).rotateZ((k * Math.PI) / 6), m, mt);
};
/** the Dahlbusch bomb: a steel torpedo 2.5 m long, 38.5 cm wide, eye on top, bands */
const capsuleGeo = (r: number, len: number) => {
  const pts: THREE.Vector2[] = [];
  const cone = r * 1.6;
  pts.push(new THREE.Vector2(0.001, 0));
  for (let i = 1; i <= 8; i++) { const u = i / 8; pts.push(new THREE.Vector2(r * Math.sin((u * Math.PI) / 2), cone * (1 - Math.cos((u * Math.PI) / 2)))); }
  pts.push(new THREE.Vector2(r, len - cone));
  for (let i = 1; i <= 8; i++) { const u = i / 8; pts.push(new THREE.Vector2(r * Math.cos((u * Math.PI) / 2), len - cone + cone * Math.sin((u * Math.PI) / 2))); }
  pts.push(new THREE.Vector2(0.001, len));
  return new THREE.LatheGeometry(pts, 24);
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<LightName, THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private front = new THREE.Group(); // ground in front of the cut (surface views only)
  private secOnly = new THREE.Group(); private surfOnly = new THREE.Group();
  private holeU: { holes: { value: THREE.Vector4[] }; nHoles: { value: number } };
  private water: Record<string, THREE.Mesh> = {};
  private waterMat: THREE.Material;
  private lampsUG: THREE.Mesh[] = []; private lampMat: THREE.MeshBasicMaterial;
  private cage = new THREE.Group();
  private drill: THREE.Mesh; private boreRig = new THREE.Group(); private rescueRig = new THREE.Group();
  private capsule = new THREE.Group(); private cable: THREE.Mesh;
  private flood = new THREE.Group(); private floodHeads: THREE.Mesh[] = [];
  private rope = new THREE.Group(); private table = new THREE.Group();
  private lampRow = new THREE.Group(); private lampGlass: THREE.MeshBasicMaterial;
  private tub = new THREE.Group(); private glass = new THREE.Group(); private innerWater: THREE.Mesh;
  private tubWater: THREE.Mesh[] = [];
  private chile = new THREE.Group(); private fenix = new THREE.Group();
  private glows: THREE.Sprite[] = [];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    // ---- sky + light (as in the bridge short) ----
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

    // ---- ground: fields behind the cut, the same in front of it for surface views; desert for Chile ----
    const b = new Batch(), fb = new Batch();
    const grass = lam("grassHD", () => ({ map: grassHD(), color: "#c8c09a" }));
    const P = POND;
    b.add(quadUp(-250, 250, -420, P.z0, 60, 48), grass);
    b.add(quadUp(-250, P.x0, P.z0, 0, 24, 4), grass);
    b.add(quadUp(P.x1, 250, P.z0, 0, 34, 4), grass);
    fb.add(quadUp(-250, 250, 16, 420, 60, 48), grass);
    fb.add(quadUp(-250, P.x0, 0, 16, 24, 2), grass);
    fb.add(quadUp(P.x1, 250, 0, 16, 34, 2), grass);
    // ploughed autumn fields and stubble
    const fields: [number, number, number, number, string][] = [
      [-200, -90, -300, -60, "plough"], [70, 200, -260, -70, "stubble"], [-240, -110, 40, 200, "stubble"], [90, 240, 40, 180, "plough"], [-60, 40, -330, -130, "stubble"],
    ];
    const fm = { plough: lam("plough", () => ({ map: fieldTex("ploughHD", "#8a6446", "#6e4c34") })), stubble: lam("stubble", () => ({ map: fieldTex("stubbleHD", "#c9a964", "#b08f50") })) };
    for (const [x0, x1, z0, z1, k] of fields) (z0 < 0 ? b : fb).add(quadUp(x0, x1, z0, Math.min(z1, z0 < 0 ? -0.5 : z1), (x1 - x0) / 12, (z1 - z0) / 12, 0.03), fm[k as "plough"]);
    // gravel yard around the headframe and the rescue rigs
    const yard = lam("yard", () => ({ color: "#b8ab98" }));
    b.add(quadUp(-8, 72, -30, -0.01, 1, 1, 0.02), yard);
    fb.add(quadUp(-8, 72, 0.01, 12, 1, 1, 0.02), yard);
    b.build(R); fb.build(this.front); R.add(this.front);

    // ---- the cut face ----
    const holes = Array.from({ length: NH }, () => new THREE.Vector4(0, 0, 0, 0));
    const { m: secM, U } = sectionMat(holes);
    this.holeU = U;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(500, 110).translate(0, -55, 0), secM);
    face.receiveShadow = true; this.secOnly.add(face);
    // galleries behind it
    const rock = lam("rock", () => ({ map: rockTex() })), floorM = lam("rockFloor", () => ({ map: rockTex(), color: "#a08870" }));
    const sb = new Batch();
    recess(sb, OPENINGS.slice(1), SEC_D, rock, floorM);
    recess(sb, [CRACK_RECT], 2.6, rock);
    recess(sb, [BORE_RECT], 0.35, rock);
    recess(sb, [RESCUE_RECT], 0.7, rock);
    // timber sets along the galleries (back post + cap beam), rails on the main level
    const timber = lam("timber", () => ({ color: "#a8784a" })), iron = lam("rail", () => ({ color: "#4a4a55" }));
    for (const [x0, x1, y0] of OPENINGS.slice(1).filter((o) => o[3] - o[2] < 6).map((o) => [o[0], o[1], o[2]])) {
      for (let x = x0 + 1.5; x < x1 - 0.5; x += 3) {
        sb.add(boxGeo(V(x - 0.14, y0, -SEC_D + 0.05), V(x + 0.14, y0 + MAIN_H - 0.3, -SEC_D + 0.35)), timber);
        sb.add(boxGeo(V(x - 0.15, y0 + MAIN_H - 0.32, -SEC_D + 0.05), V(x + 0.15, y0 + MAIN_H - 0.02, -0.25)), timber);
      }
    }
    for (const z of [-2.6, -1.6]) sb.add(boxGeo(V(-62, MAIN_Y, z - 0.05), V(OLD_X0, MAIN_Y + 0.12, z + 0.05)), iron);
    // shaft: guide beams
    for (const x of [SHAFT_X - 1.6, SHAFT_X + 1.6]) sb.add(boxGeo(V(x - 0.12, MAIN_Y, -SEC_D + 0.1), V(x + 0.12, 0, -SEC_D + 0.4)), timber);
    sb.build(this.secOnly);
    // pit lamps on the main level and in the old gallery (glow at night)
    this.lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.8, 1.2) });
    for (let x = -56; x < OLD_X0; x += 9) {
      if (Math.abs(x - SHAFT_X) < 4) continue;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), this.lampMat); m.position.set(x, MAIN_Y + MAIN_H - 0.5, -SEC_D + 0.6); m.layers.set(NOINK);
      this.lampsUG.push(m); this.secOnly.add(m);
    }
    R.add(this.secOnly);

    // ---- water: muddy, glossy (pond, the falling column, the galleries) ----
    this.waterMat = twoTone(new THREE.MeshPhongMaterial({ color: "#7d9aa0", specular: "#f0f4f8", shininess: 70 }), 0.7);
    const unit = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5);
    for (const k of ["pondSec", "pondSurf", "fall", "fallFoam", ...OPENINGS.slice(1).map((_, i) => "g" + i)]) {
      const m = new THREE.Mesh(unit, this.waterMat); m.receiveShadow = true; m.visible = false; this.water[k] = m; R.add(m);
    }
    // pond basin and dikes: section version (open at the cut) and surface version (closed, runs on to z = 16)
    const mud = lam("pondMud", () => ({ color: "#7d6a52" })), dike = lam("dike", () => ({ map: grassHD(), color: "#b8b088" }));
    const pb = new Batch(), ps = new Batch();
    recess(pb, [OPENINGS[0]], -P.z0, mud);
    const dikes = (bt: Batch, zEnd: number, closed: boolean) => {
      const h = P.bank, w = 2.6;
      bt.add(boxGeo(V(P.x0 - w, 0, P.z0 - w), V(P.x1 + w, h, P.z0)), dike);
      bt.add(boxGeo(V(P.x0 - w, 0, P.z0), V(P.x0, h, zEnd)), dike);
      bt.add(boxGeo(V(P.x1, 0, P.z0), V(P.x1 + w, h, zEnd)), dike);
      if (closed) bt.add(boxGeo(V(P.x0 - w, 0, zEnd), V(P.x1 + w, h, zEnd + w)), dike);
    };
    dikes(pb, 0, false); dikes(ps, 16, true);
    ps.add(boxGeo(V(P.x0, P.y0, P.z0), V(P.x1, P.y0 + 0.05, 16)), mud);
    pb.build(this.secOnly); ps.build(this.surfOnly);
    R.add(this.surfOnly);

    // ---- the mine on the surface: headframe, winding house, hall, chimney, the village ----
    const steel = lam("headframe", () => ({ color: "#7a3a2c" }));
    const hb = new Batch(), [hx, , hz] = HEADFRAME, H = 24;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) hb.add(beamGeo(V(hx + sx * 3.2, 0, hz + sz * 2.2), V(hx + sx * 1.6, H, hz + sz * 1.3), 0.45), steel);
    for (let y = 4; y < H; y += 4) {
      const k = y / H, ex = 3.2 - 1.6 * k, ez = 2.2 - 0.9 * k;
      for (const sz of [-1, 1]) hb.add(boxGeo(V(hx - ex, y - 0.15, hz + sz * ez - 0.15), V(hx + ex, y + 0.15, hz + sz * ez + 0.15)), steel);
      for (const sx of [-1, 1]) hb.add(boxGeo(V(hx + sx * ex - 0.15, y - 0.15, hz - ez), V(hx + sx * ex + 0.15, y + 0.15, hz + ez)), steel);
      const k2 = (y + 4) / H, ex2 = 3.2 - 1.6 * Math.min(1, k2), ez2 = 2.2 - 0.9 * Math.min(1, k2);
      for (const sz of [-1, 1]) hb.add(beamGeo(V(hx - ex, y, hz + sz * ez), V(hx + ex2, Math.min(H, y + 4), hz + sz * ez2), 0.2), steel);
    }
    hb.add(boxGeo(V(hx - 2.4, H, hz - 2), V(hx + 2.4, H + 0.4, hz + 2)), steel);
    // back struts toward the winding house (-z)
    for (const sx of [-1, 1]) hb.add(beamGeo(V(hx + sx * 2.5, 0, hz - 16), V(hx + sx * 1.4, H - 1, hz - 0.8), 0.5), steel);
    wheel(hb, V(hx - 1.2, H + 2.6, hz), 2.3, steel, Math.PI / 2); wheel(hb, V(hx + 1.2, H + 2.6, hz), 2.3, steel, Math.PI / 2);
    hb.add(boxGeo(V(hx - 2.2, H + 0.4, hz - 0.25), V(hx + 2.2, H + 2.7, hz + 0.25)), steel);
    hb.build(R);
    buildLengede(R, this.front, kit, sightLines());

    // ---- the cage in the Mathilde shaft ----
    {
      const cm = lam("cage", () => ({ color: "#5a5f6a" }));
      const cb = new Batch();
      for (const [x0, x1] of [[-1.3, -1.2], [1.2, 1.3]]) cb.add(boxGeo(V(x0, 0, -3.3), V(x1, 2.6, -0.8)), cm);
      cb.add(boxGeo(V(-1.3, 2.5, -3.3), V(1.3, 2.65, -0.8)), cm);
      cb.add(boxGeo(V(-1.3, -0.1, -3.3), V(1.3, 0.05, -0.8)), cm);
      cb.build(this.cage);
      this.cage.add(beamMesh(V(0, 2.65, -2), V(0, 80, -2), 0.06, cm));
      this.cage.position.set(SHAFT_X, MAIN_Y, 0); R.add(this.cage);
    }

    // ---- the drill rig over the borehole and the rescue rig (tripod, sheave, winch), the capsule ----
    const rigM = lam("rig", () => ({ color: "#c9a23a" })), dark = lam("rigDark", () => ({ color: "#3a3a44" }));
    {
      const db = new Batch(), [bx, , bz] = BORE_RIG;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) db.add(beamGeo(V(bx + sx * 1.4, 0, bz + sz * 1.4), V(bx + sx * 0.3, 8, bz + sz * 0.3), 0.16), rigM);
      for (const y of [2.5, 5]) { const e = 1.4 - 1.1 * (y / 8); db.add(boxGeo(V(bx - e, y - 0.06, bz - e), V(bx + e, y + 0.06, bz - e + 0.12)), rigM); }
      db.add(boxGeo(V(bx - 0.4, 8, bz - 0.4), V(bx + 0.4, 8.3, bz + 0.4)), rigM);
      db.add(new THREE.CylinderGeometry(0.12, 0.12, 0.55, 14).translate(bx, 0.27, bz), dark); // casing
      db.add(boxGeo(V(bx + 1.8, 0, bz - 2.6), V(bx + 3.4, 1.4, bz - 1.2)), lam("engine", () => ({ color: "#4f6b4a" })));
      db.build(this.boreRig);
      this.drill = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 8).translate(0, 0.5, 0), dark);
      this.drill.castShadow = true; R.add(this.drill);
      R.add(this.boreRig);
      const rb = new Batch(), [rx, , rz] = RIG;
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 2.0; rb.add(beamGeo(V(rx + 3.2 * Math.cos(a), 0, rz + 3.2 * Math.sin(a)), V(rx, 7.2, rz), 0.22), rigM); }
      wheel(rb, V(rx, 7.0, rz), 0.65, dark);
      rb.add(new THREE.CylinderGeometry(0.46, 0.5, 0.6, 24, 1, true).translate(rx, 0.3, rz), dark); // casing
      rb.add(new THREE.TorusGeometry(0.48, 0.05, 6, 24).rotateX(Math.PI / 2).translate(rx, 0.6, rz), dark);
      rb.add(boxGeo(V(rx + 3.5, 0, rz - 3.4), V(rx + 5.3, 1.3, rz - 2.2)), lam("winch", () => ({ color: "#3f5f8a" })));
      rb.add(new THREE.CylinderGeometry(0.42, 0.42, 1.6, 16).rotateX(Math.PI / 2).translate(rx + 4.4, 1.7, rz - 2.8), dark);
      rb.build(this.rescueRig); R.add(this.rescueRig);
      // capsule: steel, red bands, lifting eye
      const capM = twoTone(new THREE.MeshPhongMaterial({ color: "#a9b2b6", specular: "#ffffff", shininess: 60 }));
      const band = lam("capBand", () => ({ color: "#c0392b" }));
      const cap = new THREE.Mesh(capsuleGeo(0.19, 2.5), capM); cap.castShadow = true;
      this.capsule.add(cap);
      for (const y of [0.5, 1.25, 2.0]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.197, 0.197, 0.08, 24).translate(0, y, 0), band); this.capsule.add(m); }
      const eye = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 6, 16).translate(0, 2.56, 0), dark); this.capsule.add(eye);
      R.add(this.capsule);
      this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 6).translate(0, 0.5, 0), dark); R.add(this.cable);
    }
    // floodlights on poles, the families' rope, the officials' table
    {
      const lb = new Batch();
      const heads: [number, number][] = [[49, -5], [67, -6], [52, -14], [54.5, 2.5]];
      for (const [x, z] of heads) {
        lb.add(new THREE.CylinderGeometry(0.08, 0.1, 7, 8).translate(x, 3.5, z), dark);
        lb.add(boxGeo(V(x - 0.8, 6.9, z - 0.1), V(x + 0.8, 7.0, z + 0.1)), dark);
      }
      lb.build(this.flood);
      const hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.4, 3.4) });
      for (const [x, z] of heads) for (const dx of [-0.5, 0.5]) {
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.3), hm); h.position.set(x + dx, 7.25, z); h.layers.set(NOINK); this.floodHeads.push(h); this.flood.add(h);
      }
      R.add(this.flood);
      const rb2 = new Batch(), post = lam("post", () => ({ color: "#8a6a4a" })), ropeM = lam("rope", () => ({ color: "#e8dcc0" }));
      for (let x = 16; x <= 30; x += 3.5) rb2.add(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 8).translate(x, 0.5, -11.2), post);
      rb2.add(beamGeo(V(16, 0.92, -11.2), V(30, 0.92, -11.2), 0.035), ropeM);
      for (let x = 47; x <= 70; x += 3.8) rb2.add(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 8).translate(x, 0.5, -9.5), post);
      rb2.add(beamGeo(V(47, 0.92, -9.5), V(70, 0.92, -9.5), 0.035), ropeM);
      rb2.build(this.rope); R.add(this.rope);
      const tb = new Batch(), wood = lam("tableWood", () => ({ color: "#9a6a42" }));
      tb.add(boxGeo(V(17, 0.74, -8.4), V(19.6, 0.82, -7.4)), wood);
      for (const [x, z] of [[17.1, -8.3], [19.5, -8.3], [17.1, -7.5], [19.5, -7.5]]) tb.add(boxGeo(V(x - 0.04, 0, z - 0.04), V(x + 0.04, 0.74, z + 0.04)), wood);
      tb.add(boxGeo(V(17.4, 0.82, -8.1), V(18.2, 0.84, -7.6)), lam("paper", () => ({ color: "#f2eee4" })));
      tb.build(this.table); R.add(this.table);
    }
    // 29 miners' lamps in a row on a low wall before the headframe
    {
      const lb = new Batch(), wall = lam("lampWall", () => ({ color: "#9a8c7c" })), brass = lam("brass", () => ({ color: "#b88a3a" }));
      lb.add(boxGeo(V(SHAFT_X - 0.35, 0, LAMPS_Z - 0.3), V(SHAFT_X + 0.35, 0.45, LAMPS_Z + 16.2)), wall);
      this.lampGlass = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 3.6, 1.6) });
      for (let k = 0; k < 29; k++) {
        const x = SHAFT_X, z = LAMPS_Z + (15.9 * k) / 28;
        lb.add(new THREE.CylinderGeometry(0.09, 0.11, 0.22, 12).translate(x, 0.56, z), brass);
        lb.add(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12).translate(x, 0.82, z), brass);
        const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 12).translate(x, 0.73, z), this.lampGlass); gl.layers.set(NOINK);
        this.lampRow.add(gl);
      }
      lb.build(this.lampRow); R.add(this.lampRow);
    }

    // ---- the bathroom insert: a tub cut open at z = 0, a glass pushed in upside down ----
    {
      const [tx] = TUB, tb = new Batch();
      const tile = lam("tileWall", () => ({ map: tileTex("tileW", "#cfe3e6", "#9fb8bd", 10) })), floorT = lam("tileFloor", () => ({ map: tileTex("tileF", "#e8dcc8", "#b0a490", 6) }));
      const enamel = lam("enamel", () => ({ color: "#f7f6f2" }));
      tb.add(quadUp(tx - 3, tx + 3, -1.4, 1.5, 3, 1.5, 0), floorT);
      tb.add(new THREE.PlaneGeometry(6, 3).translate(tx, 1.5, -1.0), tile);
      const L = 0.85, D = 0.72, Hh = 0.55, w = 0.05;
      tb.add(boxGeo(V(tx - L, 0, -D), V(tx + L, Hh, -D + w)), enamel);
      tb.add(boxGeo(V(tx - L, 0, -D), V(tx - L + w, Hh, 0)), enamel);
      tb.add(boxGeo(V(tx + L - w, 0, -D), V(tx + L, Hh, 0)), enamel);
      tb.add(boxGeo(V(tx - L, 0, -D), V(tx + L, 0.08, 0)), enamel);
      tb.add(boxGeo(V(tx - L - 0.03, Hh, -D - 0.03), V(tx + L + 0.03, Hh + 0.03, 0)), enamel);
      tb.build(this.tub);
      // water around the glass: left, right, behind, under the rim (posed per frame)
      const bathM = twoTone(new THREE.MeshPhongMaterial({ color: "#8cc8e2", specular: "#ffffff", shininess: 80 }), 0.4);
      for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(unit, bathM); m.receiveShadow = true; this.tubWater.push(m); this.tub.add(m); }
      // the glass: half a tumbler (open toward the lens), base up
      const gm = twoTone(new THREE.MeshPhongMaterial({ color: "#e4f2f6", specular: "#ffffff", shininess: 90, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
      const r = 0.05, h = 0.13;
      const wallG = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32, 1, true, Math.PI / 2, Math.PI).translate(0, h / 2, 0), gm);
      const baseG = new THREE.Mesh(new THREE.CircleGeometry(r, 32, Math.PI, Math.PI).rotateX(Math.PI / 2).translate(0, h, 0), gm);
      this.glass.add(wallG, baseG);
      this.innerWater = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 1, 32, 1, false, Math.PI / 2, Math.PI).translate(0, 0.5, 0), bathM);
      this.tub.add(this.glass, this.innerWater);
      R.add(this.tub);
    }

    // ---- Chile 2010: desert, a tall winch tower over the hole, the Fénix capsule ----
    {
      const cb = new Batch(), [cx, , cz] = CHILE;
      cb.add(quadUp(cx - 200, cx + 200, cz - 300, cz + 300, 30, 45, 0), lam("sand", () => ({ map: sandTex() })));
      const hillM = lam("desertHill", () => ({ color: "#c89a6a" })), hill = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      for (const [x, z, sx, sy, sz] of [[-60, -140, 90, 26, 50], [50, -170, 110, 34, 60], [-10, -230, 160, 46, 70], [110, -110, 60, 18, 40]] as const)
        cb.add(hill, hillM, new THREE.Matrix4().compose(V(cx + x, -2, cz + z), new THREE.Quaternion(), V(sx, sy, sz)));
      const yel = lam("chileRig", () => ({ color: "#d9a92a" }));
      for (const s of [-1, 1]) cb.add(beamGeo(V(cx + s * 3, 0, cz - 1.5), V(cx + s * 0.6, 11, cz), 0.4), yel);
      for (const s of [-1, 1]) cb.add(beamGeo(V(cx + s * 3, 0, cz + 1.5), V(cx + s * 0.6, 11, cz), 0.4), yel);
      cb.add(boxGeo(V(cx - 1, 10.8, cz - 0.4), V(cx + 1, 11.3, cz + 0.4)), yel);
      wheel(cb, V(cx, 12.1, cz), 1.1, lam("chileWheel", () => ({ color: "#3a3a44" })));
      cb.add(new THREE.CylinderGeometry(0.5, 0.55, 0.5, 24, 1, true).translate(cx, 0.25, cz), dark);
      cb.build(this.chile);
      const fm2 = twoTone(new THREE.MeshPhongMaterial({ color: "#f2f2ee", specular: "#ffffff", shininess: 50 }));
      const fen = new THREE.Mesh(capsuleGeo(0.27, 3.9), fm2); fen.castShadow = true; this.fenix.add(fen);
      for (const y of [0.9, 3.0]) this.fenix.add(new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.16, 24).translate(0, y, 0), lam("fenixBand", () => ({ color: "#3a3a44" }))));
      this.chile.add(this.fenix);
      R.add(this.chile);
    }
    // helmet-lamp glows (underground shots), placed per frame by the cast
    const gt = glowTex();
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: new THREE.Color(3.2, 2.4, 1.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      s.layers.set(NOINK); s.visible = false; this.glows.push(s); R.add(s);
    }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset, sec = false) {
    const key = id * 2 + (sec ? 1 : 0);
    let v = this.sunCache.get(key);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const o = (sec && SUN_SEC[s.set]) || SUN_SHOT[s.set];
    const az = THREE.MathUtils.degToRad(o?.az ?? L.az), el = THREE.MathUtils.degToRad(o?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(key, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }
  private box(m: THREE.Mesh, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    m.visible = x1 - x0 > 0.01 && y1 - y0 > 0.01 && z1 - z0 > 0.001;
    if (!m.visible) return;
    m.position.set(x0, y0, z0); m.scale.set(x1 - x0, y1 - y0, z1 - z0);
  }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], L = LIGHTS[s.light], tf = s.tf(t), sec = secAt(id, f);
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = s.set === "tub" ? 0.03 : 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    // ---- light rig ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L, sec);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, s.set === "tub" ? 2 : 12, 110);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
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
    this.sunDisc.visible = s.light === "golden";
    if (this.sunDisc.visible) { this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900); this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7))); }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i]; m.lookAt(cam.position.x, m.position.y, cam.position.z);
      (m.material as THREE.MeshBasicMaterial).map = this.cloudMaps[s.light][i % 4];
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // ---- diorama mode ----
    this.front.visible = !sec; this.surfOnly.visible = !sec; this.secOnly.visible = sec;
    const night = s.light === "night";
    this.lampMat.color.setRGB(night ? 4 : 1.6, night ? 2.8 : 1.3, night ? 1.2 : 0.8);
    // openings on the cut face: the crack opens at the break, the boreholes as far as they are drilled
    const H = this.holeU.holes.value;
    OPENINGS.forEach((o, i) => H[i].set(o[0], o[1], o[2], o[3]));
    const n0 = OPENINGS.length;
    const broke = tf > 0 && tf < 900;
    const crackOpen = broke || s.set === "pocket" || id >= SID.wait;
    H[n0].set(CRACK_RECT[0], CRACK_RECT[1], crackOpen ? CRACK_RECT[2] : 0, crackOpen ? CRACK_RECT[3] : 0);
    const boreTo = id < SID.drill ? 1 : id === SID.drill ? Math.min(0, drillY(t)) : POCKET_ROOF;
    H[n0 + 1].set(BORE_RECT[0], BORE_RECT[1], boreTo, id < SID.drill ? 1 : 0);
    const rescueOpen = id >= SID.bomb || id === SID.hook;
    H[n0 + 2].set(RESCUE_RECT[0], RESCUE_RECT[1], RESCUE_RECT[2], rescueOpen ? 0 : RESCUE_RECT[2]);
    // ---- water ----
    this.poseWater(id, tf, t);
    // ---- cage, drill, rigs, capsule ----
    this.cage.visible = sec && (s.set === "men" || s.set === "pour" || s.set === "old");
    this.cage.position.y = s.set === "men" ? cageY(t) : MAIN_Y;
    this.drill.visible = id === SID.drill || id === SID.insist;
    const dy = id === SID.drill ? drillY(t) : 3;
    this.drill.position.set(BORE_X, dy, id === SID.drill ? -0.17 : BORE_RIG[2]); this.drill.scale.set(1, 8.2 - dy, 1);
    this.boreRig.visible = id >= SID.insist || id === SID.hook || s.set === "crowd";
    this.rescueRig.visible = id >= SID.bomb || id === SID.hook;
    const capVis = (s.set === "hook" && !sec) || s.set === "bomb" || s.set === "crowd";
    this.capsule.visible = capVis; this.cable.visible = capVis;
    if (capVis) {
      const cy = capsuleY(id, t);
      this.capsule.position.set(RIG[0], cy, RIG[2]);
      this.cable.position.set(RIG[0], cy + 2.6, RIG[2]); this.cable.scale.set(1, Math.max(0.1, 7.0 - cy - 2.6), 1);
    }
    this.flood.visible = !sec && (s.light === "golden" && (s.set === "hook" || s.set === "crowd"));
    this.rope.visible = !sec && (s.set === "wait" || s.set === "crowd" || s.set === "hook");
    this.table.visible = s.set === "wait";
    this.lampRow.visible = s.set === "lamps";
    const fl = 0.9 + 0.1 * Math.sin(t * 13.0) * Math.sin(t * 7.1);
    this.lampGlass.color.setRGB(5.2 * fl, 3.6 * fl, 1.6 * fl);
    this.tub.visible = s.set === "tub";
    if (this.tub.visible) this.poseTub(t);
    this.chile.visible = s.set === "chile";
    this.fenix.position.set(CHILE[0], -3.2 + 4.0 * smooth((t - W(175) + 0.4) / 4.5), CHILE[2]);
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right }, f);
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
      else if (p.face) fx.mesh.rotation.set(0, 0, p.rot ?? 0);
      else { fx.mesh.quaternion.copy(cam.quaternion); fx.mesh.rotateZ(p.rot ?? 0); }
      fx.mesh.scale.set(p.w, p.h, 1);
      fused.push(fx);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    // helmet-lamp glows
    this.glows.forEach((g, i) => {
      const p = st.glows[i];
      g.visible = !!p;
      if (p) { g.position.set(p[0], p[1], p[2]); g.scale.setScalar(p[3]); }
    });
    this.pool.flush();
    for (const a of used) a.bind();
    for (const fx of fused) fx.bind();
    return focus;
  }

  private poseWater(id: number, tf: number, t: number) {
    const s = SHOTS[id - 1], sec = secAt(id, Math.round(t * FPS)), P = POND, w = this.water;
    for (const k in w) w[k].visible = false;
    const pre = tf < 0, done = tf >= 900;
    // the pond: full before the break (and in the surface shots before the flood), empty after
    const pl = pre ? P.top : done ? P.y0 + 0.25 : pondLevel(tf);
    if (sec) this.box(w.pondSec, P.x0, P.x1, P.y0, pl, P.z0, -0.01);
    else this.box(w.pondSurf, P.x0, P.x1, P.y0, pl, P.z0, 16);
    if (!sec || pre) return;
    // the falling column and the galleries
    const tff = done ? 60 : tf;
    if (!done && tf > 0 && tf < 9) this.box(w.fall, CRACK_RECT[0] + 0.15, CRACK_RECT[1] - 0.15, fallBottom(tf), P.y0, -2.4, -0.02);
    const lv = level(tff), fl = frontL(tff), fr = frontR(tff);
    OPENINGS.slice(1).forEach((o, i) => {
      if (o[2] < -60 && o[3] - o[2] > 10) return; // the shaft column: only its sump floods (below the level roof)
      const x0 = Math.max(o[0], fl), x1 = Math.min(o[1], fr), top = Math.min(o[3], lv);
      if (x1 > x0 && top > o[2]) this.box(w["g" + i], x0, x1, o[2], top, -SEC_D, -0.02);
    });
    // the shaft sump
    const shaftI = OPENINGS.slice(1).findIndex((o) => o[3] - o[2] > 10);
    if (shaftI >= 0) { const o = OPENINGS[shaftI + 1]; const x0 = Math.max(o[0], fl), x1 = Math.min(o[1], fr), top = Math.min(MAIN_Y + MAIN_H, lv); if (x1 > x0 && top > o[2]) this.box(w["g" + shaftI], x0, x1, o[2], top, -SEC_D, -0.02); }
  }

  /** the glass goes down on "push" and stops with its rim under water; inside, the water only climbs a little */
  private poseTub(t: number) {
    const [tx] = TUB, r = 0.05, h = 0.13;
    const k = smooth((t - W(86) + 0.1) / 1.6);
    const rim = 0.47 - 0.17 * k; // rim height
    const wl = 0.40 + 0.012 * k; // outside water level rises a touch as the glass displaces it
    const inner = Math.min(wl, Math.max(rim, rim + 0.022 * smooth((wl - rim - 0.0) / 0.1))); // compressed air: water climbs ~2 cm into the glass
    this.glass.position.set(tx, rim, 0);
    const L = 0.8, D = 0.67, y0 = 0.08;
    this.box(this.tubWater[0], tx - L, tx - r, y0, wl, -D, -0.002);
    this.box(this.tubWater[1], tx + r, tx + L, y0, wl, -D, -0.002);
    this.box(this.tubWater[2], tx - r, tx + r, y0, wl, -D, -r);
    this.box(this.tubWater[3], tx - r, tx + r, y0, Math.min(wl, rim), -r, -0.002);
    this.innerWater.visible = inner > rim + 0.001 && rim < wl;
    this.innerWater.position.set(tx, Math.min(rim, wl), 0); this.innerWater.scale.set(1, Math.max(0.001, inner - Math.min(rim, wl)), 1);
    void h;
  }
}

/** section keys inside a mostly-surface shot: light the cut face from behind the lens */
const SUN_SEC: Partial<Record<string, { az?: number; el?: number }>> = { hook: { az: 160, el: 32 }, est: { az: 160, el: 38 } };
/** per-set sun override (az from the lens axis, el) */
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  hook: { az: 30, el: 9 }, est: { az: 125, el: 38 }, brk: { az: 160, el: 38 }, pour: { az: 160, el: 38 }, men: { az: 160, el: 40 },
  old: { az: 160, el: 40 }, why: { az: 160, el: 40 }, tub: { az: 140, el: 40 }, pocket: { az: 160, el: 40 }, wait: { az: 130, el: 30 },
  insist: { az: 130, el: 30 }, drill: { az: 160, el: 38 }, tea: { az: 130, el: 34 }, bomb: { az: 130, el: 34 }, ride: { az: 165, el: 30 },
  crowd: { az: 40, el: 10 }, lamps: { az: 0, el: 6 }, chile: { az: 130, el: 40 },
};
void mulberry; void clamp01; void TBREAK; void SHAFT_W; void OLD_STEP; void OLD_N; void oldFloor; void RESCUE_X; void BORE_X;
export { SID };
