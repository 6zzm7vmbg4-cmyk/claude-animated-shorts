// NAS Lakehurst, 6 May 1937, as one three.js scene: sky, the sand-and-grass landing field, Hangar No. 1, the mooring
// mast, the crowd's fence, the pines, and LZ 129 Hindenburg: a lathe hull whose doped-cotton skin burns away from the
// tail forward (shader: discard behind burnU, a glowing ragged edge), the duralumin frame of rings and girders inside
// it, fins, control car and engine cars. A modern helium blimp for the last shot. update(id, f, camera) poses
// everything for shot `id` at frame f (a pure function of id + f).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, V, lam, Kit, Ray, kitClone, buildLakehurst } from "./build";
import { ctex, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHOTS, camAt, V3, FOREGROUND, ShotDef, SID, SHIP_L, hullR, shipAt, hullPoint, sAt, smooth, BLIMP, ROOM, W,
} from "./story";

// ---------------- assets ----------------
const KENNEY = ["plant_bushDetailed", "plant_bush", "tree_cone", "lantern"];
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
/** the hull skin, laid out (around x along): canvas x = angle around the hull (0 = +z side, quarter = bottom, three
 *  quarters = top), canvas y = along the hull with the nose at the top. Silver-grey doped cotton with faint girder
 *  lines, ring frames, the passenger windows low on both sides and the name near the bow. */
