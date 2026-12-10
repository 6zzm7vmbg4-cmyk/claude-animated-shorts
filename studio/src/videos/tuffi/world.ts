// Wuppertal, 21 July 1950, as one three.js scene: sky, the river Wupper between stone walls, the quays and house rows
// climbing the valley sides, the Schwebebahn (A-frame supports, girder, Alter Markt station) and the hanging car,
// whose south wall bursts open when Tuffi leaves. update(id, f, camera) poses everything for shot `id` at frame f
// (a pure function of id + f).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, Kit, Ray, kitClone, buildWuppertal, makeTable } from "./build";
import { ctex, cobbleHD, stoneHD, waterNear, waterFar, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHOTS, camAt, FOREGROUND, ShotDef, WATER_Y, RIVER_Z, RAIL_Y, CAR_Y, CAR_L, CAR_W, CAR_H, MUD, DESK, PHOTO_T, D0, SID, WF,
  carX, carRoll, tauAt, holeAt, tuffiLocalX, TC,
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
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
/** car side: cream band with a row of windows (cut out), dark green skirt, 12 m x 2.6 m at 80 px/m */
const carSideTex = () => ctex("carSide", 960, 208, (g) => {
  g.fillStyle = "#e9dcc0"; g.fillRect(0, 0, 960, 208);
  g.fillStyle = "#2f6a5a"; g.fillRect(0, 128, 960, 80);
  g.fillStyle = "#d9c9a6"; g.fillRect(0, 120, 960, 8);
  g.fillStyle = "#c9b48a"; g.fillRect(0, 0, 960, 10);
  for (let i = 0; i < 6; i++) { const x = i * 160; g.clearRect(x + 22, 26, 116, 82); g.fillStyle = "#3a3a40"; g.fillRect(x, 0, 3, 208); g.fillRect(x + 157, 0, 3, 208); }
});
const carEndTex = () => ctex("carEnd", 256, 208, (g) => {
  g.fillStyle = "#e9dcc0"; g.fillRect(0, 0, 256, 208);
  g.fillStyle = "#2f6a5a"; g.fillRect(0, 128, 256, 80);
  g.clearRect(40, 26, 176, 82);
  g.fillStyle = "#f6e7a0"; g.beginPath(); g.arc(128, 160, 14, 0, 6.3); g.fill();
});
const mudTex = () => ctex("mudBar", 512, 512, (g, r) => {
  g.fillStyle = "#5e4630"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) { g.fillStyle = r() > 0.5 ? "rgba(140,104,70,0.35)" : "rgba(60,40,26,0.35)"; g.beginPath(); g.ellipse(r() * 512, r() * 512, 8 + r() * 30, 4 + r() * 12, r() * 3, 0, 6.3); g.fill(); }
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

const NPANEL = 6;
export class World {
  root = new THREE.Group();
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
  private car = new THREE.Group(); private carBody = new THREE.Group(); private hangers = new THREE.Group();
  private south: THREE.Mesh[] = []; private north: THREE.Mesh[] = [];
  private desk: THREE.Group; private ptable: THREE.Group; private frames: THREE.Group;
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
      m.position.set(Math.cos(a) * d, 130 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    // ---- ground: quays, river bed, water, mud bar ----
    const b = new Batch();
    const cob = lam("cobbleHD", () => ({ map: cobbleHD() })), side = lam("walkHD", () => ({ map: stoneHD("walkHD", ["#cfc6b8", "#c6bcad", "#d6cdc0", "#bfb5a6"], "#9f9586") }));
    for (const s of [1, -1]) {
      b.add(quadUp(-600, 600, s > 0 ? RIVER_Z : -RIVER_Z - 4.2, s > 0 ? RIVER_Z + 4.2 : -RIVER_Z, 300, 2.1, D0), side);
      b.add(quadUp(-600, 600, s > 0 ? RIVER_Z + 4.2 : -600, s > 0 ? 600 : -RIVER_Z - 4.2, 150, 150, D0), cob);
    }
    b.add(quadUp(-600, 600, -RIVER_Z, RIVER_Z, 60, 3, -1.6), lam("riverBed", () => ({ color: "#5a4a3a" })));
    b.build(R);
    this.frames = buildWuppertal(R, kit, sightLines());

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
    waterM.customProgramCacheKey = () => "wupper1";
    const wm = new THREE.Mesh(quadUp(-900, 900, -RIVER_Z, RIVER_Z, 1, 1, WATER_Y), waterM);
    wm.receiveShadow = true; R.add(wm);
    const mud = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), lam("mud", () => ({ map: mudTex() })));
    mud.position.set(MUD[0], -0.22, MUD[2] - 0.4); mud.scale.set(7.5, 0.38, 3.6); mud.receiveShadow = true; R.add(mud);

    // ---- the car: hangers up to the rail, body (walls as panels so one can burst), roof, interior ----
    const sideM = lam("carSide", () => ({ map: carSideTex(), alphaTest: 0.5, side: THREE.DoubleSide }));
    const endM = lam("carEnd", () => ({ map: carEndTex(), alphaTest: 0.5, side: THREE.DoubleSide }));
    const pw = CAR_L / NPANEL;
    for (const s of [1, -1]) for (let i = 0; i < NPANEL; i++) {
      const g = new THREE.PlaneGeometry(pw, CAR_H);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / NPANEL);
      const m = new THREE.Mesh(g, sideM);
      m.position.set(-CAR_L / 2 + pw * (i + 0.5), CAR_H / 2, s * CAR_W / 2);
      m.castShadow = true; m.receiveShadow = true;
      (s > 0 ? this.north : this.south).push(m); this.carBody.add(m);
    }
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(CAR_W, CAR_H), endM);
      m.rotation.y = Math.PI / 2; m.position.set(s * CAR_L / 2, CAR_H / 2, 0); m.castShadow = true; this.carBody.add(m);
    }
    const roofG = new THREE.CylinderGeometry(CAR_W / 2 + 0.06, CAR_W / 2 + 0.06, CAR_L + 0.2, 16, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2);
    roofG.scale(1, 0.35, 1);
    const roof = new THREE.Mesh(roofG, lam("carRoof", () => ({ color: "#8a8f96" }))); roof.position.y = CAR_H; roof.castShadow = true; this.carBody.add(roof);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(CAR_L, 0.16, CAR_W), lam("carFloor", () => ({ color: "#8a6a4a" }))); floor.position.y = -0.08; floor.receiveShadow = true; this.carBody.add(floor);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(CAR_L - 0.4, 0.25, CAR_W - 0.3), lam("carSkirt", () => ({ color: "#26303a" }))); skirt.position.y = -0.28; this.carBody.add(skirt);
    const seat = lam("carSeat", () => ({ color: "#8a5a3a" }));
    for (let x = -5; x <= 5; x += 2.2) {
      const bnch = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.45).translate(0, 0.22, 0), seat);
      bnch.position.set(x, 0, -CAR_W / 2 + 0.3); bnch.receiveShadow = true; this.carBody.add(bnch);
    }
    for (const x of [-4, 0, 4]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 6), new THREE.MeshBasicMaterial({ color: "#fff2c0" })); l.position.set(x, CAR_H - 0.1, 0); l.layers.set(NOINK); this.carBody.add(l); }
    const steel = lam("schwebeSteel", () => ({ color: "#55606c" }));
    for (const x of [-CAR_L / 2 + 1.6, CAR_L / 2 - 1.6]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.22, RAIL_Y - CAR_Y - CAR_H, 0.22).translate(0, (RAIL_Y - CAR_Y - CAR_H) / 2 + CAR_H, 0), steel);
      h.position.set(x, 0, 0); this.hangers.add(h);
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.6), steel); bogie.position.set(x, RAIL_Y - CAR_Y - 0.2, 0); this.hangers.add(bogie);
    }
    this.carBody.add(this.hangers);
    this.car.add(this.carBody);
    this.car.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    R.add(this.car);

    // ---- desk + table ----
    this.desk = makeTable(DESK[0], DESK[2], D0 + 0.95, 1.3, 0.8); R.add(this.desk);
    this.ptable = makeTable(PHOTO_T[0], PHOTO_T[2], D0 + 0.9, 1.6, 1.1); R.add(this.ptable);

    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
    void boxGeo;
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
    const t = f / FPS, s = SHOTS[id - 1], L = LIGHTS[s.light], tau = tauAt(id, t);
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
    const Wu = this.WU, wc = K.water;
    untone(wc.near, Wu.wNearC.value); untone(wc.mid, Wu.wMidC.value); untone(wc.far, Wu.wFarC.value);
    untone(wc.crest, Wu.wCrest.value); untone(wc.trough, Wu.wTrough.value); untone(wc.glint, Wu.wGlint.value);
    Wu.wShade.value.set(...wc.shade); Wu.wTime.value = t;
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    this.desk.visible = s.set === "tuffi" || s.set === "fined";
    this.ptable.visible = s.set === "montage";
    // ---- the car ----
    const dives = s.set === "dives";
    const cx = dives ? -40 + 7.5 * (t - SHOTS[id - 1].a / FPS) : carX(tau), roll = dives ? 0.02 * Math.sin(t * 2.6) : carRoll(tau);
    this.car.position.set(cx, RAIL_Y, 0); this.car.rotation.set(roll, 0, 0);
    this.carBody.position.set(0, CAR_Y - RAIL_Y, 0);
    const later = s.light === "golden";
    const hole = !later && holeAt(id, t);
    const lx = tuffiLocalX(TC), hi = Math.max(0, Math.min(NPANEL - 1, Math.floor((lx + CAR_L / 2) / (CAR_L / NPANEL))));
    this.south.forEach((m, i) => { m.visible = !(hole && i === hi); });
    const cut = s.set === "panic" || (s.set === "sway" && f >= WF(72) - 3);
    this.north.forEach((m) => { m.visible = !cut; });
    this.frames.visible = !cut;
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5 * sc2))) continue;
      const a = this.actor(ai++);
      const [w, h, kk] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, kk, p.draw);
      a.setGeo(p.geo ?? "body");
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
    void SID;
    return focus;
  }
}

