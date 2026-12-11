// Paris and the Louvre, 1911-1914, as one three.js scene: sky, the Seine, the Louvre's river wing, the left bank, and
// far from the city the interiors (Salon Carre, service stairwell, police office, the room in Paris, the hotel room in
// Florence). update(id, f, camera) poses everything for shot `id` at frame f (a pure function of id + f): the Mona Lisa
// (on the wall, lifted off it, held, hidden under the smock, lying in a trunk), the doors, the knob, the trunk lids.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { V, Kit, Ray } from "./build";
import { ctex, waterNear, waterFar, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset, LightName } from "./lights";
import { TONE, CHAR, LFB, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { buildParis, buildInteriors, makeMona, Interior } from "./sets";
import {
  FPS, SHOTS, camAt, ShotDef, SID, WATER_Y, QUAY_N, MONA, FRAME_STEP, PERU_LIFT, PERU_TOP, PERU_DOOR, TRUNK_P, TRUNK_F,
  liftAt, doorOpen, doorG, lidAt, T_KNOB, T_SMOCK, stepTop, smooth, W,
} from "./story";

// ---------------- assets ----------------
const KENNEY = ["lantern", "plant_bushDetailed"];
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
const quadUp = (x0: number, x1: number, z0: number, z1: number, u: number, v: number, y = 0) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
};
export type { Ray };