const SKW = 2048, SKH = 4096;
const skinTex = () => ctex("hullSkin", SKW, SKH, (g, r) => {
  g.fillStyle = "#c9ccd1"; g.fillRect(0, 0, SKW, SKH);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "70,72,84"},${0.025 + r() * 0.03})`; g.fillRect(Math.floor(r() * 36) * SKW / 36, r() * SKH, SKW / 36, 200 + r() * 900); }
  g.fillStyle = "rgba(60,62,76,0.22)"; for (let i = 0; i < 36; i++) g.fillRect(i * SKW / 36 - 2, 0, 4, SKH);
  g.fillStyle = "rgba(60,62,76,0.18)"; for (let u = 0; u < 1; u += 15 / SHIP_L) g.fillRect(0, (1 - u) * SKH - 3, SKW, 6);
  // passenger promenade windows: low on both sides, u 0.58-0.68
  for (const ac of [0.155, 0.345]) for (let u = 0.585; u < 0.675; u += 0.0075) {
    const x = ac * SKW, y = (1 - u) * SKH;
    g.fillStyle = "#2b3550"; g.fillRect(x - 34, y - 12, 68, 24);
    g.fillStyle = "rgba(255,214,140,0.85)"; g.fillRect(x - 28, y - 8, 56, 16);
  }
  // control car windows strip footprint is a separate mesh; the name: red letters along the hull near the bow, both sides
  const name = (ac: number, flip: boolean) => {
    g.save(); g.translate(ac * SKW, (1 - 0.835) * SKH); g.rotate(flip ? Math.PI / 2 : -Math.PI / 2);
    g.font = "bold 150px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 14; g.strokeStyle = "#f4f1ea"; g.strokeText("HINDENBURG", 0, 0);
    g.fillStyle = "#b8262c"; g.fillText("HINDENBURG", 0, 0);
    g.restore();
  };
  name(0.06, false); name(0.44, true);
  // registration letters aft, both sides
  const reg = (ac: number, flip: boolean) => {
    g.save(); g.translate(ac * SKW, (1 - 0.3) * SKH); g.rotate(flip ? Math.PI / 2 : -Math.PI / 2);
    g.font = "bold 190px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#2a2c36"; g.fillText("D-LZ 129", 0, 0); g.restore();
  };
  reg(0.47, true);
});
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const blimpTex = () => ctex("blimpSkin", 1024, 512, (g) => {
  g.fillStyle = "#f2f2ee"; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = "#2f6fb5"; g.fillRect(0, 300, 1024, 70);
  g.fillStyle = "#f2b33a"; g.fillRect(0, 370, 1024, 18);
});

/** every lens position of the film looking at its subject (buildings that block one are left out) */
const sightLines = (): Ray[] => {
  const out: Ray[] = [];
  for (const s of SHOTS) for (let f = s.a - 8; f < s.b + 8; f += 3) {
    const c = camAt(s.id, Math.max(0, f)), o = V(...c.pos), look = V(...c.look);
    const fw = look.clone().sub(o), len = Math.min(fw.length(), 220);
    fw.normalize();
    const rt = fw.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fw);
    const ty = Math.tan((c.fov * Math.PI) / 360), tx = ty * (9 / 16);
    for (const [sx, sy] of [[0, 0], [-0.6, 0], [0.6, 0], [0, 0.6], [0, -0.4]])
      out.push({ o, d: fw.clone().addScaledVector(rt, sx * tx).addScaledVector(up, sy * ty), len, core: sx === 0 && sy === 0 });
  }
  return out;
};

const BURN_DECL_V = "#include <common>\nvarying vec3 vLP;";
const BURN_DECL_F = `#include <common>
varying vec3 vLP;
uniform float uBurn, uTime, uLen;`;
/** skin: gone behind the burn front, charred and glowing along a ragged edge */
const BURN_MAP = `#include <map_fragment>
  float bu = (vLP.x + uLen) / uLen;
  float ang = atan(vLP.z, vLP.y);
  float edge = uBurn + 0.018 * sin(ang * 5.0 + bu * 60.0 + uTime * 3.0) + 0.012 * sin(ang * 13.0 - uTime * 5.0);
  if (uBurn > 0.0 && bu < edge) discard;
  float band = uBurn > 0.0 ? 1.0 - smoothstep(0.0, 0.045, bu - edge) : 0.0;
  diffuseColor.rgb *= mix(1.0, 0.28, band);`;
const BURN_EMIT = `#include <emissivemap_fragment>
  totalEmissiveRadiance += band * band * vec3(5.0, 2.0, 0.35) * (0.8 + 0.2 * sin(uTime * 23.0 + ang * 9.0));`;

const beamMesh = (m: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); b.castShadow = false; return b; };
const setBeam = (b: THREE.Mesh, a: THREE.Vector3, c: THREE.Vector3, th: number) => {
  b.position.copy(a).add(c).multiplyScalar(0.5);
  b.quaternion.setFromUnitVectors(V(0, 1, 0), c.clone().sub(a).normalize());
  b.scale.set(th, Math.max(0.01, a.distanceTo(c)), th);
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
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private room = new THREE.Group();
  private ship = new THREE.Group(); private shipIn = new THREE.Group();
  private skinU = { uBurn: { value: 0 }, uTime: { value: 0 }, uLen: { value: SHIP_L } };
  private frameMat: THREE.MeshLambertMaterial;
  private fins = new THREE.Group(); private car: THREE.Group = new THREE.Group(); private engines: { o: THREE.Object3D; u: number }[] = [];
  private ropes: THREE.Mesh[] = [];
  private blimp = new THREE.Group();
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
      const a = (i / 11) * Math.PI * 2 + 0.3, d = 820 + (i % 3) * 80;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 200 + (i % 4) * 50;
      m.position.set(Math.cos(a) * d, 150 + (i % 4) * 50, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    // ---- the station ----
    buildLakehurst(R, this.room, kit, sightLines());
    R.add(this.room);

    // ---- the ship ----
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 120; i++) { const u = i / 120; prof.push(new THREE.Vector2(Math.max(0.001, hullR(u)), u * SHIP_L)); }
    const hull = new THREE.LatheGeometry(prof, 96);
    hull.rotateZ(-Math.PI / 2); hull.translate(-SHIP_L, 0, 0); // lathe axis y -> +x, nose tip at the origin
    // after the rotation the lathe angle 0 sits on +z, a quarter turn on -y (bottom): skinTex is laid out to match
    const skinM = twoTone(new THREE.MeshLambertMaterial({ map: skinTex(), side: THREE.DoubleSide }));
    { const t = skinM.map!; t.anisotropy = 16; }
    const prevC = skinM.onBeforeCompile;
    skinM.onBeforeCompile = (sh, rr) => {
      prevC.call(skinM, sh, rr);
      Object.assign(sh.uniforms, this.skinU);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", BURN_DECL_V).replace("#include <begin_vertex>", "#include <begin_vertex>\nvLP = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", BURN_DECL_F).replace("#include <map_fragment>", BURN_MAP).replace("#include <emissivemap_fragment>", BURN_EMIT);
    };
    skinM.customProgramCacheKey = () => "hullBurn1";
    const skin = new THREE.Mesh(hull, skinM); skin.castShadow = true; skin.receiveShadow = true;
    this.shipIn.add(skin);
    // the frame: main rings every 15 m and 18 longitudinal girders, just inside the skin
    this.frameMat = twoTone(new THREE.MeshLambertMaterial({ color: "#4a4448", emissive: "#000000" }));
    const fb = new Batch();
    for (let x = 7.5; x < SHIP_L - 3; x += 15) {
      const u = x / SHIP_L, rr = hullR(u) * 0.985;
      fb.add(new THREE.TorusGeometry(rr, 0.32, 6, 64).rotateY(Math.PI / 2).translate(-SHIP_L + x, 0, 0), this.frameMat);
    }
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2, pts: THREE.Vector3[] = [];
      for (let i = 1; i < 60; i++) { const u = i / 60, rr = hullR(u) * 0.985; pts.push(V(-SHIP_L + u * SHIP_L, -Math.sin(a) * rr, Math.cos(a) * rr)); }
      fb.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.22, 4, false), this.frameMat);
    }
    fb.build(this.shipIn, true);
    // fins: four at the tail, flat slabs
    const finM = twoTone(new THREE.MeshLambertMaterial({ color: "#c2c5cb", side: THREE.DoubleSide }));
    const finShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(34, 0), new THREE.Vector2(26, 15), new THREE.Vector2(4, 15)]);
    const finG = new THREE.ExtrudeGeometry(finShape, { depth: 0.6, bevelEnabled: false }).translate(0, 0, -0.3);
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(finG, finM), a = (k * Math.PI) / 2;
      const g = new THREE.Group(); g.add(m); m.position.set(-SHIP_L + 4, hullR(0.12) * 0.55, 0);
      g.rotation.x = a; m.castShadow = true; this.fins.add(g);
    }
    this.shipIn.add(this.fins);
    // control car under the bow
    const carM = twoTone(new THREE.MeshLambertMaterial({ color: "#b9bcc2" })), winM = new THREE.MeshBasicMaterial({ color: "#3a4560" });
    const car = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 9, 4, 12).rotateZ(Math.PI / 2), carM);
    const cu = 0.82; car.position.set(-SHIP_L * (1 - cu), -hullR(cu) - 0.9, 0); car.castShadow = true;
    const win = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.9, 3.3), winM); win.position.set(-SHIP_L * (1 - cu) + 1.5, -hullR(cu) - 0.4, 0);
    this.car.add(car, win); this.shipIn.add(this.car);
    // four engine cars on struts
    for (const [u, side] of [[0.34, 1], [0.34, -1], [0.47, 1], [0.47, -1]] as const) {
      const g = new THREE.Group(), x = -SHIP_L * (1 - u), rr = hullR(u);
      const pod = new THREE.Mesh(new THREE.CapsuleGeometry(1.3, 5, 4, 10).rotateZ(Math.PI / 2), carM); pod.position.set(x, -rr * 0.55, side * (rr * 0.85 + 4)); pod.castShadow = true;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 5), carM); strut.position.set(x, -rr * 0.5, side * (rr * 0.85 + 1.5));
      g.add(pod, strut); this.shipIn.add(g); this.engines.push({ o: g, u });
    }
    this.ship.add(this.shipIn); this.ship.rotation.order = "YZX";
    R.add(this.ship);
    // landing ropes
    const ropeM = lam("rope", () => ({ color: "#d9c49a" }));
    for (let i = 0; i < 2; i++) { const b = beamMesh(ropeM); this.ropes.push(b); R.add(b); }

    // ---- today: a helium blimp ----
    const bm = twoTone(new THREE.MeshLambertMaterial({ map: blimpTex() }));
    const env = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24).rotateZ(Math.PI / 2), bm); env.scale.set(30, 7.5, 7.5); env.castShadow = true;
    const gon = new THREE.Mesh(new THREE.CapsuleGeometry(1.0, 4, 4, 10).rotateZ(Math.PI / 2), lam("blimpGon", () => ({ color: "#3a3d48" }))); gon.position.set(4, -7.8, 0);
    this.blimp.add(env, gon);
    for (let k = 0; k < 4; k++) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 0.3), finM); m.position.set(-25, 5, 0); g.add(m); g.rotation.x = (k * Math.PI) / 2 + Math.PI / 4; this.blimp.add(g); }
    this.blimp.position.set(...BLIMP); this.blimp.rotation.y = 0.25; R.add(this.blimp);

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
    const t = f / FPS, s = SHOTS[id - 1], L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = s.set === "smoke" || s.set === "balloon" || s.set === "depot" ? 0.1 : 0.5; cam.far = 3000; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    // ---- light rig ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    // shadow box: around the focus, big enough for the ship when it is in view
    const P = shipAt(id, t);
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 260);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    if (s.set === "smoke") Rr = 8;
    this.sun.position.copy(focus).addScaledVector(sunDir, 700); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 1500; sc.updateProjectionMatrix();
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
    this.sunDisc.visible = s.light === "golden" && s.set !== "memorial";
    if (this.sunDisc.visible) { this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 1200); this.sunDisc.scale.setScalar(2 * 1200 * Math.tan(THREE.MathUtils.degToRad(1.7))); }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i]; m.lookAt(cam.position.x, m.position.y, cam.position.z);
      (m.material as THREE.MeshBasicMaterial).map = this.cloudMaps[s.light][i % 4];
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    this.room.visible = s.set === "smoke";
    // ---- the ship ----
    this.ship.visible = P.visible;
    if (P.visible) {
      this.ship.position.set(...P.nose); this.ship.rotation.set(0, P.yaw, P.pitch);
      this.shipIn.scale.set(1, 1 - P.sag, 1);
      this.skinU.uBurn.value = P.burn; this.skinU.uTime.value = t; this.skinU.uLen.value = SHIP_L;
      this.fins.visible = P.burn < 0.13;
      this.shipIn.traverse((o) => { o.castShadow = s.light === "day"; });
      this.car.visible = P.burn < 0.8;
      for (const en of this.engines) en.o.visible = P.burn < en.u;
      // the frame glows where the fire is passing
      const hot = s.ship === "fire" && P.burn > 0 ? 1 : 0;
      this.frameMat.emissive.setRGB(0.55 * hot, 0.16 * hot, 0.03 * hot);
    }
    // ---- landing ropes (dropped on "ropes"), slack until the fire ----
    const sB = sAt(id, t), ropeOn = s.set === "ropes" || s.set === "flame" || (s.ship === "fire" && sB < 3 && s.set !== "hook");
    const drop = s.set === "ropes" ? smooth((t - W(112) + 0.1) / 0.9) : 1;
    this.ropes.forEach((rp, i) => {
      rp.visible = ropeOn && P.visible && drop > 0.01;
      if (!rp.visible) return;
      const a = V(...hullPoint(P, 0.985, -Math.PI / 2, 0.6));
      const end = V(-34 + i * 4, 0.9, i ? 22 : -10);
      const tip = a.clone().lerp(end, drop);
      setBeam(rp, a, tip, 0.18);
    });
    this.blimp.visible = s.set === "today";
    if (this.blimp.visible) this.blimp.position.set(BLIMP[0] + 1.5 * (t - SHOTS[id - 1].a / FPS), BLIMP[1], BLIMP[2]);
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
      fx.glow(p.glow ?? 1);
      fx.mesh.visible = true;
      fx.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) fx.mesh.rotation.set(-Math.PI / 2 + (p.tiltX ?? 0), 0, p.rot ?? 0);
      else { fx.mesh.quaternion.copy(cam.quaternion); fx.mesh.rotateZ(p.rot ?? 0); }
      fx.mesh.scale.set(p.w, p.h, 1);
      fx.mesh.renderOrder = p.order ?? 0;
      fused.push(fx);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const fx of fused) fx.bind();
    void ROOM;
    return focus;
  }
}

/** per-set sun override (az from the lens axis, el) */
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  hook: { az: 30, el: 8 }, hook2: { az: 150, el: 12 }, est: { az: 120, el: 30 }, balloon: { az: 140, el: 34 }, helium: { az: 150, el: 30 },
  depot: { az: 135, el: 32 }, hydrogen: { az: 160, el: 32 }, smoke: { az: 150, el: 70 }, ropes: { az: 140, el: 12 }, flame: { az: 120, el: 12 },
  fire: { az: 40, el: 16 }, escape: { az: 130, el: 14 }, memorial: { az: 20, el: 4 }, newsreel: { az: 40, el: 16 }, today: { az: 140, el: 40 },
};
export { SID };
