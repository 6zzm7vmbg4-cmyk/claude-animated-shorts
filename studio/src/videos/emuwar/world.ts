// The wheat belt near Campion, Western Australia, November-December 1932, as one three.js scene: sky, paddocks, the
// road and the wheat, the fence (one post falls), the farmyard with a turning windpump, the dam, the army truck, the
// Lewis guns, the camp and the heap of spent cases. update(id, f, camera) poses everything for shot `id` at frame f
// (a pure function of id + f). Characters and effects come from cast.ts as lit / unlit cards.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { V, lam, Kit, Ray, kitClone, boxGeo } from "./build";
import { ctex, waterNear, waterFar, cloudHD, rep } from "./paint";
import { buildOutback, crateMat } from "./outback";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHOTS, SID, camAt, V3, FOREGROUND, ShotDef, FENCE_Z, POST_FALL, DAM, DAM_R, WINDPUMP, GUN_HOOK, GUN_DAM, TABLE,
  truckArriveX, TRUCK_STOP_X, chaseTruckX, CHASE_Z, AIM_TRUCK, homeTruckX, bump, smooth, W,
} from "./story";

// ---------------- assets ----------------
const KENNEY = ["plant_bushDetailed"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const dustTex = () => ctex("dustCloud", 256, 256, (g) => {
  for (const [x, y, rr, c] of [[90, 150, 60, "#d8b088"], [150, 120, 70, "#e2bf98"], [170, 165, 55, "#d8b088"], [120, 100, 50, "#ead0ae"]] as const) {
    g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rr, rr * 0.85, 0, 0, 6.3); g.fill();
  }
});
const truckDoorTex = () => ctex("truckDoor", 256, 256, (g) => {
  g.fillStyle = "#5d6b4a"; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#2f3828"; g.lineWidth = 8; g.strokeRect(20, 20, 216, 216);
  g.fillStyle = "#9cb8c8"; g.fillRect(40, 34, 176, 92); g.strokeRect(40, 34, 176, 92);
  g.fillStyle = "#2f3828"; g.fillRect(170, 150, 40, 10);
});

/** every lens position of the film looking at its subject (trees and props that block one are left out) */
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

// ---------------- the Lewis gun (3D, ~1.25 m): fat cooling shroud, pan magazine on top, wooden stock, bipod ----------------
const lewisGun = () => {
  const g = new THREE.Group();
  const iron = twoTone(new THREE.MeshPhongMaterial({ color: "#3b3f3a", specular: "#777777", shininess: 40 }), 0.15);
  const wood = lam("gunStock", () => ({ color: "#8a5a34" })), pan = lam("gunPan", () => ({ color: "#4a4e48" }));
  const along = (geo: THREE.BufferGeometry) => geo.rotateZ(-Math.PI / 2); // cylinders lie along +x (the muzzle direction)
  g.add(new THREE.Mesh(along(new THREE.CylinderGeometry(0.065, 0.065, 0.62, 16)).translate(0.36, 0, 0), iron)); // shroud
  g.add(new THREE.Mesh(along(new THREE.CylinderGeometry(0.075, 0.065, 0.06, 16)).translate(0.69, 0, 0), iron)); // muzzle cap
  g.add(new THREE.Mesh(along(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8)).translate(0.78, 0, 0), iron)); // barrel tip
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.08).translate(-0.12, -0.01, 0), iron)); // receiver
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 28).translate(-0.06, 0.09, 0), pan)); // pan magazine
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 10).translate(-0.06, 0.13, 0), iron));
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.09, 0.05).translate(-0.45, -0.05, 0), wood); stock.rotation.z = 0.08; g.add(stock);
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.04).translate(-0.2, -0.1, 0), wood)); // grip
  for (const s of [-1, 1]) { // bipod legs splayed forward and out
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6).translate(0, -0.21, 0), iron);
    leg.position.set(0.55, -0.02, 0); leg.rotation.set(s * 0.35, 0, 0.35); g.add(leg);
  }
  g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  return g;
};