/** per-set sun override (az from the lens axis, el) */
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  hook: { az: 140, el: 40 }, away: { az: 130, el: 36 }, est: { az: 120, el: 38 }, circus: { az: 130, el: 34 }, tuffi: { az: 130, el: 34 },
  board: { az: 140, el: 40 }, sway: { az: 130, el: 40 }, panic: { az: 150, el: 44 }, crash: { az: 140, el: 38 }, lucky: { az: 130, el: 34 },
  photog: { az: 150, el: 40 }, montage: { az: 140, el: 50 }, physics: { az: 130, el: 36 }, wade: { az: 130, el: 36 }, hurt: { az: 130, el: 34 },
  fined: { az: 130, el: 34 }, later: { az: 165, el: 22 }, milk: { az: 160, el: 20 }, dives: { az: 60, el: 12 },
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
  vec2 wp = vWP.xz + vec2(0.35 * wTime, 0.02 * wTime);
  vec4 mk = mix(texture2D(wNearTex, wp / 8.0), texture2D(wFarTex, wp / 40.0 + 0.37), smoothstep(25.0, 90.0, wd));
  wc = mix(wc, wTrough, mk.g * 0.6);
  wc = mix(wc, wCrest, mk.r * 0.7);
  wc = mix(wc, wGlint, mk.b * (0.3 + 0.5 * wf));
  diffuseColor.rgb = wc;`;
export { SID, twoTone };
