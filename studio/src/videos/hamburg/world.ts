// Hamburg-Wilhelmsburg, 16-17 February 1962, as one three.js scene: sky, the Elbe with the port across it, the grass
// dike with its breaches, the garden-hut colony behind it, the land flood as a moving heightfield (it also carries
// the sheet of water over the crest and the torrent through each breach), helicopters, and the operations room with
// the sand table of the estuary. update(id, f, camera) poses everything for shot `id` at frame f (pure function).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, V, lam, Kit, Ray, kitClone, buildWilhelmsburg, buildRoom, HUT_WINDOWS, funnelW } from "./build";
import { rep, grassHD, waterNear, waterFar, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset, LightName } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHOTS, camAt, V3, FOREGROUND, ShotDef, SID, W, sAt, smooth, dikeY, DIKE_H, CREST_Z0, BREACHES, BREACH_W, breachK,
  landH, landLevel, riverAt, helisAt, TABLE_C, HUT0,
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

/** every lens position of the film looking at its subject (huts that block one are left out) */
const sightLines = (): Ray[] => {
  const out: Ray[] = [];
  for (const s of SHOTS) for (let f = s.a - 8; f < s.b + 8; f += 2) {
    const c = camAt(s.id, Math.max(0, f)), o = V(...c.pos), look = V(...c.look);
    if (o.x > 300) continue; // the operations room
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
/** the dike profile extruded along x from x0 to x1 (grass, crest path), y as dikeY */
const DIKE_ZS = Array.from({ length: 33 }, (_, k) => -17 + k * 0.55);
const dikeGeo = (x0: number, x1: number) => {
  const nx = Math.max(2, Math.round((x1 - x0) / 2)), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nx; i++) for (const z of DIKE_ZS) { const x = x0 + ((x1 - x0) * i) / nx; pos.push(x, dikeY(z), z); uv.push(x / 6, z / 6); }
  const nz = DIKE_ZS.length;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz - 1; j++) { const a = i * nz + j, b = a + nz; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  // end caps (so a breach shows a cut through the earth)
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
};
const capGeo = (x: number, side: number) => {
  const pos: number[] = [], idx: number[] = [];
  DIKE_ZS.forEach((z) => pos.push(x, dikeY(z), z, x, -1.5, z));
  for (let j = 0; j < DIKE_ZS.length - 1; j++) { const a = j * 2; if (side > 0) idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); else idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
};

// land-flood grid
const FX0 = -160, FX1 = 160, FZ0 = -9, FZ1 = 92, FD = 1.25;
const FNX = Math.round((FX1 - FX0) / FD) + 1, FNZ = Math.round((FZ1 - FZ0) / FD) + 1;
// sand-table water grid (u along the estuary, v across)
const TU = 48, TV = 10;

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
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private dike = new THREE.Group();
  private breaches: THREE.Group[] = [];
  private river: THREE.Mesh;
  private flood: THREE.Mesh; private fGeo: THREE.BufferGeometry;
  private windows: THREE.InstancedMesh;
  private helis: { g: THREE.Group; rotor: THREE.Group; tail: THREE.Group; line: THREE.Mesh }[] = [];
  private tWater: THREE.Mesh; private tGeo: THREE.BufferGeometry;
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
    const disc = new THREE.CanvasTexture((() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
      const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return c; })());
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: disc, color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunDisc.renderOrder = -0.5; this.sunDisc.frustumCulled = false; this.sunDisc.layers.set(NOINK); R.add(this.sunDisc);
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    R.add(this.hemi, this.sun, this.sun.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)), night: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.night.cloud)) };
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.3, d = 560 + (i % 3) * 70;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 160 + (i % 4) * 40;
      m.position.set(Math.cos(a) * d, 90 + (i % 4) * 34, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    // ---- ground: marsh land, river bed ----
    const b = new Batch();
    const grass = lam("grassLand", () => ({ map: rep(grassHD(), 1, 1), color: "#c9d8a8" }));
    b.add(quadUp(-700, 700, LAND_Z0, 700, 140, 140, 0), grass);
    b.add(quadUp(-900, 900, -900, -15, 1, 1, -1.5), lam("riverBed", () => ({ color: "#4a5a50" })));
    b.build(R);
    buildWilhelmsburg(R, kit, sightLines());
    buildRoom(R);

    // ---- the dike: static stretches between the breaches + one movable piece per breach ----
    const dikeM = lam("dikeGrass", () => ({ map: rep(grassHD(), 1, 1), color: "#b7cf8c", side: THREE.DoubleSide }));
    const earth = lam("dikeEarth", () => ({ color: "#7a5a3e", side: THREE.DoubleSide }));
    const cuts = BREACHES.map((x) => [x - BREACH_W / 2, x + BREACH_W / 2]).sort((a, c) => a[0] - c[0]);
    let x0 = -700;
    for (const [c0, c1] of cuts) {
      const m = new THREE.Mesh(dikeGeo(x0, c0), dikeM); m.castShadow = m.receiveShadow = true; this.dike.add(m);
      for (const [cx, sd] of [[c0, 1], [c1, -1]] as const) { const cap = new THREE.Mesh(capGeo(cx, sd), earth); cap.receiveShadow = true; this.dike.add(cap); }
      x0 = c1;
    }
    { const m = new THREE.Mesh(dikeGeo(x0, 700), dikeM); m.castShadow = m.receiveShadow = true; this.dike.add(m); }
    for (const [c0, c1] of BREACHES.map((x) => [x - BREACH_W / 2, x + BREACH_W / 2])) {
      const g = new THREE.Group(), m = new THREE.Mesh(dikeGeo(c0, c1), dikeM);
      m.castShadow = m.receiveShadow = true; g.add(m); this.breaches.push(g); this.dike.add(g);
    }
    // the crest path (gravel strip) and posts along it
    const pathM = lam("crestPath", () => ({ color: "#cdbf9f" }));
    const pg = quadUp(-700, 700, -7.4, -6.2, 200, 1, DIKE_H + 0.02);
    const pm = new THREE.Mesh(pg, pathM); pm.receiveShadow = true; this.dike.add(pm);
    R.add(this.dike);

    // ---- water material (river + land flood) with a storm chop in the vertex shader ----
    const wNear = waterNear(), wFar = waterFar();
    for (const t of [wNear, wFar]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.WU = {
      wNearC: { value: new THREE.Color() }, wMidC: { value: new THREE.Color() }, wFarC: { value: new THREE.Color() },
      wCrest: { value: new THREE.Color() }, wTrough: { value: new THREE.Color() }, wGlint: { value: new THREE.Color() },
      wShade: { value: new THREE.Vector3(0.5, 0.56, 0.72) }, wNearTex: { value: wNear }, wFarTex: { value: wFar }, wTime: { value: 0 }, wChop: { value: 0 },
    };
    const waterMat = (key: string, chopK: number) => {
      const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, this.WU);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;\nuniform float wTime, wChop;")
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            vec3 wq = (modelMatrix * vec4(transformed, 1.0)).xyz;
            transformed.y += ${chopK.toFixed(2)} * wChop * (0.55 * sin(wq.x * 0.35 + wq.z * 0.2 + wTime * 2.1) + 0.35 * sin(wq.z * 0.6 - wq.x * 0.15 - wTime * 2.9) + 0.2 * sin(wq.x * 1.3 + wTime * 4.0));`)
          .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);")
          .replace("varying vec3 vWP;", "varying vec3 vWP;\nvarying vec3 vWN;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", WATER_DECL).replace("#include <map_fragment>", WATER_COL)
          .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
          .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.directDiffuse = diffuseColor.rgb * mix(wShade, vec3(1.0), sunVis);\n  reflectedLight.indirectDiffuse = vec3(0.0);");
      };
      m.customProgramCacheKey = () => key;
      return m;
    };
    this.river = new THREE.Mesh(gridUp(-900, 900, -900, CREST_Z0, 360, 180), waterMat("elbe1", 1));
    this.river.receiveShadow = true; this.river.frustumCulled = false; R.add(this.river);

    // ---- land flood: heightfield (also the sheet over the crest and the torrent through each breach) ----
    this.fGeo = new THREE.BufferGeometry();
    const n = FNX * FNZ, idx: number[] = [];
    for (let j = 0; j < FNZ - 1; j++) for (let i = 0; i < FNX - 1; i++) { const a = j * FNX + i, c = a + 1, d = a + FNX, e = d + 1; idx.push(a, d, c, c, d, e); }
    this.fGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.fGeo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.fGeo.setIndex(idx);
    this.flood = new THREE.Mesh(this.fGeo, waterMat("flood1", 0.35)); this.flood.frustumCulled = false; this.flood.receiveShadow = true;
    R.add(this.flood);

    // ---- warm hut windows (night): instanced emissive panes ----
    const wg = new THREE.PlaneGeometry(0.82, 0.62);
    this.windows = new THREE.InstancedMesh(wg, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.75), fog: true }), Math.max(1, HUT_WINDOWS.length));
    this.windows.layers.set(NOINK); this.windows.frustumCulled = false; R.add(this.windows);

    // ---- helicopters (olive, single rotor, a winch line) ----
    const olive = lam("heliOlive", () => ({ color: "#6b7448" })), glass = lam("heliGlass", () => ({ color: "#bcd4e6" })), dark = lam("heliDark", () => ({ color: "#2e2f33" }));
    for (let k = 0; k < 4; k++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14).scale(2.6, 1.45, 1.35), olive); body.position.set(0, 0, 0);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(1.2, 1.05, 1.05), glass); nose.position.set(2.0, 0.15, 0);
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 6.5, 10).rotateZ(Math.PI / 2), olive); boom.position.set(-5, 0.35, 0);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.12), olive); fin.position.set(-8.1, 1.0, 0);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 8), dark); mast.position.set(0, 1.7, 0);
      const wheels = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 2.2), dark); wheels.position.set(0, -1.6, 0);
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.6, 2.0), dark); strut.position.set(0, -1.3, 0);
      const rotor = new THREE.Group(); rotor.position.set(0, 2.05, 0);
      for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.06, 0.32).translate(3.6, 0, 0), dark); bl.rotation.y = (i * Math.PI * 2) / 3; rotor.add(bl); }
      const blur = new THREE.Mesh(new THREE.CircleGeometry(7.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#2e2f33", transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
      blur.layers.set(NOINK); rotor.add(blur);
      const tail = new THREE.Group(); tail.position.set(-8.3, 1.3, 0.2);
      for (let i = 0; i < 2; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 0.03), dark); bl.rotation.z = i * Math.PI / 2; tail.add(bl); }
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6).translate(0, -0.5, 0), dark); line.position.set(0.6, -1.2, 0.9);
      g.add(body, nose, boom, fin, mast, wheels, strut, rotor, tail, line);
      g.traverse((o) => { if ((o as THREE.Mesh).isMesh && o !== blur) { o.castShadow = true; o.receiveShadow = true; } });
      g.visible = false; R.add(g);
      this.helis.push({ g, rotor, tail, line });
    }

    // ---- sand table: model banks (green) along a funnel-shaped channel; the water inside is posed per frame ----
    {
      const T = TABLE_C, top = T[1] + 0.16, x0 = T[0] - 2.15, x1 = T[0] + 2.15, edge = 1.3;
      const pos: number[] = [], id2: number[] = [];
      const N = 40;
      for (const side of [-1, 1]) {
        const base = pos.length / 3;
        for (let i = 0; i <= N; i++) {
          const u = i / N, x = x0 + (x1 - x0) * u, w = funnelW(u);
          pos.push(x, top, T[2] + side * w, x, top, T[2] + side * edge, x, T[1], T[2] + side * w);
        }
        for (let i = 0; i < N; i++) {
          const a = base + i * 3, c = a + 3;
          if (side > 0) id2.push(a, a + 1, c, c, a + 1, c + 1, a + 2, a, c + 2, c + 2, a, c);
          else id2.push(a, c, a + 1, c, c + 1, a + 1, a + 2, c + 2, a, c + 2, c, a);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(id2); g.computeVertexNormals();
      const land = new THREE.Mesh(g, lam("modelLand", () => ({ color: "#8fbf6a", side: THREE.DoubleSide }))); land.receiveShadow = true; land.castShadow = true;
      R.add(land);
      // a little model city block at the narrow end
      for (let i = 0; i < 6; i++) {
        const bx = x1 - 0.18 - (i % 3) * 0.14, bz = T[2] + (i < 3 ? 1 : -1) * (0.3 + (i % 2) * 0.14), h = 0.06 + (i % 3) * 0.03;
        const blk = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.1).translate(bx, top + h / 2, bz), lam("modelHouse", () => ({ color: "#c47a5c" })));
        blk.castShadow = true; R.add(blk);
      }
      this.tGeo = new THREE.BufferGeometry();
      const n2 = (TU + 1) * (TV + 1), i3: number[] = [];
      for (let i = 0; i < TU; i++) for (let j = 0; j < TV; j++) { const a = i * (TV + 1) + j, c = a + TV + 1; i3.push(a, a + 1, c, c, a + 1, c + 1); }
      this.tGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n2 * 3), 3));
      this.tGeo.setIndex(i3);
      this.tWater = new THREE.Mesh(this.tGeo, twoTone(new THREE.MeshPhongMaterial({ color: "#3f86d6", specular: "#ffffff", shininess: 60, side: THREE.DoubleSide }), 0.2));
      this.tWater.frustumCulled = false; this.tWater.receiveShadow = true; R.add(this.tWater);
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
    const indoor = c.pos[0] > 300;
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
    untone(L.fog, this.fog.color); this.fog.near = indoor ? 60 : L.fogNear; this.fog.far = indoor ? 400 : L.fogFar;
    scene.fog = this.fog; scene.background = null;
    this.sunDisc.visible = s.light === "golden" && !indoor;
    if (this.sunDisc.visible) { this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900); this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7))); }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i]; m.lookAt(cam.position.x, m.position.y, cam.position.z);
      (m.material as THREE.MeshBasicMaterial).map = this.cloudMaps[s.light][i % 4];
    }
    const Wu = this.WU, wc = K.water;
    untone(wc.near, Wu.wNearC.value); untone(wc.mid, Wu.wMidC.value); untone(wc.far, Wu.wFarC.value);
    untone(wc.crest, Wu.wCrest.value); untone(wc.trough, Wu.wTrough.value); untone(wc.glint, Wu.wGlint.value);
    Wu.wShade.value.set(...wc.shade); Wu.wTime.value = t;
    const stormy = s.set === "est" || s.set === "huts" || s.set === "night" || s.set === "spill" || s.set === "break" || s.set === "hook" || s.set === "end";
    Wu.wChop.value = stormy ? 0.32 : 0.1;
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // ---- river + dike ----
    const RL = riverAt(id, t);
    this.river.position.y = RL; this.river.visible = s.river > 0 && !indoor;
    this.dike.scale.y = s.raise;
    BREACHES.forEach((_, i) => {
      const k = s.set === "end" || s.set === "law" ? 0 : sB > 0 ? breachK(i, sB) : 0;
      this.breaches[i].scale.y = Math.max(0.04, 1 - 0.96 * k);
    });
    // ---- windows (night shot): everyone's light on, then out one by one after "warnings" ----
    const wOn = s.lights;
    HUT_WINDOWS.forEach((w, i) => {
      const off = W(67) + ((i * 0.37) % 1) * 2.2 + (Math.hypot(w.p.x - HUT0[0], w.p.z - HUT0[2]) < 4 ? 0.4 : 0);
      const k = wOn && t < off ? 1 : 0;
      this.m4.compose(w.p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), w.yaw), V(k, k, k));
      this.windows.setMatrixAt(i, this.m4);
    });
    this.windows.instanceMatrix.needsUpdate = true; this.windows.visible = wOn;
    // ---- land flood ----
    this.poseFlood(id, t, RL, s.raise);
    // ---- helicopters ----
    const hs = helisAt(id, t);
    this.helis.forEach((h, i) => {
      const H = hs[i];
      h.g.visible = !!H;
      if (!H) return;
      h.g.position.set(...H.pos); h.g.rotation.set(H.bank, H.yaw, 0.05);
      h.rotor.rotation.y = t * 2.3 * Math.PI * 2 * 0.42; h.tail.rotation.z = t * 9;
      h.line.visible = H.line > 0.1; h.line.scale.y = Math.max(0.1, H.line);
    });
    // ---- sand table water ----
    this.poseTable(id, t);
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0), fwd = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 2).negate();
    const st = stage(id, t, { pos: cam.position, right, fwd });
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

  /** ground under the flood grid: dike profile (lowered in the open breaches), flat land behind it */
  private ground(x: number, z: number, sB: number, raise: number, set: string) {
    if (z >= 0) return 0;
    let y = dikeY(z) * raise;
    if (set !== "end" && set !== "law" && sB > 0) BREACHES.forEach((bx, i) => {
      const k = breachK(i, sB);
      if (k > 0 && Math.abs(x - bx) < BREACH_W / 2) y *= Math.max(0.04, 1 - 0.96 * k);
    });
    return y;
  }
  private poseFlood(id: number, t: number, RL: number, raise: number) {
    const s = SHOTS[id - 1], set = s.set, sB = sAt(id, t), crest = DIKE_H * raise;
    const p = this.fGeo.attributes.position.array as Float32Array, nrm = this.fGeo.attributes.normal.array as Float32Array;
    const active = s.river > 0 && !(set === "funnel" || set === "schmidt" || set === "lucky" || set === "unlucky" || set === "calls");
    this.flood.visible = active;
    if (!active) return;
    const over = RL > crest + 0.02, sheet = over ? Math.min(0.45, 0.12 + 0.5 * (RL - crest)) : 0;
    const late = sB > 3600, LL = late ? landLevel(sB) : 0;
    const H = new Float32Array(FNX * FNZ), G = new Float32Array(FNX * FNZ);
    for (let j = 0; j < FNZ; j++) {
      const z = FZ0 + j * FD;
      for (let i = 0; i < FNX; i++) {
        const x = FX0 + i * FD, k = j * FNX + i, g = this.ground(x, z, sB, raise, set);
        let w = -99;
        if (z >= 0) { const lh = late ? LL : landH(id, x, z, t); if (lh > 0.02) w = lh; }
        else if (late) w = Math.max(LL, -99);
        if (over && z > CREST_Z0 - 0.5) w = Math.max(w, z < 0 ? g + sheet : sheet * Math.exp(-z / 7));
        if (z < CREST_Z0 + 0.4 && g < RL) w = Math.max(w, RL);
        // the torrent through an open breach: river level falling to the land level across the cut
        if (sB > 0 && !late && set !== "end" && set !== "law") BREACHES.forEach((bx, bi) => {
          const kb = breachK(bi, sB);
          if (kb <= 0) return;
          const ax = Math.abs(x - bx);
          if (ax > BREACH_W / 2 + 1 || z > 10) return;
          const across = smooth((z - CREST_Z0) / (10 - CREST_Z0)), lvl = RL + (Math.max(0.6, landH(id, x, Math.max(0, z), t)) - RL) * across;
          w = Math.max(w, Math.min(lvl, g + 0.4 + 1.6 * kb) * (ax < BREACH_W / 2 ? 1 : 0.0) + (ax < BREACH_W / 2 ? 0 : -99));
        });
        H[k] = w; G[k] = g;
      }
    }
    for (let j = 0; j < FNZ; j++) for (let i = 0; i < FNX; i++) {
      const k = j * FNX + i, wet = H[k] > G[k] + 0.03;
      p[k * 3] = FX0 + i * FD; p[k * 3 + 2] = FZ0 + j * FD;
      p[k * 3 + 1] = wet ? H[k] : G[k] - 0.25;
      const hx = H[j * FNX + Math.min(FNX - 1, i + 1)] - H[j * FNX + Math.max(0, i - 1)], hz = H[Math.min(FNZ - 1, j + 1) * FNX + i] - H[Math.max(0, j - 1) * FNX + i];
      const nx = wet ? -Math.max(-3, Math.min(3, hx)) / (2 * FD) : 0, nz = wet ? -Math.max(-3, Math.min(3, hz)) / (2 * FD) : 0, l = Math.hypot(nx, 1, nz);
      nrm[k * 3] = nx / l; nrm[k * 3 + 1] = 1 / l; nrm[k * 3 + 2] = nz / l;
    }
    this.fGeo.attributes.position.needsUpdate = true; this.fGeo.attributes.normal.needsUpdate = true;
    this.fGeo.computeBoundingSphere();
  }

  /** sand table: the water in the model estuary piles up toward the narrow city end while the narrator explains */
  private poseTable(id: number, t: number) {
    const set = SHOTS[id - 1].set, on = set === "funnel";
    this.tWater.visible = on || set === "schmidt" || set === "lucky" || set === "calls" || set === "unlucky";
    if (!this.tWater.visible) return;
    const T = TABLE_C, x0 = T[0] - 2.15, x1 = T[0] + 2.15, base = T[1] + 0.06;
    const rise = on ? smooth((t - W(34)) / (W(50) - W(34) + 0.4)) : 1;
    const p = this.tGeo.attributes.position.array as Float32Array;
    for (let i = 0; i <= TU; i++) {
      const u = i / TU, w = funnelW(u), x = x0 + (x1 - x0) * u;
      const h = base + 0.05 * rise + 0.2 * rise * u ** 2.2 + 0.012 * Math.sin(u * 26 - t * 5) * (0.4 + rise);
      for (let j = 0; j <= TV; j++) {
        const v = j / TV * 2 - 1, k = i * (TV + 1) + j;
        p[k * 3] = x; p[k * 3 + 1] = h; p[k * 3 + 2] = T[2] + v * (w + (h > T[1] + 0.16 ? 0.06 * smooth((h - T[1] - 0.16) / 0.06) : 0));
      }
    }
    this.tGeo.attributes.position.needsUpdate = true; this.tGeo.computeVertexNormals(); this.tGeo.computeBoundingSphere();
  }
}

const LAND_Z0 = -0.2;
/** a flat grid in xz (vertex chop needs vertices) */
const gridUp = (x0: number, x1: number, z0: number, z1: number, nx: number, nz: number) => {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  return g;
};

/** per-set sun override (az from the lens axis, el) */
const SUN_SHOT: Partial<Record<string, { az?: number; el?: number }>> = {
  hook: { az: 150, el: 30 }, est: { az: 40, el: 9 }, funnel: { az: 150, el: 50 }, huts: { az: 135, el: 14 }, night: { az: 140, el: 30 },
  spill: { az: 150, el: 34 }, break: { az: 140, el: 32 }, morning: { az: 120, el: 24 }, schmidt: { az: 160, el: 40 }, lucky: { az: 160, el: 40 },
  unlucky: { az: 160, el: 50 }, calls: { az: 160, el: 40 }, heli: { az: 125, el: 30 }, angels: { az: 140, el: 34 }, memorial: { az: 10, el: 6 },
  law: { az: 130, el: 32 }, end: { az: 140, el: 14 },
};

const WATER_DECL = `#include <common>
varying vec3 vWP;
varying vec3 vWN;
uniform vec3 wNearC, wMidC, wFarC, wCrest, wTrough, wGlint, wShade;
uniform sampler2D wNearTex, wFarTex;
uniform float wTime;`;
const WATER_COL = `
  vec3 wV = vWP - cameraPosition;
  float wd = length(wV);
  float wDep = asin(clamp(-wV.y / wd, 0.0, 1.0));
  float wf = 1.0 - smoothstep(0.0, 0.42, wDep);
  vec3 wc = mix(mix(wNearC, wMidC, smoothstep(0.0, 0.55, wf)), wFarC, smoothstep(0.55, 1.0, wf));
  vec2 wp = vWP.xz + vec2(0.6 * wTime, 0.25 * wTime);
  vec4 mk = mix(texture2D(wNearTex, wp / 8.0), texture2D(wFarTex, wp / 40.0 + 0.37), smoothstep(25.0, 90.0, wd));
  wc = mix(wc, wTrough, mk.g * 0.6);
  wc = mix(wc, wCrest, mk.r * 0.8);
  wc = mix(wc, wGlint, mk.b * (0.3 + 0.5 * wf));
  float stp = smoothstep(0.93, 0.6, normalize(vWN).y);
  wc = mix(wc, mix(wCrest, vec3(1.0), 0.3) * (0.85 + 0.3 * mk.r), stp * 0.85);
  diffuseColor.rgb = wc;`;
export { SID };