// ---------------- the army truck (3D, ~5.2 m): cab, bonnet, mudguards, flat tray with a gun pedestal, four wheels ----------------
type Truck = { g: THREE.Group; body: THREE.Group; wheels: THREE.Mesh[]; gun: THREE.Group; cargo: THREE.Group };
const makeTruck = (): Truck => {
  const g = new THREE.Group(), body = new THREE.Group();
  const paint = lam("truckPaint", () => ({ color: "#5d6b4a" })), dark = lam("truckDark", () => ({ color: "#2e3029" }));
  const timber = lam("trayWood", () => ({ color: "#a07a50" })), glass = lam("truckGlass", () => ({ color: "#9cb8c8" }));
  const door = lam("truckDoorHD", () => ({ map: truckDoorTex() }));
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, p: V3) => { const x = new THREE.Mesh(geo, m); x.position.set(...p); body.add(x); return x; };
  // local frame: +x is forward (the bonnet), y up, tray behind the cab
  add(new THREE.BoxGeometry(1.35, 0.75, 1.3), paint, [1.65, 1.05, 0]); // bonnet
  add(new THREE.BoxGeometry(0.1, 0.62, 1.1), dark, [2.36, 1.02, 0]); // radiator
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.13, 12, 8), lam("lamp", () => ({ color: "#e8e2c8" })), [2.38, 1.35, s * 0.55]);
  add(new THREE.BoxGeometry(1.2, 1.25, 1.65), door, [0.45, 1.5, 0]); // cab
  add(new THREE.BoxGeometry(1.3, 0.08, 1.75), dark, [0.45, 2.16, 0]); // cab roof
  add(new THREE.BoxGeometry(0.06, 0.5, 1.3), glass, [1.06, 1.82, 0]); // windscreen
  add(new THREE.BoxGeometry(2.9, 0.12, 1.9), timber, [-1.55, 1.08, 0]); // tray floor
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(2.9, 0.32, 0.06), timber, [-1.55, 1.3, s * 0.93]); // tray sides
  add(new THREE.BoxGeometry(0.06, 0.32, 1.9), timber, [-2.98, 1.3, 0]);
  for (const s of [-1, 1]) { // mudguards
    add(new THREE.BoxGeometry(0.95, 0.1, 0.38), dark, [1.6, 0.86, s * 0.82]);
    add(new THREE.BoxGeometry(0.95, 0.1, 0.38), dark, [-1.9, 0.98, s * 0.92]);
  }
  add(new THREE.BoxGeometry(5.0, 0.2, 0.9), dark, [-0.2, 0.62, 0]); // chassis
  const ped = add(new THREE.CylinderGeometry(0.06, 0.09, 0.75, 10), dark, [-1.4, 1.5, 0]); ped.name = "pedestal";
  const wheels: THREE.Mesh[] = [];
  const tyre = lam("tyre", () => ({ color: "#26252a" })), hub = lam("hub", () => ({ color: "#8a2f2a" }));
  for (const [x, z] of [[1.6, 0.85], [1.6, -0.85], [-1.9, 0.92], [-1.9, -0.92]] as const) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 20).rotateX(Math.PI / 2), tyre);
    w.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 12).rotateX(Math.PI / 2), hub));
    w.position.set(x, 0.46, z); g.add(w); wheels.push(w);
  }
  const gun = lewisGun(); gun.position.set(-1.25, 1.98, 0); body.add(gun);
  const cargo = new THREE.Group(); // crates + two guns lying on top (arrive / bullets)
  const crate = crateMat();
  for (const [x, z, y] of [[-0.6, -0.45, 0], [-0.6, 0.35, 0], [-1.25, -0.45, 0], [-1.25, 0.35, 0], [-0.9, -0.05, 0.5], [-2.2, 0.4, 0]] as const) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.48, 0.7), crate); c.position.set(x, 1.38 + y, z); cargo.add(c);
  }
  for (const [z, a] of [[-0.3, 0.1], [0.35, -0.08]] as const) { const lg = lewisGun(); lg.position.set(-1.0, 1.95 + 0.12, z); lg.rotation.y = a; lg.scale.setScalar(0.95); cargo.add(lg); }
  body.add(cargo);
  g.add(body);
  g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  return { g, body, wheels, gun, cargo };
};

