// The North End waterfront, January 1919, as one three.js scene: sky, harbour, Commercial Street with the elevated
// railway, the tenement rows, the wharf (firehouse, warehouses, the paving shed), the molasses tank built from
// riveted staves that fall open, and the flood as a moving heightfield. update(id, f, camera) poses everything for
// shot `id` at frame f (a pure function of id + f).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, Kit, Ray, kitClone, buildBoston } from "./build";
import { rep, ctex, cobbleHD, stoneHD, beam, waterNear, waterFar, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHOTS, camAt, V3, FOREGROUND, ShotDef, TANK, TANK_R, TANK_H, WHARF_Z, WATER_Y, EL_Y, SHED, TABLE, SILL, SID,
  floodH, Rf, Hf, settled, staveFall, elBend, shedHit, sAt, brownAt, groanAt, smooth,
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
/** one tank stave: a column of riveted steel plates (8 courses), bare blue-grey, weeping brown at the seams, or painted brown */
const plateTex = (kind: "bare" | "leak" | "brown") => ctex("tank_" + kind, 512, 1024, (g, r) => {
  const base = kind === "brown" ? "#5a3324" : "#8c99a6", seam = kind === "brown" ? "#34190f" : "#5e6a78";
  g.fillStyle = base; g.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 70; i++) { // mottling
    g.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "40,30,30"},${0.03 + r() * 0.04})`;
    g.beginPath(); g.ellipse(r() * 512, r() * 1024, 20 + r() * 60, 10 + r() * 40, 0, 0, 6.3); g.fill();
  }
  const course = 1024 / 8;
  for (let k = 0; k <= 8; k++) {
    const y = k * course;
    g.fillStyle = seam; g.fillRect(0, y - 3, 512, 6);
    g.fillStyle = kind === "brown" ? "#41241a" : "#6d7986";
    for (let x = 10; x < 512; x += 24) { g.beginPath(); g.arc(x, y - 10, 4, 0, 6.3); g.fill(); g.beginPath(); g.arc(x + 12, y + 10, 4, 0, 6.3); g.fill(); }
  }
  g.fillStyle = seam; g.fillRect(0, 0, 5, 1024); g.fillRect(507, 0, 5, 1024);
  g.fillStyle = kind === "brown" ? "#5c3020" : "#6d7986";
  for (let y = 8; y < 1024; y += 22) { g.beginPath(); g.arc(12, y, 4, 0, 6.3); g.fill(); g.beginPath(); g.arc(500, y + 11, 4, 0, 6.3); g.fill(); }
  if (kind !== "bare") { // molasses weeping out of the seams and running down
    for (let i = 0; i < (kind === "leak" ? 26 : 10); i++) {
      const x = 20 + r() * 470, y0 = Math.floor(r() * 7 + 1) * course, len = 60 + r() * (kind === "leak" ? 420 : 160), w = 5 + r() * 9;
      const gr = g.createLinearGradient(0, y0, 0, y0 + len);
      gr.addColorStop(0, kind === "leak" ? "rgba(70,30,12,0.95)" : "rgba(45,20,10,0.55)"); gr.addColorStop(1, "rgba(70,30,12,0)");
      g.fillStyle = gr; g.fillRect(x - w / 2, y0, w, len);
      g.fillStyle = kind === "leak" ? "rgba(60,25,10,0.95)" : "rgba(45,20,10,0.5)"; g.beginPath(); g.ellipse(x, y0 + len * 0.55, w * 0.7, w, 0, 0, 6.3); g.fill();
    }
  }
});
const molassesTex = () => ctex("molasses", 512, 512, (g, r) => {
  // liquid, not wood: a soft base, wide blurred swirls and a few thin glossy ribbons
  g.fillStyle = "#4a210d"; g.fillRect(0, 0, 512, 512);
  g.filter = "blur(10px)";
  for (let i = 0; i < 26; i++) {
    const y = r() * 512, x = r() * 512, l = 120 + r() * 260;
    g.strokeStyle = r() > 0.5 ? "rgba(122,60,24,0.45)" : "rgba(30,12,5,0.4)"; g.lineWidth = 18 + r() * 30;
    const a = 50 * (r() - 0.5), b = 50 * (r() - 0.5), c = 20 * (r() - 0.5);
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { g.beginPath(); g.moveTo(x - l / 2 + ox, y + oy); g.bezierCurveTo(x - l / 6 + ox, y + a + oy, x + l / 6 + ox, y + b + oy, x + l / 2 + ox, y + c + oy); g.stroke(); }
  }
  g.filter = "blur(2px)";
  for (let i = 0; i < 14; i++) {
    const y = r() * 512, x = r() * 512, l = 60 + r() * 140;
    g.strokeStyle = "rgba(170,96,44,0.35)"; g.lineWidth = 2 + r() * 3;
    const a = 16 * (r() - 0.5), b = 16 * (r() - 0.5), c = 8 * (r() - 0.5);
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.bezierCurveTo(x + l * 0.3 + ox, y + a + oy, x + l * 0.7 + ox, y + b + oy, x + l + ox, y + c + oy); g.stroke(); }
  }
  g.filter = "none";
});
const latticeTex = () => ctex("lattice", 512, 128, (g) => {
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = "#3d414c"; g.fillRect(0, 0, 512, 16); g.fillRect(0, 112, 512, 16);
  g.strokeStyle = "#3d414c"; g.lineWidth = 12;
  for (let x = -128; x < 640; x += 64) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 64, 120); g.stroke(); g.beginPath(); g.moveTo(x + 64, 8); g.lineTo(x, 120); g.stroke(); }
  g.fillStyle = "#3d414c"; for (let x = 0; x < 512; x += 128) g.fillRect(x, 0, 12, 128);
});
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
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

// tank staves, flood grid, el railway
const NST = 36;
const FX0 = -110, FX1 = 110, FZ0 = WHARF_Z, FZ1 = 7.6, FD = 1.0;
const CNT = 220, CNP = 26; // curl: samples around the front, samples along the lip profile
const FNX = Math.round((FX1 - FX0) / FD) + 1, FNZ = Math.round((FZ1 - FZ0) / FD) + 1;
const ELX = Array.from({ length: 121 }, (_, k) => -150 + k * 2.5);
const COLX = Array.from({ length: 31 }, (_, k) => -150 + k * 10);
const elW = (x: number) => Math.exp(-(((x - 4) / 11) ** 2));

export class World {
  root = new THREE.Group();
  /** the lens is inside the molasses this frame (Molasses.tsx needs nothing: a brown sphere around the lens covers it) */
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
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private snow = new THREE.Group(); private piles = new THREE.Group();
  private staves: { g: THREE.Group; th: number; m: THREE.Mesh }[] = [];
  private tankMats: Record<"bare" | "leak" | "brown", THREE.Material>;
  private roof: THREE.Mesh; private tankBase: THREE.Mesh;
  private scaffold = new THREE.Group(); private ladder = new THREE.Group();
  private deck: THREE.InstancedMesh; private girders: THREE.InstancedMesh; private cols: THREE.InstancedMesh; private caps: THREE.InstancedMesh;
  private shed = new THREE.Group();
  private flood: THREE.Mesh; private fGeo: THREE.BufferGeometry;
  private curl: THREE.Mesh; private cGeo: THREE.BufferGeometry;
  private under: THREE.Mesh;
  private table = new THREE.Group(); private sill: THREE.Mesh;
  private smoke: { m: THREE.Mesh; mat: THREE.MeshLambertMaterial; top: V3; k: number }[] = [];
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
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    // ---- ground: street, sidewalks, wharf yard, harbour wall, water ----
    const b = new Batch();
    const cob = lam("cobbleHD", () => ({ map: cobbleHD() })), side = lam("walkHD", () => ({ map: stoneHD("walkHD", ["#cfc6b8", "#c6bcad", "#d6cdc0", "#bfb5a6"], "#9f9586") }));
    const yard = lam("yardHD", () => ({ map: cobbleHD(), color: "#cbbca6" })), wall = lam("wharfWall", () => ({ map: stoneHD("wharfHD", ["#a99d8e", "#9f9384", "#b1a596", "#968a7c"], "#7a6f63") }));
    b.add(quadUp(-600, 600, -6, 6, 150, 3), cob);
    b.add(quadUp(-600, 600, 6, 600, 300, 297, 0), side);
    b.add(quadUp(-600, 600, -8, -6, 300, 1, 0.12), side);
    b.add(boxGeo(V(-600, 0, -8.05), V(600, 0.12, -7.95)), side);
    b.add(quadUp(-600, 600, WHARF_Z, -8, 150, 10.5), yard);
    { // harbour wall facing the water
      const g = new THREE.BufferGeometry(), y0 = WATER_Y - 1, y1 = 0, z = WHARF_Z;
      g.setAttribute("position", new THREE.Float32BufferAttribute([600, y0, z, -600, y0, z, -600, y1, z, 600, y0, z, -600, y1, z, 600, y1, z], 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(Array(6).fill([0, 0, -1]).flat(), 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 300, 0, 300, 1, 0, 0, 300, 1, 0, 1], 2));
      b.add(g, wall);
    }
    // tank foundation ring + floor
    const conc = lam("concrete", () => ({ color: "#c9c2b6" }));
    b.add(new THREE.CylinderGeometry(TANK_R + 0.6, TANK_R + 0.8, 0.5, 48).translate(TANK[0], 0.2, TANK[2]), conc);
    b.build(R);
    // snow on roofs (winter shots) comes from the town builder; piles along the curbs
    const snowB = new Batch();
    buildBoston(R, kit, sightLines(), snowB);
    snowB.build(this.snow, false);
    R.add(this.snow);
    const pileM = lam("snowPile", () => ({ color: "#f2f5fa" })), r = mulberry(7);
    const mound = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let x = -140; x < 140; x += 2.2 + r() * 3) for (const zc of [7.2, -6.7]) {
      if (r() < 0.35) continue;
      const m = new THREE.Mesh(mound, pileM); m.position.set(x, 0.0, zc + (r() - 0.5) * 0.5); m.scale.set(0.8 + r() * 1.2, 0.25 + r() * 0.3, 0.5 + r() * 0.3);
      m.receiveShadow = true; m.castShadow = true; this.piles.add(m);
    }
    R.add(this.piles);

    // water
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
    waterM.customProgramCacheKey = () => "harbour1";
    const wm = new THREE.Mesh(quadUp(-900, 900, -900, WHARF_Z, 1, 1, WATER_Y), waterM);
    wm.receiveShadow = true; R.add(wm);

    // ---- the tank: 36 riveted staves, each pivoting on its base edge; conical roof ----
    this.tankMats = {
      bare: lam("tankBare", () => ({ map: plateTex("bare"), side: THREE.DoubleSide })),
      leak: lam("tankLeak", () => ({ map: plateTex("leak"), side: THREE.DoubleSide })),
      brown: lam("tankBrown", () => ({ map: plateTex("brown"), side: THREE.DoubleSide })),
    };
    const dth = (Math.PI * 2) / NST;
    for (let i = 0; i < NST; i++) {
      const th = (i + 0.5) * dth - Math.PI; // centre angle; 0 faces +z (the street)
      const geo = new THREE.CylinderGeometry(TANK_R, TANK_R, TANK_H, 3, 4, true, th - dth / 2, dth);
      const P = V(TANK[0] + TANK_R * Math.sin(th), 0, TANK[2] + TANK_R * Math.cos(th));
      geo.translate(TANK[0] - P.x, TANK_H / 2, TANK[2] - P.z);
      const m = new THREE.Mesh(geo, this.tankMats.brown); m.castShadow = true; m.receiveShadow = true;
      const g = new THREE.Group(); g.position.copy(P); g.add(m); R.add(g);
      this.staves.push({ g, th, m });
    }
    const roofM = lam("tankRoof", () => ({ color: "#6f7b88", side: THREE.DoubleSide }));
    this.roof = new THREE.Mesh(new THREE.ConeGeometry(TANK_R + 0.25, 2.4, NST, 1, true), roofM);
    this.roof.castShadow = true; R.add(this.roof);
    this.tankBase = new THREE.Mesh(new THREE.CircleGeometry(TANK_R - 0.05, 48).rotateX(-Math.PI / 2), lam("tankFloor", () => ({ color: "#5a3a26" })));
    this.tankBase.position.set(TANK[0], 0.46, TANK[2]); R.add(this.tankBase);
    // 1915 scaffold (construction flashback) and the painter's ladder
    const wood = lam("wood", () => ({ map: beam() }));
    const zWall = (x: number) => TANK[2] + Math.sqrt(TANK_R ** 2 - x * x);
    for (let x = -6; x <= 8; x += 2) {
      const z = zWall(x) + 1.0;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 10.5, 6).translate(0, 5.25, 0), wood); pole.position.set(x, 0, z); this.scaffold.add(pole);
      for (const y of [3, 6, 9]) {
        const pl = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 0.6), wood); pl.position.set(x + 1, y, (z + zWall(x + 2) + 1.0) / 2 - 0.25);
        pl.rotation.y = Math.atan2(zWall(x) - zWall(x + 2), 2); this.scaffold.add(pl);
      }
    }
    this.scaffold.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    R.add(this.scaffold);
    const foot = V(-3, 0, -12.7), top = V(-3, 5.6, zWall(-3) + 0.12);
    for (const dx of [-0.25, 0.25]) this.ladder.add(beamMesh(foot.clone().add(V(dx, 0, 0)), top.clone().add(V(dx, 0, 0)), 0.07, wood));
    for (let k = 1; k < 14; k++) { const p = foot.clone().lerp(top, k / 14); this.ladder.add(beamMesh(p.clone().add(V(-0.25, 0, 0)), p.clone().add(V(0.25, 0, 0)), 0.04, wood)); }
    this.ladder.traverse((o) => { o.castShadow = true; }); R.add(this.ladder);

    // ---- elevated railway: deck segments, lattice girders, columns + cross caps (instanced, bent per frame) ----
    const iron = twoTone(new THREE.MeshPhongMaterial({ color: "#3d414c", specular: "#8a8a8a", shininess: 50 }), 0.15);
    const lat = lam("lattice", () => ({ map: latticeTex(), alphaTest: 0.5, side: THREE.DoubleSide }));
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const im = new THREE.InstancedMesh(g, m, n); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; R.add(im); return im;
    };
    this.deck = inst(new THREE.BoxGeometry(2.56, 0.5, 5.0), lam("elDeck", () => ({ map: rep(beam(), 1, 2), color: "#8a7a6a" })), ELX.length);
    this.girders = inst(new THREE.BoxGeometry(2.56, 1.5, 0.16), lat, ELX.length * 2);
    this.cols = inst(new THREE.BoxGeometry(0.45, EL_Y, 0.45).translate(0, EL_Y / 2, 0), iron, COLX.length * 2);
    this.caps = inst(new THREE.BoxGeometry(0.5, 0.45, 6.8), iron, COLX.length);

    // ---- the paving-department shed in the wave's path ----
    const shedW = lam("shedWall", () => ({ map: rep(beam(), 2, 1), color: "#c9a06a" }));
    const shedBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 4.2).translate(0, 1.6, 0), shedW);
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.25, 4.8).translate(0, 3.35, 0), lam("shedRoof", () => ({ color: "#6a5a52" })));
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.06).translate(0, 1.05, 2.12), lam("shedDoor", () => ({ color: "#3f5f6a" })));
    this.shed.add(shedBody, shedRoof, door); this.shed.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    this.shed.position.set(...SHED); R.add(this.shed);

    // ---- the flood: a heightfield over street and yard, glossy dark molasses ----
    this.fGeo = new THREE.BufferGeometry();
    const n = FNX * FNZ, uv = new Float32Array(n * 2), idx: number[] = [];
    for (let j = 0; j < FNZ; j++) for (let i = 0; i < FNX; i++) { const k = j * FNX + i; uv[k * 2] = (FX0 + i * FD) / 7; uv[k * 2 + 1] = (FZ0 + j * FD) / 7; }
    for (let j = 0; j < FNZ - 1; j++) for (let i = 0; i < FNX - 1; i++) { const a = j * FNX + i, c = a + 1, d = a + FNX, e = d + 1; idx.push(a, d, c, c, d, e); }
    this.fGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.fGeo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.fGeo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    this.fGeo.setIndex(idx);
    this.fGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const molM = twoTone(new THREE.MeshPhongMaterial({ map: rep(molassesTex(), 1, 1), color: "#ffffff", vertexColors: true, specular: "#e0a060", shininess: 70, side: THREE.DoubleSide }), 0.15);
    this.flood = new THREE.Mesh(this.fGeo, molM); this.flood.frustumCulled = false; this.flood.receiveShadow = true; this.flood.castShadow = false;
    R.add(this.flood);
    // ---- the breaking crest: a tube-like lip riding on the front, curling forward over the wave face ----
    {
      const nc = CNT * CNP, ci: number[] = [];
      for (let a = 0; a < CNT; a++) for (let b = 0; b < CNP - 1; b++) {
        const a2 = (a + 1) % CNT, p0 = a * CNP + b, p1 = a * CNP + b + 1, p2 = a2 * CNP + b, p3 = a2 * CNP + b + 1;
        ci.push(p0, p2, p1, p1, p2, p3);
      }
      this.cGeo = new THREE.BufferGeometry();
      this.cGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nc * 3), 3));
      this.cGeo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nc * 3), 3));
      this.cGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(nc * 3), 3));
      this.cGeo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(nc * 2), 2));
      this.cGeo.setIndex(ci);
      this.curl = new THREE.Mesh(this.cGeo, molM); this.curl.frustumCulled = false; this.curl.castShadow = true; this.curl.receiveShadow = true;
      R.add(this.curl);
    }
    this.under = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 8), new THREE.MeshBasicMaterial({ color: "#2c1206", side: THREE.BackSide, depthTest: false, fog: false }));
    this.under.renderOrder = 10; this.under.layers.set(NOINK); this.under.frustumCulled = false; R.add(this.under);

    // ---- the engineer's drafting table on the wharf; the honey jar's window sill ----
    const top2 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 1.0), wood); top2.position.set(TABLE[0], 0.95, TABLE[2]); top2.rotation.x = -0.12;
    this.table.add(top2);
    for (const [dx, dz] of [[-0.75, -0.42], [0.75, -0.42], [-0.75, 0.42], [0.75, 0.42]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.06).translate(0, 0.475, 0), wood); leg.position.set(TABLE[0] + dx, 0, TABLE[2] + dz); this.table.add(leg);
    }
    this.table.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); R.add(this.table);
    this.sill = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.36), lam("trimStone", () => ({ color: "#efe3c8" })));
    this.sill.position.set(SILL[0], SILL[1] - 0.04, SILL[2] + 0.07); this.sill.receiveShadow = true; R.add(this.sill);

    // chimney smoke over the North End
    const smokeT = smokeTex();
    for (const [top3, nk] of [[[-60, 24, 40], 6], [[40, 26, 52], 6]] as const)
      for (let k = 0; k < nk; k++) {
        const mat = new THREE.MeshLambertMaterial({ map: smokeT, transparent: true, depthWrite: false });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.layers.set(NOINK);
        this.smoke.push({ m, mat, top: top3 as unknown as V3, k: k / nk }); R.add(m);
      }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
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
    const t = f / FPS, s = SHOTS[id - 1], L = LIGHTS[s.light], sB = sAt(id, t);
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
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
    const W = this.WU, wc = K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t;
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // ---- season ----
    this.snow.visible = this.piles.visible = s.winter;
    const pk = s.set === "mild" ? 0.55 : s.set === "cold" ? 1.0 : 0.8;
    this.piles.scale.set(1, pk, 1);
    for (const sm of this.smoke) {
      const u = (t * 0.11 + sm.k) % 1, sz = 3 + u * 9;
      sm.m.position.set(sm.top[0] - u * 18, sm.top[1] + u * 13 + u * u * 4, sm.top[2] + u * 3);
      sm.m.scale.set(sz, sz, 1); sm.m.quaternion.copy(cam.quaternion);
      sm.mat.opacity = 0.75 * (1 - u) ** 1.2;
      sm.m.visible = s.winter;
    }
    // ---- tank ----
    this.poseTank(id, t, sB);
    this.scaffold.visible = s.tank === "build";
    this.ladder.visible = s.set === "paint";
    this.table.visible = s.set === "stamp";
    this.sill.visible = s.set === "frost";
    // ---- el railway + shed ----
    const after = s.tank === "burst" || s.tank === "wreck";
    this.poseEl(s.tank === "wreck" ? 1 : after ? elBend(sB) : 0);
    const k = s.tank === "wreck" ? 1 : after ? shedHit(sB) : 0, sx = SHED[0] - TANK[0], sz = SHED[2] - TANK[2], sl = Math.hypot(sx, sz);
    this.shed.position.set(SHED[0] + (sx / sl) * 3.6 * k, 0.15 * Math.sin(Math.PI * k), SHED[2] + (sz / sl) * 3.6 * k);
    this.shed.rotation.set(0.0, 0.45 * k, -0.22 * k);
    this.shed.visible = s.tank !== "gone";
    // ---- flood ----
    this.poseFlood(s.flood, sB, t);
    const hc = s.flood === "live" ? floodH(cam.position.x, cam.position.z, sB) : 0;
    this.underFlood = cam.position.y < hc - 0.05;
    this.under.visible = this.underFlood; this.under.position.copy(cam.position);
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

  private poseTank(id: number, t: number, sB: number) {
    const s = SHOTS[id - 1], gone = s.tank === "gone", wreck = s.tank === "wreck";
    const mat = s.tank === "build" ? this.tankMats.bare : s.tank === "leak" ? (brownAt(id, t) ? this.tankMats.brown : this.tankMats.leak) : this.tankMats.brown;
    const g = s.set === "groan" ? groanAt(t) : 0, burst = s.tank === "burst";
    const q = new THREE.Quaternion(), ax = V(0, 0, 0);
    for (let i = 0; i < this.staves.length; i++) {
      const st = this.staves[i];
      st.g.visible = !gone; st.m.material = mat;
      const fall = burst ? staveFall(st.th, sB) : wreck ? (Math.cos(st.th) > -0.25 ? 1 : 0.08) : 0;
      ax.set(Math.cos(st.th), 0, -Math.sin(st.th));
      q.setFromAxisAngle(ax, (Math.PI / 2 - 0.04) * fall);
      st.g.quaternion.copy(q);
      const wob = g * 0.035 * Math.sin(t * 31 + i * 1.7);
      // fallen staves slide outward with the flood a little
      const out = wob + (burst ? 1.6 * smooth((sB - 0.6) / 2) * fall : wreck ? 1.6 * fall : 0);
      st.g.position.set(TANK[0] + (TANK_R + out) * Math.sin(st.th), 0, TANK[2] + (TANK_R + out) * Math.cos(st.th));
    }
    this.roof.visible = !gone && !wreck;
    if (burst && sB > 0) {
      const drop = Math.min(TANK_H - 1.2, 4.9 * sB * sB);
      this.roof.position.set(TANK[0] + 0.8 * smooth(sB / 1.5), TANK_H + 1.2 - drop, TANK[2] + 1.2 * smooth(sB / 1.5));
      this.roof.rotation.set(0.32 * smooth(sB / 1.4), 0, -0.18 * smooth(sB / 1.4));
    } else { this.roof.position.set(TANK[0], TANK_H + 1.2 + g * 0.03 * Math.sin(t * 23), TANK[2]); this.roof.rotation.set(0, 0, 0); }
    this.tankBase.visible = !gone;
  }

  private poseEl(b: number) {
    const q = new THREE.Quaternion(), e = new THREE.Euler(), one = V(1, 1, 1), pos = V(0, 0, 0);
    const dy = (x: number) => -2.6 * b * elW(x), dz = (x: number) => 1.5 * b * elW(x);
    ELX.forEach((x, k) => {
      const sy = (dy(x + 1) - dy(x - 1)) / 2, sz = (dz(x + 1) - dz(x - 1)) / 2;
      e.set(0, -Math.atan(sz), Math.atan(sy)); q.setFromEuler(e);
      this.deck.setMatrixAt(k, this.m4.compose(pos.set(x, EL_Y + 0.25 + dy(x), dz(x)), q, one));
      for (const [i, zz] of [[0, -2.55], [1, 2.55]] as const) this.girders.setMatrixAt(k * 2 + i, this.m4.compose(pos.set(x, EL_Y + 0.85 + dy(x), zz + dz(x)), q, one));
    });
    COLX.forEach((x, k) => {
      const w = elW(x);
      e.set(-0.32 * b * w, 0, 0.08 * b * w); q.setFromEuler(e);
      for (const [i, zz] of [[0, -3.1], [1, 3.1]] as const) this.cols.setMatrixAt(k * 2 + i, this.m4.compose(pos.set(x, 0, zz + 0.3 * b * w), q, one));
      e.set(0, 0, 0); q.setFromEuler(e);
      this.caps.setMatrixAt(k, this.m4.compose(pos.set(x, EL_Y - 0.2 + dy(x) * 0.9, dz(x)), q, one));
    });
    for (const im of [this.deck, this.girders, this.cols, this.caps]) im.instanceMatrix.needsUpdate = true;
  }

  /** the curling lip on top of the front: a spiral cross-section (back slope -> over the top -> forward -> tucked under)
   *  swept around the tank centre at the front radius; it grows with the front height and melts into the crest as the
   *  wave flattens out, wobbles along its length and its texture flows over the top. */
  private poseCurl(on: boolean, sB: number, t: number) {
    const H = Hf(sB), R = Rf(sB), amp = on ? smooth((H - 2.4) / 2.6) * smooth(sB / 0.45) : 0;
    this.curl.visible = amp > 0.01;
    if (!this.curl.visible) return;
    const p = this.cGeo.attributes.position.array as Float32Array, col = this.cGeo.attributes.color.array as Float32Array;
    const uv = this.cGeo.attributes.uv.array as Float32Array;
    const PH0 = (165 * Math.PI) / 180, PH1 = (-135 * Math.PI) / 180;
    for (let a = 0; a < CNT; a++) {
      const th = (a / CNT) * Math.PI * 2, dx = Math.sin(th), dz = Math.cos(th);
      const wob = 1 + 0.16 * Math.sin(5 * th + 1.7 * t) + 0.09 * Math.sin(13 * th - 2.3 * t) + 0.05 * Math.sin(29 * th + 3.1 * t);
      const zc = TANK[2] + dz * R, keep = smooth((zc - WHARF_Z - 2) / 4);
      const rho = 0.4 * H * amp * wob * keep, cx = R + 0.25 * rho, cy = (1.12 * H - rho) * keep;
      for (let b = 0; b < CNP; b++) {
        const u = b / (CNP - 1), ph = PH0 + (PH1 - PH0) * u, rr = rho * (1 - 0.5 * u);
        const along = cx + rr * Math.cos(ph), y = cy + rr * Math.sin(ph), k = a * CNP + b;
        p[k * 3] = TANK[0] + dx * along; p[k * 3 + 1] = y; p[k * 3 + 2] = TANK[2] + dz * along;
        // dark glossy back, amber where the lip thins out and light shines through it, darker again deep in the tube
        const thin = Math.max(0, Math.min(1, u * 1.8 - 0.35)) * (1 - 0.55 * Math.max(0, (u - 0.75) / 0.25));
        col[k * 3] = 0.5 + 1.15 * thin; col[k * 3 + 1] = 0.42 + 0.68 * thin; col[k * 3 + 2] = 0.38 + 0.2 * thin;
        uv[k * 2] = (th * R) / 7; uv[k * 2 + 1] = u * 2.2 - t * 0.9;
      }
    }
    this.cGeo.attributes.position.needsUpdate = true; this.cGeo.attributes.color.needsUpdate = true; this.cGeo.attributes.uv.needsUpdate = true;
    this.cGeo.computeVertexNormals(); this.cGeo.computeBoundingSphere();
  }

  private poseFlood(mode: "none" | "live" | "stain", sB: number, t: number) {
    this.poseCurl(mode === "live", sB, t);
    this.flood.visible = mode !== "none";
    if (mode === "none") return;
    const p = this.fGeo.attributes.position.array as Float32Array, nrm = this.fGeo.attributes.normal.array as Float32Array;
    const col = this.fGeo.attributes.color.array as Float32Array, uvs = this.fGeo.attributes.uv.array as Float32Array;
    const H = new Float32Array(FNX * FNZ);
    for (let j = 0; j < FNZ; j++) {
      const z = FZ0 + j * FD;
      for (let i = 0; i < FNX; i++) {
        const x = FX0 + i * FD;
        let h = mode === "live" ? floodH(x, z, sB) : 0.05 * Math.min(1, settled(Math.hypot(x - TANK[0], z - TANK[2])) * 4) * smooth((z - WHARF_Z) / 1.5);
        // slow folds on the settled flood; they stop moving as it cools ("set like glue")
        if (h > 0.05 && mode === "live") {
          const tt = sB > 60 ? 0 : t;
          h += 0.045 * Math.sin(x * 0.9 + z * 0.35 + tt * 1.3) * Math.sin(z * 0.8 - x * 0.2 + tt * 0.9) * Math.min(1, h);
        }
        H[j * FNX + i] = h;
      }
    }
    for (let j = 0; j < FNZ; j++) for (let i = 0; i < FNX; i++) {
      const k = j * FNX + i, h = H[k];
      p[k * 3] = FX0 + i * FD; p[k * 3 + 1] = h > 0.025 ? h + 0.015 : -0.08; p[k * 3 + 2] = FZ0 + j * FD;
      // texture runs up the wave face instead of being stretched into vertical stripes
      uvs[k * 2] = (FX0 + i * FD) / 7; uvs[k * 2 + 1] = (FZ0 + j * FD + 1.2 * h) / 7;
      const hx = H[j * FNX + Math.min(FNX - 1, i + 1)] - H[j * FNX + Math.max(0, i - 1)], hz = H[Math.min(FNZ - 1, j + 1) * FNX + i] - H[Math.max(0, j - 1) * FNX + i];
      const nx = -hx / (2 * FD), nz = -hz / (2 * FD), l = Math.hypot(nx, 1, nz);
      nrm[k * 3] = nx / l; nrm[k * 3 + 1] = 1 / l; nrm[k * 3 + 2] = nz / l;
      // syrup is see-through where it is thin and steep: amber on the wave face and the lip, near-black in the flat
      const steep = Math.min(1, (1 - 1 / l) * 3.2), crest = Math.min(1, Math.max(0, (h - 0.9) / 3)) * (0.3 + 0.7 * steep);
      const k2 = Math.min(1, 0.1 + 0.6 * steep), a2 = crest * 1.4;
      col[k * 3] = 0.42 + 0.9 * k2 + 0.6 * a2; col[k * 3 + 1] = 0.36 + 0.55 * k2 + 0.45 * a2; col[k * 3 + 2] = 0.34 + 0.22 * k2 + 0.2 * a2;
    }
    this.fGeo.attributes.position.needsUpdate = true; this.fGeo.attributes.normal.needsUpdate = true; this.fGeo.attributes.color.needsUpdate = true; this.fGeo.attributes.uv.needsUpdate = true;
    this.fGeo.computeBoundingSphere();
  }
}

/** per-set sun override (az from the lens axis, el) */
// most shots look at the tank or a facade: the sun comes from behind the lens so faces and the tank wall are lit
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  hook: { az: 120, el: 34 }, est: { az: 120, el: 35 }, build: { az: 150, el: 16 }, paint: { az: 140, el: 38 }, cold: { az: 125, el: 30 },
  mild: { az: 125, el: 30 }, groan: { az: 140, el: 36 }, burst: { az: 130, el: 34 }, run: { az: 120, el: 34 }, shed: { az: 130, el: 34 },
  el: { az: 120, el: 40 }, frost: { az: 110, el: 26 }, stuck: { az: 125, el: 30 }, memorial: { az: 10, el: 8 }, company: { az: 135, el: 34 },
  court: { az: 135, el: 34 }, stamp: { az: 135, el: 36 }, summer: { az: 140, el: 16 },
};
const mulberry = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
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
