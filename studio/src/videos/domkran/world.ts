// Cologne around its unfinished cathedral as one three.js scene: sky, the Rhine, the Domplatz and the town, the
// cathedral in all its states (cathedral.ts) with the medieval crane on the south tower, plus two small interior sets
// (an attic in Darmstadt, a room in Paris). update(id, f, camera) poses everything for shot `id` at frame f (a pure
// function of id + f).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, Kit, Ray, kitClone, buildCologne, quad } from "./build";
import { ctex, cobbleHD, stoneHD, waterNear, waterFar, cloudHD, planksHD, beamHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { buildCathedral, DomParts, Crane, JIB_LEN, JIB_PITCH, JIB_PIVOT } from "./cathedral";
import {
  FPS, SHOTS, camAt, FOREGROUND, ShotDef, RIVER_X, WATER_Y, BENCH, ATTIC, PARIS, JIB_GROUND, SID, TOP, TW, ST,
  towerAt, craneYaw, hoistAt, wheelAt, jibLower, dismantleAt, smooth,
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

const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
/** striped wallpaper for the Paris room, plain limewash for the attic gable */
const paperTex = () => ctex("parisPaper", 512, 512, (g) => {
  g.fillStyle = "#4f6f9a"; g.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 64) { g.fillStyle = "#5d7fab"; g.fillRect(x, 0, 26, 512); g.fillStyle = "#e9d9a8"; g.fillRect(x + 30, 0, 4, 512); }
  for (let y = 32; y < 512; y += 96) for (let x = 47; x < 512; x += 64) { g.fillStyle = "#e9d9a8"; g.beginPath(); g.arc(x, y, 6, 0, 6.3); g.fill(); }
});
const windowTex = (night: boolean) => ctex("roomWin" + night, 256, 384, (g) => {
  g.fillStyle = "#5a3b2a"; g.fillRect(0, 0, 256, 384);
  g.fillStyle = night ? "#cfe2f4" : "#bcd8f0"; g.fillRect(20, 20, 216, 344);
  g.fillStyle = "#e7f1fa"; g.beginPath(); g.ellipse(170, 110, 60, 26, 0, 0, 6.3); g.fill();
  g.fillStyle = "#9aa6b8"; for (let i = 0; i < 6; i++) g.fillRect(20 + i * 38, 250 - (i % 3) * 30, 34, 120 + (i % 3) * 30); // roofs outside
  g.fillStyle = "#5a3b2a"; g.fillRect(122, 20, 12, 344); g.fillRect(20, 180, 216, 12);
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
  private dom: DomParts;
  private crane: Crane;
  private ropes: THREE.Mesh[] = [];
  private groundJib: THREE.Object3D;
  private attic = new THREE.Group(); private paris = new THREE.Group(); private bench = new THREE.Group();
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
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunDisc.renderOrder = -0.5; this.sunDisc.frustumCulled = false; this.sunDisc.layers.set(NOINK); R.add(this.sunDisc);
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    R.add(this.hemi, this.sun, this.sun.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.3, d = 900 + (i % 3) * 80;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 200 + (i % 4) * 50;
      m.position.set(Math.cos(a) * d, 240 + (i % 4) * 60, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    // ---- ground: cobbled square + streets, quay, river ----
    const b = new Batch();
    const cob = lam("cobbleHD", () => ({ map: cobbleHD() })), yard = lam("yardHD", () => ({ map: cobbleHD(), color: "#d8ccb6" }));
    const wall = lam("quayWall", () => ({ map: stoneHD("wharfHD", ["#a99d8e", "#9f9384", "#b1a596", "#968a7c"], "#7a6f63") }));
    b.add(quadUp(-700, RIVER_X, -700, 700, 350, 350), cob);
    b.add(quadUp(-96, 0, -66, 66, 24, 33, 0.02), yard); // the square, a lighter paving
    b.add(quadUp(470, 1400, -900, 900, 230, 450, 0), lam("deutzGround", () => ({ color: "#a9a77e" })));
    for (const [x, nx] of [[RIVER_X, 1], [470, -1]] as const) {
      const g = new THREE.BufferGeometry(), y0 = WATER_Y - 1, y1 = 0;
      g.setAttribute("position", new THREE.Float32BufferAttribute(nx > 0
        ? [x, y0, -900, x, y0, 900, x, y1, 900, x, y0, -900, x, y1, 900, x, y1, -900]
        : [x, y0, 900, x, y0, -900, x, y1, -900, x, y0, 900, x, y1, -900, x, y1, 900], 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(Array(6).fill([nx, 0, 0]).flat(), 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 450, 0, 450, 1, 0, 0, 450, 1, 0, 1], 2));
      b.add(g, wall);
    }
    b.build(R);
    buildCologne(R, kit, sightLines());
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
    waterM.customProgramCacheKey = () => "rhine1";
    const wm = new THREE.Mesh(quadUp(RIVER_X, 470, -1400, 1400, 1, 1, WATER_Y), waterM);
    wm.receiveShadow = true; R.add(wm);

    // ---- the cathedral and its crane ----
    this.dom = buildCathedral(R);
    this.crane = new Crane(R);
    const ropeM = lam("ropeHemp", () => ({ color: "#6a5440" }));
    this.groundJib = this.crane.jib.clone(); this.groundJib.remove(this.groundJib.children[1]);
    this.groundJib.position.set(JIB_GROUND[0] + JIB_LEN / 2, 0.35, JIB_GROUND[2]); this.groundJib.rotation.set(0, Math.PI, 0); R.add(this.groundJib);
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 5).translate(0, 0.5, 0), ropeM); m.visible = false; this.ropes.push(m); R.add(m); }

    // ---- the reader's bench in the square ----
    const wood = lam("benchWood", () => ({ map: beamHD(), color: "#c49a6a" })), iron = lam("benchIron", () => ({ color: "#3d3a40" }));
    this.bench.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.5).translate(0, 0.48, 0), wood));
    this.bench.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.45, 0.06).translate(0, 0.78, -0.24), wood));
    for (const x of [-0.85, 0.85]) this.bench.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.45).translate(x, 0.24, 0), iron));
    this.bench.position.set(BENCH[0], 0, BENCH[2] - 0.2); this.bench.rotation.y = 0.35;
    this.bench.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); R.add(this.bench);

    // ---- interiors: an attic (Darmstadt) and a room with striped paper (Paris) ----
    this.buildAttic(); this.buildParis();
    R.add(this.attic, this.paris);
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private buildAttic() {
    const [x, , z] = ATTIC, g = this.attic, beams = lam("atticBeam", () => ({ map: beamHD(), color: "#9c7650" }));
    const floor = lam("atticFloor", () => ({ map: planksHD(), color: "#c9a678" })), lime = lam("atticWall", () => ({ color: "#e6d8bd" }));
    const roofIn = lam("atticRoof", () => ({ map: planksHD(), color: "#9a7a58", side: THREE.DoubleSide }));
    g.add(new THREE.Mesh(quadUp(x - 4, x + 4, z - 2, z + 6, 2, 2, 0.04), floor));
    // gable wall with a small window, and the two roof slopes
    const gw = new THREE.Shape([new THREE.Vector2(-4, 0), new THREE.Vector2(4, 0), new THREE.Vector2(4, 0.9), new THREE.Vector2(0, 4.2), new THREE.Vector2(-4, 0.9)]);
    const gm = new THREE.Mesh(new THREE.ShapeGeometry(gw), lime); gm.position.set(x, 0, z - 1.9); g.add(gm);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.1), lam("atticWin", () => ({ map: windowTex(false) }))); win.position.set(x + 1.2, 2.0, z - 1.88); g.add(win);
    for (const s of [-1, 1]) {
      g.add(new THREE.Mesh(quad(V(x + s * 4, 0.9, z - 2), V(x + s * 4, 0.9, z + 6), V(x, 4.2, z + 6), V(x, 4.2, z - 2), 2, 1.3), roofIn));
      for (let k = 0; k < 4; k++) g.add(beamMesh(V(x + s * 4, 0.9, z - 1.8 + k * 2.4), V(x, 4.2, z - 1.8 + k * 2.4), 0.18, beams));
    }
    g.add(beamMesh(V(x - 4, 0.9, z - 1.8), V(x - 4, 0.9, z + 6), 0.2, beams), beamMesh(V(x + 4, 0.9, z - 1.8), V(x + 4, 0.9, z + 6), 0.2, beams));
    g.add(beamMesh(V(x, 4.2, z - 1.8), V(x, 4.2, z + 6), 0.22, beams));
    // crates and an old trunk
    const crate = lam("crate", () => ({ map: beamHD(), color: "#b08458" }));
    for (const [cx, cz, s] of [[-2.4, -0.8, 0.8], [-2.9, 0.4, 0.6], [2.6, -0.6, 0.7], [-2.2, -0.8 + 0.8, 0.5]] as const)
      g.add(new THREE.Mesh(new THREE.BoxGeometry(s, s, s).translate(x + cx, s / 2 + (cz > 0 && s < 0.6 ? 0 : 0), z + cz), crate));
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  }
  private buildParis() {
    const [x, , z] = PARIS, g = this.paris;
    const floor = lam("parisFloor", () => ({ map: planksHD(), color: "#b97f52" })), paper = lam("parisPaper", () => ({ map: paperTex() }));
    const trim = lam("parisTrim", () => ({ color: "#efe6d2" }));
    g.add(new THREE.Mesh(quadUp(x - 4, x + 4, z - 2, z + 6, 2, 2, 0.04), floor));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.4), paper); back.position.set(x, 2.2, z - 1.9); g.add(back);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.4), paper); w.position.set(x + s * 4, 2.2, z + 2); w.rotation.y = -s * Math.PI / 2; g.add(w); }
    g.add(new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 0.08).translate(x, 0.15, z - 1.86), trim));
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.1), lam("parisWin", () => ({ map: windowTex(true) }))); win.position.set(x - 1.6, 2.1, z - 1.87); g.add(win);
    // a writing desk
    const desk = lam("parisDesk", () => ({ color: "#6a3f28" }));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.8).translate(x + 1.7, 0.85, z - 0.9), desk));
    for (const [dx, dz] of [[-0.7, -0.3], [0.7, -0.3], [-0.7, 0.3], [0.7, 0.3]] as const) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.85, 0.07).translate(x + 1.7 + dx, 0.425, z - 0.9 + dz), desk));
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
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
    cam.fov = c.fov; cam.near = 0.2; cam.far = 3000; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    // ---- light rig ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 170);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 400); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 900; sc.updateProjectionMatrix();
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
    if (this.sunDisc.visible) { this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 1300); this.sunDisc.scale.setScalar(2 * 1300 * Math.tan(THREE.MathUtils.degToRad(1.7))); }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i]; m.lookAt(cam.position.x, m.position.y, cam.position.z);
      (m.material as THREE.MeshBasicMaterial).map = this.cloudMaps[s.light][i % 4];
    }
    const W = this.WU, wc = K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t;
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // ---- the cathedral state ----
    const B = s.build, D = this.dom, th = towerAt(id, t);
    D.choir.visible = B.choir >= 1; D.footings.visible = B.choir < 1;
    D.naveLow.visible = B.nave === "low"; D.naveFull.visible = B.nave === "full"; D.facadeLow.visible = !B.spires && B.nave !== "none";
    D.south.visible = th > 0.5; D.south.scale.set(1, Math.min(th, TOP) / TOP, 1);
    D.southTop.visible = th > 0.5 && !B.spires; D.southTop.position.y = Math.min(th, TOP);
    D.north.visible = B.north > 0 && B.nave !== "none"; D.north.scale.set(1, Math.max(0.1, Math.min(B.north, 10) / 10), 1);
    D.spires.visible = B.spires; D.scaffold.visible = B.scaffold;
    this.attic.visible = s.set === "attic"; this.paris.visible = s.set === "paris";
    this.bench.visible = s.set === "bookmark" || s.set === "end";
    // ---- the crane ----
    this.poseCrane(id, t, th);
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right }, this.crane);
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

  private poseCrane(id: number, t: number, th: number) {
    const s = SHOTS[id - 1], C = this.crane, mode = s.crane;
    this.groundJib.visible = mode === "down";
    C.root.visible = mode !== "none" && mode !== "gone";
    for (const r of this.ropes) r.visible = false;
    if (!C.root.visible) return;
    C.root.position.set(ST[0], Math.min(th, TOP), ST[2]);
    C.slew.rotation.y = craneYaw(id, t);
    C.jibWood(mode === "rotten" ? "rot" : mode === "new" || mode === "dismantle" ? "new" : "old");
    C.wheelAxle.rotation.x = wheelAt(id, t);
    // jib: in place, lowered down to the square (1816), lying in the square, or replaced
    C.jib.visible = mode !== "down";
    if (C.jib.parent !== C.slew) C.slew.add(C.jib);
    C.jib.position.copy(JIB_PIVOT); C.jib.rotation.set(0, 0, JIB_PITCH); C.jib.scale.set(1, 1, 1);
    const lw = jibLower(id, t);
    if (mode === "lower" && lw > 0) {
      // from its place on the crane to lying in the square: an arc out and down, levelling out as it lands
      C.root.updateMatrixWorld(true);
      const p0 = V(...JIB_PIVOT.toArray()).applyMatrix4(C.slew.matrixWorld), q0 = new THREE.Quaternion();
      C.jib.getWorldQuaternion(q0);
      const p1 = V(JIB_GROUND[0] + JIB_LEN / 2, 0.35, JIB_GROUND[2]), q1 = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI);
      const u = lw, pos = p0.clone().lerp(p1, u); pos.y += Math.sin(Math.PI * u) * 4 - 0;
      const q = q0.clone().slerp(q1, smooth(u * 1.2));
      this.root.add(C.jib); C.jib.position.copy(pos); C.jib.quaternion.copy(q);
      // two ropes from the crane housing to the falling jib
      const top = V(ST[0], TOP + 8, ST[2]);
      [0, 1].forEach((i) => {
        const end = V(i ? JIB_LEN * 0.8 : JIB_LEN * 0.15, 0, 0).applyQuaternion(q).add(pos);
        this.rope(this.ropes[i], top, end);
      });
    }
    // rope + hook: hangs from the jib head
    const showHook = C.jib.parent === C.slew && C.jib.visible && mode !== "dismantle";
    C.rope.visible = C.hook.visible = showHook;
    if (showHook) {
      C.root.updateMatrixWorld(true);
      const tip = C.tip(), local = C.root.worldToLocal(tip.clone());
      const k = hoistAt(id, t), groundY = -Math.min(th, TOP) + 1.0, low = mode === "work" ? groundY : -4.5;
      const yEnd = mode === "work" ? low + (local.y - 3 - low) * k : -4.5;
      C.rope.position.copy(local); C.rope.scale.set(1, Math.max(0.5, local.y - yEnd), 1);
      C.hook.position.set(local.x, yEnd, local.z);
      C.stone.visible = mode === "work";
    }
    // dismantling (1868): the jib goes first, then the roof, the wheel, the housing, the frame
    const d = dismantleAt(id, t);
    const step = (thr: number, o: THREE.Object3D) => {
      const k = smooth((thr - d) / 0.12); // 0 standing .. 1 gone (lowered out of sight)
      o.visible = k < 1; o.position.y = (o === C.jib ? JIB_PIVOT.y : 0) - 14 * k * k;
    };
    if (mode === "dismantle") { step(0.85, C.jib); step(0.65, C.roof); step(0.5, C.wheel); step(0.32, C.housing); step(0.14, C.base); }
    else for (const o of [C.roof, C.housing, C.base]) { o.visible = true; o.position.y = 0; }
    if (mode !== "dismantle") { C.wheel.visible = true; C.wheel.position.y = 3.2 + 2.5 + 0.3; }
    else if (C.wheel.visible) C.wheel.position.y += 3.2 + 2.5 + 0.3;
    C.root.updateMatrixWorld(true);
  }
  private rope(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
    m.visible = true; m.position.copy(a);
    m.scale.set(1, a.distanceTo(b), 1);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  }
  /** the crane rig, for cast.ts (treadwheel walker, hoist) */
  get rig() { return this.crane; }
}

/** per-set sun override (az from the lens axis, el) */
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  hook: { az: 40, el: 9 }, found: { az: 130, el: 40 }, climb: { az: 125, el: 38 }, stop: { az: 120, el: 14 }, stuck: { az: 125, el: 40 },
  years1: { az: 125, el: 40 }, years2: { az: 115, el: 10 }, inspect: { az: 130, el: 36 }, jibdown: { az: 125, el: 40 }, lucky: { az: 130, el: 36 },
  furious: { az: 130, el: 34 }, newjib: { az: 125, el: 40 }, bookmark: { az: 150, el: 14 }, attic: { az: 165, el: 30 }, paris: { az: 165, el: 30 },
  restart: { az: 125, el: 40 }, dismantle: { az: 130, el: 38 }, souvenir: { az: 135, el: 34 }, done: { az: 60, el: 10 }, tallest: { az: 70, el: 12 },
  four: { az: 70, el: 12 }, end: { az: 140, el: 14 },
};
const beamMesh = (a: THREE.Vector3, b: THREE.Vector3, th: number, m: THREE.Material) => {
  const g = new THREE.BoxGeometry(th, a.distanceTo(b), th);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(a.clone().add(b).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
};
void boxGeo; void quad; void TW; void SID;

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