// ---------------- shell cases on the ground by the camp table ----------------
const CASES = 520;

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
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private post: THREE.Group; private wheel: THREE.Group;
  private truck: Truck;
  private gunHook: THREE.Group; private gunDam: THREE.Group; private seats = new THREE.Group();
  private cases: THREE.InstancedMesh;
  private dust: { m: THREE.Mesh; mat: THREE.MeshLambertMaterial; k: number }[] = [];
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
      m.position.set(Math.cos(a) * d, 110 + (i % 4) * 34, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }
    // ---- the place ----
    this.wheat = buildOutback(R, sightLines());
    // dam water (the harbour shader of the molasses short, recoloured by LOOK.water)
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
    waterM.customProgramCacheKey = () => "dam1";
    const wm = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), waterM);
    wm.position.set(DAM[0], 0.08, DAM[2]); wm.scale.set(DAM_R[0], 1, DAM_R[1]); wm.receiveShadow = true; R.add(wm);

    // ---- the post that falls (pivots on its base, toward the wheat) and the wires lying in the gap ----
    const postM = lam("post", () => ({ color: "#8c7a66" })), wireM = lam("wire", () => ({ color: "#5a5a60" }));
    this.post = new THREE.Group();
    this.post.add(new THREE.Mesh(boxGeo(V(-0.06, 0, -0.06), V(0.06, 1.2, 0.06)), postM));
    this.post.position.set(-10, 0, FENCE_Z); R.add(this.post);
    for (const [y0, k] of [[0.05, 0], [0.1, 1], [0.14, 2]] as const) { // slack wires on the ground, a little wavy
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 12; i++) { const x = -13 + (6 * i) / 12; pts.push(V(x, y0 + 0.04 * Math.sin(i * 1.7 + k), FENCE_Z - 0.4 - 0.9 * Math.sin((Math.PI * i) / 12) * (0.6 + 0.3 * k))); }
      R.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.014, 5), wireM));
    }
    // ---- windpump wheel ----
    this.wheel = new THREE.Group();
    const blade = lam("pumpBlade", () => ({ color: "#b9bec4", side: THREE.DoubleSide })), steel = lam("pumpSteel", () => ({ color: "#7d8288" }));
    for (let i = 0; i < 18; i++) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.2, 0.26).translate(0, 0.95, 0), blade);
      bl.rotation.set(0.35, 0, (i / 18) * Math.PI * 2, "ZXY"); this.wheel.add(bl);
    }
    this.wheel.add(new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.03, 6, 36), steel), new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 20), steel));
    const tail = new THREE.Group();
    tail.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.6).translate(0, 0, -1.3), steel));
    tail.add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.9, 1.1).translate(0, 0.1, -2.5), blade));
    const head = new THREE.Group(); head.position.set(WINDPUMP[0], 9.95, WINDPUMP[2]); head.rotation.y = 0.5;
    this.wheel.position.set(0, 0, 0.35); head.add(this.wheel, tail); R.add(head);
    head.traverse((o) => { o.castShadow = true; });
    // ---- truck, guns, seat crates ----
    this.truck = makeTruck(); R.add(this.truck.g);
    this.gunHook = lewisGun(); R.add(this.gunHook);
    this.gunDam = lewisGun(); R.add(this.gunDam);
    const crate = crateMat();
    for (const gp of [GUN_HOOK, GUN_DAM]) {
      const dir = gp === GUN_HOOK ? V(0, 0, -1) : V(1, 0, -0.3).normalize();
      // the gun's crate stand under the muzzle half, and the gunner's seat crate behind
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.75, 0.55), crate); st.position.set(gp[0] + dir.x * 0.35, gp[1] + 0.375, gp[2] + dir.z * 0.35);
      st.rotation.y = Math.atan2(-dir.z, dir.x); this.seats.add(st);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.6), crate); seat.position.set(gp[0] - dir.x * 0.95, gp[1] + 0.25, gp[2] - dir.z * 0.95);
      seat.rotation.y = st.rotation.y; this.seats.add(seat);
      const g = gp === GUN_HOOK ? this.gunHook : this.gunDam;
      g.position.set(gp[0] + dir.x * 0.15, gp[1] + 0.98, gp[2] + dir.z * 0.15); g.rotation.y = Math.atan2(-dir.z, dir.x);
    }
    this.seats.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); R.add(this.seats);
    if (GUN_DAM[1] > 0) { // the bank top the dam gun sits on
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, GUN_DAM[1], 20), lam("bank", () => ({ color: "#c49a72" })));
      pad.position.set(GUN_DAM[0] - 0.3, GUN_DAM[1] / 2, GUN_DAM[2]); pad.receiveShadow = true; R.add(pad);
    }
    // ---- spent cases by the major's table ----
    this.cases = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.07, 6).rotateZ(Math.PI / 2), lam("brass", () => ({ color: "#d9a63a" })), CASES);
    { const q = new THREE.Quaternion(), e = new THREE.Euler(), one = V(1, 1, 1);
      for (let i = 0; i < CASES; i++) {
        const a = Math.sin(i * 12.9898) * 43758.5453, u = a - Math.floor(a), b2 = Math.sin(i * 78.233) * 43758.5453, w = b2 - Math.floor(b2);
        const rr = 0.55 * Math.sqrt(u), th = w * 6.283, h = 0.32 * (1 - (rr / 0.55) ** 2) * (0.6 + 0.4 * ((i * 7) % 5) / 4);
        e.set((i % 7) * 0.4, (i % 11) * 0.6, (i % 5) * 0.3); q.setFromEuler(e);
        this.cases.setMatrixAt(i, this.m4.compose(V(TABLE[0] - 2.7 + rr * Math.cos(th), 0.03 + h * Math.random() * 0 + h * 0.85, TABLE[2] - 0.1 + rr * Math.sin(th) * 0.8), q, one));
      } }
    this.cases.castShadow = true; this.cases.receiveShadow = true; R.add(this.cases);
    { // a mound under the cases so the heap has a body
      const heap = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), lam("caseHeap", () => ({ color: "#c08f34" })));
      heap.scale.set(0.5, 0.26, 0.42); heap.position.set(TABLE[0] - 2.7, 0, TABLE[2] - 0.1); heap.receiveShadow = true; R.add(heap);
      this.casesHeap = heap;
    }
    // ---- dust clouds behind the truck ----
    const dt = dustTex();
    for (let k = 0; k < 10; k++) {
      const mat = new THREE.MeshLambertMaterial({ map: dt, transparent: true, depthWrite: false, color: "#e9cfb0" });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.layers.set(NOINK); m.visible = false;
      this.dust.push({ m, mat, k: k / 10 }); R.add(m);
    }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }
  private casesHeap!: THREE.Mesh;
  private wheat!: THREE.Mesh;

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

  /** truck pose for the shot: position, heading (rad, 0 = +x), wheel speed (m/s), bounce amount, cargo / mounted gun */
  private poseTruck(s: ShotDef, t: number) { // (dust clouds only by day: against the low sun they read as glowing panels)
    const T = this.truck;
    let vis = true, x = 0, z = 0, yaw = 0, v = 0, bk = 0, cargo = false, mounted = false;
    switch (s.set) {
      case "arrive": x = truckArriveX(t); z = 1.3; yaw = Math.PI; v = 10 * Math.max(0, W(56) - t); cargo = true; break;
      case "bullets": case "farmers": x = TRUCK_STOP_X; z = 1.3; yaw = Math.PI; cargo = true; vis = s.set === "bullets"; break;
      case "chase": x = chaseTruckX(t); z = CHASE_Z; yaw = 0; v = 9; bk = 1; mounted = true; break;
      case "aim": x = AIM_TRUCK[0]; z = AIM_TRUCK[2]; yaw = Math.atan2(-(9.5 - AIM_TRUCK[2]), 27 - AIM_TRUCK[0]); mounted = true; break;
      case "home": x = homeTruckX(t); z = -1.2; yaw = Math.PI; v = t > W(182) - 0.4 ? 6.5 : 0; bk = 0.25; mounted = true; break;
      default: vis = false;
    }
    T.g.visible = vis;
    if (!vis) return;
    T.g.position.set(x, 0, z); T.g.rotation.y = yaw;
    const [p, r, l] = bump(t, bk);
    T.body.position.y = l; T.body.rotation.set(r, 0, p);
    for (const w of T.wheels) w.rotation.z = -(v * t) / 0.46;
    T.cargo.visible = cargo; T.gun.visible = mounted;
    // dust behind a moving truck
    for (const d of this.dust) {
      d.m.visible = v > 1 && s.set !== "home";
      if (!d.m.visible) continue;
      const u = (t * 1.6 + d.k) % 1, back = -Math.cos(yaw), side = Math.sin(yaw);
      d.m.position.set(x + back * (3.2 + u * 7), 0.5 + u * 1.4, z + side * (3.2 + u * 7) + (d.k - 0.5) * 1.5);
      const sz = 1.2 + u * 3.2; d.m.scale.set(sz, sz, 1);
      d.mat.opacity = 0.5 * (1 - u) * Math.min(1, v / 6);
    }
  }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.1; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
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
    const Wu = this.WU, wc = K.water;
    untone(wc.near, Wu.wNearC.value); untone(wc.mid, Wu.wMidC.value); untone(wc.far, Wu.wFarC.value);
    untone(wc.crest, Wu.wCrest.value); untone(wc.trough, Wu.wTrough.value); untone(wc.glint, Wu.wGlint.value);
    Wu.wShade.value.set(...wc.shade); Wu.wTime.value = t;
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // ---- props by scene ----
    const fallen = s.set === "fence" ? smooth((t - POST_FALL) / 0.45) ** 2 : s.set === "invade" ? 0 : 1;
    this.post.rotation.x = -1.45 * fallen; // tips north, into the wheat
    this.wheel.rotation.z = -t * 2.2;
    this.wheat.layers.set(s.set === "invade" ? NOINK : 0); // from high up the row outlines turn into a grey grid
    this.poseTruck(s, t);
    this.gunHook.visible = s.set === "hook";
    this.gunDam.visible = s.set === "ambush";
    this.seats.children.forEach((o, i) => { o.visible = i < 2 ? s.set === "hook" : s.set === "ambush"; });
    this.cases.visible = this.casesHeap.visible = s.set === "count";
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 2.5 * sc2))) continue;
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

/** per-set sun override (az from the lens axis, el): mostly from behind the lens so faces read; golden backlit */
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  hook: { az: 140, el: 40 }, invade: { az: 130, el: 42 }, fence: { az: 140, el: 40 }, farmers: { az: 150, el: 38 }, arrive: { az: 130, el: 40 },
  bullets: { az: 140, el: 44 }, ambush: { az: 125, el: 38 }, chase: { az: 120, el: 40 }, aim: { az: 135, el: 38 }, lookout: { az: 150, el: 30 },
  count: { az: 130, el: 18 }, again: { az: 125, el: 40 }, tank: { az: 150, el: 34 }, home: { az: 8, el: 6 },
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
export { SID, rep };
