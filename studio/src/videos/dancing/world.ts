// Strasbourg 1518 as one three.js scene: sky, the horse market square with its timber-framed houses, the town hall,
// the pink sandstone cathedral, the lane where it began, the wooden stage, and out west the road, the rye field and
// the chapel of St Vitus in the hills. update(id, f, camera) poses everything for shot `id` at frame f (a pure
// function of id + f).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, Kit, Ray, kitClone, buildStrasbourg } from "./build";
import { rep, ctex, cobbleHD, stoneHD, beam, cloudHD, grassHD, planksHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { Pen, fxVitus } from "./toon";
import { FPS, SHOTS, camAt, V3, FOREGROUND, ShotDef, SID, STAGE, STAGE_Y, ROAD_Z, RYE, cartX } from "./story";

// ---------------- assets ----------------
const KENNEY = ["plant_bushDetailed", "plant_bush", "lantern", "cart", "stall-red", "stall-green", "stall-bench",
  "tree_oak", "tree_default", "tree_detailed", "tree_fat", "tree-high-round"];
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
/** rye: rows of golden stalks with ears, seen from above as a field texture */
const ryeTex = () => ctex("ryeField", 512, 512, (g, r) => {
  g.fillStyle = "#cfa64e"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { const x = r() * 512, y = r() * 512; g.strokeStyle = r() > 0.5 ? "rgba(255,230,150,.6)" : "rgba(140,100,40,.45)"; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y - 10 - r() * 10); g.stroke(); }
});
const dirtTex = () => ctex("dirtRoad", 512, 512, (g, r) => {
  g.fillStyle = "#c9a77c"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) { g.fillStyle = r() > 0.5 ? "rgba(255,240,210,.18)" : "rgba(110,80,50,.16)"; g.beginPath(); g.ellipse(r() * 512, r() * 512, 6 + r() * 22, 3 + r() * 9, 0, 0, 7); g.fill(); }
  g.fillStyle = "rgba(110,80,50,.22)"; g.fillRect(0, 150, 512, 26); g.fillRect(0, 340, 512, 26); // wheel ruts
});
/** the council's decree nailed to a post: a parchment with a crossed-out drum and pipe (no words) */
const decreeTex = () => ctex("decree", 384, 512, (g) => {
  g.fillStyle = "#f1e2b8"; g.strokeStyle = "#5a3b2a"; g.lineWidth = 10; g.fillRect(10, 10, 364, 492); g.strokeRect(10, 10, 364, 492);
  g.fillStyle = "#b5653f"; g.strokeStyle = "#241726"; g.lineWidth = 8;
  g.beginPath(); g.ellipse(150, 260, 80, 30, 0, 0, 7); g.fill(); g.stroke(); g.fillRect(70, 260, 160, 90); g.strokeRect(70, 260, 160, 90);
  g.beginPath(); g.ellipse(150, 350, 80, 30, 0, 0, Math.PI); g.stroke();
  g.lineWidth = 14; g.beginPath(); g.moveTo(250, 170); g.lineTo(320, 410); g.stroke();
  g.strokeStyle = "#c0392b"; g.lineWidth = 22; g.beginPath(); g.arc(192, 290, 150, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(86, 184); g.lineTo(298, 396); g.stroke();
  g.fillStyle = "#c0392b"; g.beginPath(); g.arc(192, 470, 22, 0, 7); g.fill(); // wax seal
  for (let i = 0; i < 4; i++) { g.fillStyle = "rgba(60,40,30,.5)"; g.fillRect(50, 50 + i * 26, 280 - (i % 2) * 60, 8); }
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
  private sunDisc: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private stageG = new THREE.Group(); private decree = new THREE.Group();
  private cart: THREE.Object3D | null = null;
  private icon = new THREE.Group();
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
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
    // ---- ground: cobbled town, meadows to the west with the road and the rye field ----
    const b = new Batch();
    const cob = lam("cobbleHD", () => ({ map: cobbleHD() }));
    const grs = lam("grassHD", () => ({ map: grassHD() }));
    b.add(quadUp(-400, 300, -400, 400, 175, 200), cob);
    b.add(quadUp(300, 1000, -600, 600, 120, 200), grs);
    b.add(quadUp(300, 1000, ROAD_Z - 2.2, ROAD_Z + 2.2, 120, 1, 0.02), lam("dirtRoad", () => ({ map: dirtTex() })));
    b.add(quadUp(RYE[0] - 16, RYE[0] + 0.5, RYE[2] - 6, RYE[2] + 0.6, 6, 3, 0.02), lam("ryeField", () => ({ map: ryeTex() })));
    // the rye itself: a low hedge-like block of stalks at the field edge
    b.add(boxGeo(V(RYE[0] - 16, 0, RYE[2] - 6), V(RYE[0] + 0.5, 0.75, RYE[2] - 0.2), 1), lam("ryeStalks", () => ({ map: rep(ryeTex(), 4, 1), color: "#f0d080" })));
    b.build(R);
    buildStrasbourg(R, kit, sightLines());
    // ---- the wooden stage in the square: deck on posts, steps, a striped canopy over the musicians ----
    const wood = lam("wood", () => ({ map: beam() }));
    const deck = lam("stageDeck", () => ({ map: rep(planksHD(), 2, 1) }));
    const [sx, , sz] = STAGE;
    const sg = new THREE.Group();
    const addM = (g: THREE.BufferGeometry, m: THREE.Material) => { const me = new THREE.Mesh(g, m); me.castShadow = true; me.receiveShadow = true; sg.add(me); };
    addM(new THREE.BoxGeometry(9, 0.18, 5).translate(sx, STAGE_Y - 0.09, sz), deck);
    addM(new THREE.BoxGeometry(9, STAGE_Y - 0.18, 0.08).translate(sx, (STAGE_Y - 0.18) / 2, sz + 2.46), lam("skirt", () => ({ map: rep(beam(), 6, 1), color: "#c9a06a" })));
    for (const [dx, dz] of [[-4.3, -2.3], [4.3, -2.3], [-4.3, 2.3], [4.3, 2.3]]) addM(new THREE.BoxGeometry(0.22, 3.6, 0.22).translate(sx + dx, 1.8, sz + dz), wood);
    for (let k = 0; k < 3; k++) addM(new THREE.BoxGeometry(1.4, 0.18, 0.4).translate(sx + 5.2, (k + 1) * (STAGE_Y / 3) - 0.09, sz + 1.6 - k * 0.4), wood);
    const canopy = ctex("canopy", 256, 64, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#f1e6cc" : "#c0392b"; g.fillRect(i * 32, 0, 32, 64); } });
    const cm = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 2.2), new THREE.MeshLambertMaterial({ map: canopy, side: THREE.DoubleSide }));
    cm.position.set(sx, 3.55, sz - 1.1); cm.rotation.x = -Math.PI / 2 + 0.25; cm.castShadow = true; sg.add(cm);
    for (let k = 0; k < 9; k++) { // pennant scallops on the front edge
      const tri = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.5, 3).rotateX(Math.PI), new THREE.MeshLambertMaterial({ color: k % 2 ? "#f1e6cc" : "#c0392b" }));
      tri.position.set(sx - 4.1 + k * 1.02, 3.0, sz - 0.02); sg.add(tri);
    }
    R.add(sg); this.stageG = sg;
    // ---- the decree on a post in front of the stage ----
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.16).translate(0, 1.3, 0), wood);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.0), new THREE.MeshBasicMaterial({ map: decreeTex(), toneMapped: true }));
    sheet.position.set(0, 1.85, 0.09);
    this.decree.add(post, sheet); this.decree.position.set(2.6, 0, -2.2); this.decree.rotation.y = 0.35; R.add(this.decree);
    // ---- a painted St Vitus icon on a post in the square (the "mind" scene) ----
    {
      const ip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.4, 0.14).translate(0, 1.7, 0), wood);
      const roofI = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.4).translate(0, 3.42, 0.05), wood);
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.28), new THREE.MeshLambertMaterial({ map: ctex("vitusIcon", 400, 540, (g) => fxVitus(new Pen(g))), transparent: true, alphaTest: 0.5 }));
      pic.position.set(0, 2.72, 0.09);
      this.icon.add(ip, roofI, pic); this.icon.position.set(-1.2, 0, 3.35); this.icon.rotation.y = -0.45;
      this.icon.traverse((o) => { o.castShadow = true; }); R.add(this.icon);
    }
    // ---- the cart (Kenney) that takes the dancers to the shrine ----
    this.cart = kitClone(kit, "cart", 2.0);
    if (this.cart) { this.cart.traverse((o) => { o.castShadow = true; }); R.add(this.cart); }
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
    if (s.set === "est" || s.set === "mpi" || s.set === "advert") { this.fog.near = 90; this.fog.far = 700; }
    scene.fog = this.fog; scene.background = null;
    this.sunDisc.visible = s.light === "golden";
    if (this.sunDisc.visible) { this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900); this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7))); }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i]; m.lookAt(cam.position.x, m.position.y, cam.position.z);
      (m.material as THREE.MeshBasicMaterial).map = this.cloudMaps[s.light][i % 4];
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // ---- set pieces per scene ----
    const set = s.set;
    this.stageG.visible = ["hook", "stage", "advert", "collapse", "ban", "mind", "mpi", "band", "doctor", "join"].includes(set);
    this.decree.visible = set === "ban";
    this.icon.visible = set === "mind";
    if (this.cart) {
      const onRoad = set === "cart";
      this.cart.visible = onRoad || set === "over";
      const x = onRoad ? cartX(t) : 514.5;
      this.cart.position.set(x, 0.0, onRoad ? ROAD_Z : -22.5);
      this.cart.rotation.set(0, onRoad ? -Math.PI / 2 : 0.6, onRoad ? 0.02 * Math.sin(t * 9) : 0);
    }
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

}

/** per-set sun override (az from the lens axis, el) */
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  hook: { az: 130, el: 36 }, est: { az: 120, el: 40 }, troffea: { az: 130, el: 34 }, join: { az: 125, el: 34 }, doctor: { az: 135, el: 34 },
  council: { az: 140, el: 36 }, stage: { az: 130, el: 36 }, advert: { az: 125, el: 40 }, collapse: { az: 140, el: 12 }, ban: { az: 135, el: 34 },
  cart: { az: 135, el: 24 }, over: { az: 140, el: 22 }, ergot: { az: 140, el: 34 }, mind: { az: 140, el: 12 }, mpi: { az: 120, el: 14 }, band: { az: 130, el: 36 },
};
export { SID };