/** panel lying face up in a trunk, its top toward -x */
const FACE_UP = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0)));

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
  private cloudMaps: Record<LightName, THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private I: Interior;
  private monaWall: THREE.Group; private frameOnly: THREE.Group; private panelHeld: THREE.Group; private panelP: THREE.Group; private panelF: THREE.Group;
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
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)), night: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.night.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }
    // ---- Paris + the Seine ----
    buildParis(R, kit);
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
    waterM.customProgramCacheKey = () => "seine1";
    const wm = new THREE.Mesh(quadUp(-900, 900, -900, QUAY_N, 1, 1, WATER_Y), waterM);
    wm.receiveShadow = true; R.add(wm);
    // ---- the interiors and the painting ----
    this.I = buildInteriors(R);
    this.monaWall = makeMona(true, true); R.add(this.monaWall);
    this.frameOnly = makeMona(true, false); R.add(this.frameOnly);
    this.panelHeld = makeMona(false, true); R.add(this.panelHeld);
    this.panelP = makeMona(false, true); R.add(this.panelP);
    this.panelF = makeMona(false, true); R.add(this.panelF);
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
    cam.fov = c.fov; cam.near = 0.05; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    // ---- light rig ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 4, 6, 110);
    if (s.set === "est") Rr = 160;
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
    if (s.set === "est") { this.fog.near = 140; this.fog.far = 1100; }
    scene.fog = this.fog; scene.background = null;
    this.sunDisc.visible = false;
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i]; m.lookAt(cam.position.x, m.position.y, cam.position.z);
      (m.material as THREE.MeshBasicMaterial).map = this.cloudMaps[s.light][i % 4];
    }
    const Wu = this.WU, wc = K.water;
    untone(wc.near, Wu.wNearC.value); untone(wc.mid, Wu.wMidC.value); untone(wc.far, Wu.wFarC.value);
    untone(wc.crest, Wu.wCrest.value); untone(wc.trough, Wu.wTrough.value); untone(wc.glint, Wu.wGlint.value);
    Wu.wShade.value.set(...wc.shade); Wu.wTime.value = t;
    // ---- moving parts ----
    this.poseProps(id, t, cam);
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

  /** the painting, its frame, the doors, the knob and the trunk lids for this shot and time */
  private poseProps(id: number, t: number, cam: THREE.PerspectiveCamera) {
    const s = SHOTS[id - 1], I = this.I;
    const toCam = (x: number, z: number) => { const dx = cam.position.x - x, dz = cam.position.z - z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l] as const; };
    // on the wall (or being lifted off it)
    const mw = this.monaWall;
    mw.visible = s.mona === "hung" || s.mona === "case" || s.mona === "lift";
    mw.position.set(...MONA); mw.rotation.set(0, 0, 0);
    if (s.mona === "lift") {
      const k = liftAt(t), [cx, cz] = toCam(PERU_LIFT[0], PERU_LIFT[2]);
      const rt = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
      const hold = V(PERU_LIFT[0] + cx * 0.12 + rt.x * 0.62, 0.95, PERU_LIFT[2] + cz * 0.12 + rt.z * 0.62);
      const off = smooth(k / 0.3) * 0.12; // first straight off the hooks
      mw.position.set(MONA[0] + (hold.x - MONA[0]) * k, MONA[1] + off * 0.3 + (hold.y - MONA[1]) * smooth((k - 0.2) / 0.8), MONA[2] + off + (hold.z - MONA[2] - off) * k);
      mw.rotation.set(-0.12 * k, Math.atan2(cx, cz) * k, 0.05 * Math.sin(k * Math.PI));
    }
    // frame + glass case left on the stairs
    const fo = this.frameOnly;
    fo.visible = s.set === "frame";
    fo.position.set(FRAME_STEP[0] + 0.15, FRAME_STEP[1] + 0.58, FRAME_STEP[2] + 0.05);
    fo.rotation.set(0, -Math.PI / 2, 0); fo.rotateX(0.0); fo.rotateZ(0.0);
    fo.rotation.set(-0.16, Math.PI + 0.55, 0, "YXZ");
    // the panel in his hands (frame shot, stairs shot until it goes under the smock)
    const ph = this.panelHeld;
    let who: readonly [number, number, number] | null = null;
    if (s.set === "frame") who = [FRAME_STEP[0] - 0.75, stepTop(FRAME_STEP[2] + 0.45), FRAME_STEP[2] + 0.45];
    if (s.set === "stairs" && t < T_SMOCK + 0.15) who = PERU_TOP;
    ph.visible = !!who;
    if (who) {
      const [cx, cz] = toCam(who[0], who[2]);
      let y = who[1] + (s.set === "frame" ? 0.72 : 0.88), k = 0;
      if (s.set === "stairs") { k = smooth((t - T_SMOCK + 0.1) / 0.25); y -= 0.25 * k; }
      const o2 = s.set === "frame" ? 0.12 : 0.26;
      ph.position.set(who[0] + cx * (o2 - 0.12 * k), y, who[2] + cz * (o2 - 0.12 * k));
      ph.rotation.set(-0.1, Math.atan2(cx, cz), 0.06);
      ph.scale.setScalar(1);
    }
    // in the trunks
    this.panelP.visible = s.set === "trunk" && lidAt(id, t) > 0.05;
    this.panelP.position.set(TRUNK_P[0], 0.17, TRUNK_P[2] + 0.02); this.panelP.quaternion.copy(FACE_UP);
    this.panelF.visible = s.set === "florence" && lidAt(id, t) > 0.05;
    this.panelF.position.set(TRUNK_F[0], 0.17, TRUNK_F[2] + 0.02); this.panelF.quaternion.copy(FACE_UP);
    I.trunkP.lid.rotation.x = -1.95 * (s.set === "trunk" ? lidAt(id, t) : 0);
    I.trunkF.lid.rotation.x = -1.95 * (s.set === "florence" ? lidAt(id, t) : 0);
    // doors: the storeroom (hinge on its right edge, leaf toward -x, opening into the gallery) and the courtyard door
    I.gDoor.position.x = MONA[0] + 3.6; I.gDoor.rotation.y = Math.PI + doorG(id, t);
    const cd = s.set === "wink" ? 1 : s.set === "door" ? doorOpen(t) : 0;
    I.cDoor.rotation.y = 1.55 * cd;
    // the doorknob: on the door, then in his hand from "locked" on
    const kn = I.knob;
    kn.visible = s.set === "door" || s.set === "wink";
    if (s.set === "door" && t >= T_KNOB) {
      const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
      kn.position.set(PERU_DOOR[0] + right.x * 0.34, PERU_DOOR[1] + 1.02, PERU_DOOR[2] + right.z * 0.34 + 0.1);
    } else {
      I.cDoor.updateMatrixWorld(true);
      kn.position.set(0.92, 1.19, 0.07).applyMatrix4(I.cDoor.matrixWorld);
      kn.visible = kn.visible && s.set !== "wink";
    }
    void W; void PERU_DOOR;
  }
}

/** per-set sun (az from the lens axis, el): skylight from high up in the gallery, low window light in the rooms */
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  hook: { az: 160, el: 58 }, est: { az: 125, el: 36 }, gallery: { az: 160, el: 58 }, hide: { az: 165, el: 60 }, who: { az: 160, el: 32 },
  theft: { az: 165, el: 45 }, frame: { az: 165, el: 50 }, stairs: { az: 150, el: 45 }, door: { az: 30, el: 20 }, news: { az: 130, el: 40 },
  police: { az: 130, el: 40 }, trunk: { az: 120, el: 30 }, florence: { az: 130, el: 36 }, hooks: { az: 160, el: 58 }, famous: { az: 160, el: 58 },
  wink: { az: 20, el: 18 },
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

