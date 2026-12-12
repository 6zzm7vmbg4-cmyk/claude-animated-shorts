// "History Roulette" opener in the SAME 3D look as the story shorts: a cast-iron slot machine in a dark workshop,
// built in three.js and run through the shorts' own post chain (world ink lines -> lens blur -> bloom -> tone map ->
// grade). Three real reel drums spin (a pre-blurred texture while fast), stop left to right with a clunk, the third
// creeps past the payline and falls back; the bulbs flicker then chase, gears turn, Kalle the pigeon (a lit card)
// pulls the lever, a ticket slides out and the camera pushes into the payline. Timing shared with Slots.tsx (reel()).
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, NOINK, noInkFallback } from "../apollo13/ink";
import { LensBlur } from "../apollo13/lensblur";
import { GradeEffect, GRADES, gradeFor } from "../apollo13/grade";
import { TONE, CHAR } from "../apollo13/shade";
import { lam } from "../apollo13/build";
import { ctex } from "../apollo13/paint";
import { Pool, Actor } from "../apollo13/cast";
import { Pen } from "../apollo13/toon";
import { reel, REEL_STOP, SYMBOLS } from "./Slots";

export const SLOTS3D_FRAMES = 125;
const FPS = 30, TAU = Math.PI * 2, NS = 6, LAND = 1;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sm = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

// ---------------- painted textures ----------------
/** one reel band: 6 cells side by side (u runs round the drum); each symbol is drawn turned so it stands upright on screen */
const drawSymbol = (p: Pen, i: number) => {
  switch (i) {
    case 0: p.ell(0, 30, 70, 58, "#c9a26a", 12); for (const [x, y] of [[-80, -36], [-30, -78], [30, -78], [80, -36]]) p.ell(x, y, 26, 34, "#c9a26a", 11); break;
    case 1:
      p.poly([[-10, -10], [-60, 0], [-130, 44], [-140, 86], [-100, 86], [-14, 26]], "#e8c84a", 11);
      p.poly([[10, -10], [60, 0], [130, 40], [142, 82], [102, 86], [14, 26]], "#e0bc3e", 11);
      p.poly([[-16, 20], [-20, 70], [6, 116], [24, 70], [18, 20]], "#f0d45a", 11);
      p.poly([[-20, -6], [-30, -60], [8, -116], [26, -60], [18, -6]], "#e8c84a", 11);
      p.line([[6, -116], [16, -148]], "#5a3a1e", 16); break;
    case 2:
      p.poly([[-66, -120], [66, -120], [66, -14], [-66, -14]], "#2a2630", 11); p.poly([[-104, -20], [104, -20], [104, 6], [-104, 6]], "#2a2630", 10);
      p.poly([[-66, -44], [66, -44], [66, -26], [-66, -26]], "#8a2a2a", 0);
      p.poly([[-100, 44], [-60, 22], [0, 46], [60, 22], [100, 44], [80, 88], [0, 68], [-80, 88]], "#1c1a20", 10);
      p.ell(-46, 56, 16, 11, "#e8e0c8", 0); p.ell(46, 56, 16, 11, "#e8e0c8", 0); break;
    case 3:
      p.poly([[-66, -50], [-50, -110], [50, -110], [66, -50], [12, 10], [12, 60], [-20, 60], [-20, -6], [30, -50], [20, -80], [-20, -80], [-30, -50]], "#9ab8c8", 11);
      p.ell(-4, 104, 22, 22, "#9ab8c8", 11); break;
    case 4:
      p.ell(-12, 24, 86, 86, "#2a2630", 12); p.poly([[30, -84], [72, -60], [58, -36], [16, -60]], "#5a5660", 10);
      p.line([[70, -80], [100, -110], [116, -136]], "#c9a26a", 8);
      p.poly([[116, -136], [130, -170], [124, -134], [156, -146], [126, -120]], "#f2a93b", 6); p.ell(-44, -12, 20, 14, "#6a6670", 0); break;
    default:
      p.poly([[-70, -100], [70, -100], [58, 0], [0, 36], [-58, 0]], "#c9a23a", 12);
      p.arc(-70, -50, 40, 40, 90, 270, 12); p.arc(70, -50, 40, 40, -90, 90, 12);
      p.poly([[-16, 30], [16, 30], [16, 70], [-16, 70]], "#a8842a", 10); p.poly([[-60, 70], [60, 70], [60, 100], [-60, 100]], "#5a3a22", 10);
  }
};
const reelTex = (blur: boolean) => ctex("reel3dDE" + (blur ? "B" : ""), 640, 3072, (g) => {
  g.fillStyle = "#e9dcbc"; g.fillRect(0, 0, 640, 3072);
  const p = new Pen(g);
  if (blur) g.filter = "blur(26px)";
  for (let i = 0; i < NS; i++) {
    g.save(); g.translate(320, i * 512 + 230);
    drawSymbol(p, i);
    g.font = `bold ${SYMBOLS[i].length > 8 ? 52 : 62}px sans-serif`; g.fillStyle = "#3a2a2a"; g.textAlign = "center"; g.fillText(SYMBOLS[i], 0, 220);
    g.restore();
    g.fillStyle = "#a89878"; g.fillRect(0, i * 512, 640, 8);
  }
  g.filter = "none";
});
/** a drum along x with our own UVs: u across the drum (screen right), v round it so cell k (canvas top-down) faces the lens at angle 0 */
const drumGeo = (r: number, w: number, n = 96) => {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) {
    const th = (j / n) * TAU, y = r * Math.cos(th), z = r * Math.sin(th);
    for (const s of [0, 1]) { pos.push((s - 0.5) * w, y, z); nrm.push(0, Math.cos(th), Math.sin(th)); uv.push(s, 1 - j / n); }
  }
  for (let j = 0; j < n; j++) { const a = j * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
};
const ironTex = (key: string, base: string) => ctex(key, 512, 512, (g, r) => {
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},${0.03 + r() * 0.05})`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 20 + r() * 80, 10 + r() * 40, 0, 0, TAU); g.fill(); }
  for (let i = 0; i < 8; i++) { const x = r() * 512; const gr = g.createLinearGradient(0, 300, 0, 512); gr.addColorStop(0, "rgba(120,60,25,0)"); gr.addColorStop(1, "rgba(120,60,25,0.55)"); g.fillStyle = gr; g.fillRect(x, 300, 8 + r() * 14, 212); }
  g.fillStyle = "#1c1a18"; for (let x = 24; x < 512; x += 64) { g.beginPath(); g.arc(x, 20, 7, 0, TAU); g.fill(); g.beginPath(); g.arc(x, 492, 7, 0, TAU); g.fill(); }
});
const wallTex = () => ctex("slotWall", 1024, 1024, (g, r) => {
  g.fillStyle = "#23292c"; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.strokeStyle = "#151a1c"; g.lineWidth = 12; g.strokeRect(i * 256 + 6, j * 256 + 6, 244, 244);
    g.fillStyle = "#151a1c"; for (const [x, y] of [[20, 20], [236, 20], [20, 236], [236, 236]]) { g.beginPath(); g.arc(i * 256 + x, j * 256 + y, 8, 0, TAU); g.fill(); } }
  for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(90,50,25,${0.1 + r() * 0.15})`; g.fillRect(r() * 1024, r() * 1024, 6 + r() * 10, 60 + r() * 200); }
});
const floorTex = () => ctex("slotFloor", 1024, 1024, (g, r) => {
  g.fillStyle = "#3a2e26"; g.fillRect(0, 0, 1024, 1024);
  for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? "#352a22" : "#40332a"; g.fillRect(0, k * 128, 1024, 124); g.fillStyle = "#1e1814"; g.fillRect(0, k * 128 + 124, 1024, 4); }
  for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.15})`; g.fillRect(r() * 1024, r() * 1024, 40 + r() * 140, 3); }
});
const signTex = () => ctex("slotSignDE", 1024, 256, (g) => {
  g.fillStyle = "#2a2124"; g.fillRect(0, 0, 1024, 256);
  g.font = "bold 80px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 14; g.strokeStyle = "#120c14"; g.strokeText("GESCHICHTS-ROULETTE", 512, 136);
  g.fillStyle = "#e8c46a"; g.fillText("GESCHICHTS-ROULETTE", 512, 136);
});
const ticketTex = () => ctex("slotTicketDE", 512, 320, (g) => {
  g.fillStyle = "#efe4c8"; g.fillRect(0, 0, 512, 320); g.strokeStyle = "#120c14"; g.lineWidth = 12; g.strokeRect(6, 6, 500, 308);
  g.setLineDash([16, 12]); g.lineWidth = 4; g.strokeStyle = "#a89878"; g.beginPath(); g.moveTo(30, 60); g.lineTo(482, 60); g.stroke(); g.setLineDash([]);
  g.textAlign = "center"; g.fillStyle = "#8a1f1f"; g.font = "bold 120px sans-serif"; g.fillText(SYMBOLS[LAND], 256, 210);
  g.fillStyle = "#5a4a3a"; g.font = "bold 36px sans-serif"; g.fillText("FOLGE 1", 256, 280);
});
const gearShape = (r: number, teeth: number, d: number) => {
  const s = new THREE.Shape();
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * TAU, a1 = ((i + 1) / (teeth * 2)) * TAU, R = i % 2 ? r : r + d;
    if (i === 0) s.moveTo(R * Math.cos(a0), R * Math.sin(a0)); else s.lineTo(R * Math.cos(a0), R * Math.sin(a0));
    s.lineTo(R * Math.cos(a1), R * Math.sin(a1));
  }
  const hole = new THREE.Path(); hole.absarc(0, 0, r * 0.25, 0, TAU, true); s.holes.push(hole);
  return s;
};

/** Gus, our own pickle host, as a lit card (600 x 1000 design, soles at 975): a knobbly gherkin with deadpan lidded eyes,
 *  stick arms and legs, flat cap and red bow tie; the left arm reaches up to the lever knob while pulling */
const drawGus = (p: Pen, pull: number, wide: boolean) => {
  // legs + shoes
  p.line([[262, 840], [250, 958]], "#2f4a22", 12); p.line([[338, 840], [350, 958]], "#2f4a22", 12);
  p.poly([[208, 948], [262, 944], [266, 972], [204, 974]], "#5a3a22", 8); p.poly([[338, 944], [396, 948], [400, 974], [334, 972]], "#5a3a22", 8);
  // arms (behind the body): right one hangs, left one reaches for the lever
  p.line([[400, 600], [450, 700], [440, 790]], "#2f4a22", 12); p.dot(440, 792, 16, "#241726");
  const hx = 120 - 60 * pull, hy = 600 - 260 * pull;
  p.line([[200, 590], [150, 600 - 120 * pull], [hx, hy]], "#2f4a22", 12); p.dot(hx, hy, 16, "#241726");
  // the gherkin body: a slightly bent bean
  const body: [number, number][] = [];
  for (let i = 0; i <= 60; i++) {
    const t = (i / 60) * Math.PI * 2, y = 560 + 300 * Math.sin(t - Math.PI / 2) * -1, bend = 18 * Math.cos(((y - 560) / 300) * 1.4);
    const w = 128 * Math.pow(Math.abs(Math.cos(t - Math.PI / 2)), 0.8) * (1 + 0.08 * Math.sin(t * 7));
    body.push([300 + bend + Math.sign(Math.cos(t - Math.PI / 2)) * w, y]);
  }
  p.poly(body, "#5f9a3a", 13);
  p.clip(body, () => {
    p.ell(262, 560, 40, 250, "#86b85a", 0);
    p.ell(380, 600, 40, 260, "#4f8430", 0);
    for (const [x, y, r] of [[230, 380, 9], [350, 430, 8], [250, 520, 10], [372, 560, 9], [228, 650, 8], [340, 700, 10], [268, 780, 9], [360, 800, 8], [300, 340, 7]] as const) { p.ell(x, y, r, r, "#3f6e26", 0); p.ell(x - 2, y - 3, r * 0.4, r * 0.4, "#9ccc6a", 0); }
  });
  // face (our deadpan eyes, no brow, no teeth)
  for (const ex of [262, 342]) {
    if (wide) { p.ell(ex, 395, 34, 36, "#ffffff", 7); p.ell(ex - 6, 400, 12, 12, "#241726", 0); }
    else { p.ell(ex, 400, 28, 26, "#ffffff", 7); p.ell(ex - 4, 404, 10, 10, "#241726", 0); p.poly([[ex - 31, 398], [ex + 31, 398], [ex + 24, 380], [ex, 372], [ex - 24, 380]], "#5f9a3a", 7); }
  }
  if (wide) p.ell(302, 470, 18, 22, "#5a1e28", 6); else p.arc(302, 455, 26, 12, 20, 160, 7);
  // flat cap + bow tie
  p.poly([[208, 300], [226, 236], [396, 232], [414, 296]], "#4a4a52", 11); p.poly([[208, 300], [150, 312], [160, 330], [222, 318]], "#3a3a40", 9);
  p.poly([[300, 540], [244, 512], [244, 570]], "#d8343a", 9); p.poly([[300, 540], [356, 512], [356, 570]], "#d8343a", 9); p.ell(300, 540, 16, 16, "#b02a30", 7);
};

// ---------------- the scene ----------------
const CAB = { x0: -0.95, x1: 0.95, y0: 0, y1: 2.35, z0: -0.45, z1: 0.45 };
const REEL_Y = 1.32, REEL_R = 0.44, REEL_W = 0.44, REEL_X = [-0.5, 0, 0.5];
const LEVER: [number, number, number] = [1.07, 1.25, 0.05];
const KALLE: [number, number, number] = [1.3, 0, 1.0];

class SlotWorld {
  root = new THREE.Group();
  private sun = new THREE.DirectionalLight("#ffd8a0", 3.2); private hemi = new THREE.HemisphereLight("#8090b0", "#201810", 0.35);
  private reels: THREE.Mesh[] = []; private sharp: THREE.Material; private blurred: THREE.Material;
  private bulbs: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; i: number }[] = [];
  private lever = new THREE.Group(); private gears: { g: THREE.Mesh; w: number }[] = [];
  private ticket: THREE.Mesh; private pool = new Pool(); private kalle: Actor; private lamp: THREE.Mesh;
  constructor() {
    const R = this.root;
    R.add(this.sun, this.sun.target, this.hemi);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = -4; sc.right = 4; sc.top = 4; sc.bottom = -4; sc.near = 1; sc.far = 30;
    this.sun.position.set(-2.5, 6, 4); this.sun.target.position.set(0, 1, 0); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02;
    // room
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), lam("slotFloor", () => ({ map: floorTex() }))); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; R.add(floor);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), lam("slotWall", () => ({ map: wallTex() }))); wall.position.set(0, 3.5, -1.6); wall.receiveShadow = true; R.add(wall);
    for (const [x, y, rad] of [[-2.2, 2.6, 0.08], [2.6, 3.0, 0.06]] as const) { const pipe = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 7, 12), lam("pipe", () => ({ color: "#4a4440" }))); pipe.position.set(x, y, -1.45); pipe.rotation.z = Math.PI / 2 * (x < 0 ? 0 : 1); R.add(pipe); }
    // gears on the wall behind the machine
    const gm = lam("gearIron", () => ({ color: "#5a5044" })), gb = lam("gearBrass", () => ({ color: "#8a6a32" }));
    for (const [x, y, r, t, w, m] of [[1.3, 2.7, 0.55, 16, 1, gm], [2.2, 3.35, 0.36, 11, -1.45, gb], [-1.55, 2.9, 0.45, 13, -1.2, gb]] as const) {
      const g = new THREE.Mesh(new THREE.ExtrudeGeometry(gearShape(r, t, 0.09), { depth: 0.08, bevelEnabled: false }), m);
      g.position.set(x, y, -1.5); g.castShadow = true; R.add(g); this.gears.push({ g, w });
    }
    // cabinet: body, sloped top sign, reel window frame, lower panel, coin tray, ticket slot
    const iron = lam("cabIron", () => ({ map: ironTex("cabIron", "#4c4a46") })), dark = lam("cabDark", () => ({ color: "#1c1c1e" })), brass = lam("cabBrass", () => ({ color: "#7a6436" }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; R.add(o); return o; };
    // body built around an open reel window: lower block, upper band, side pillars, dark recess behind the drums
    add(new THREE.BoxGeometry(1.9, 0.85, 0.9), iron, 0, 0.425, 0);
    add(new THREE.BoxGeometry(1.9, 0.17, 0.9), iron, 0, 1.885, 0);
    for (const x of [-0.85, 0.85]) add(new THREE.BoxGeometry(0.2, 0.95, 0.9), iron, x, REEL_Y, 0);
    add(new THREE.BoxGeometry(1.5, 0.95, 0.1), dark, 0, REEL_Y, -0.42);
    add(new THREE.BoxGeometry(2.0, 0.1, 1.0), brass, 0, 1.97, 0);
    const sign = add(new THREE.BoxGeometry(1.9, 0.42, 0.5), lam("cabSign", () => ({ map: signTex() })), 0, 2.2, -0.1); sign.rotation.x = -0.12;
    for (const [w, h, x, y] of [[1.62, 0.07, 0, REEL_Y + 0.5], [1.62, 0.07, 0, REEL_Y - 0.5], [0.07, 1.04, -0.78, REEL_Y], [0.07, 1.04, 0.78, REEL_Y]] as const) add(new THREE.BoxGeometry(w, h, 0.08), brass, x, y, 0.47);
    for (const x of [-0.25, 0.25]) add(new THREE.BoxGeometry(0.06, 0.96, 0.9), dark, x, REEL_Y, 0.0);
    add(new THREE.BoxGeometry(1.5, 0.025, 0.02), lam("payline", () => ({ color: "#c0392b" })), 0, REEL_Y, 0.5).castShadow = false;
    add(new THREE.BoxGeometry(0.7, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: "#050505" }), 0, 0.72, 0.46);
    add(new THREE.BoxGeometry(1.2, 0.1, 0.35), dark, 0, 0.32, 0.55);
    for (let i = 0; i < 9; i++) for (const y of [0.83, 1.86]) add(new THREE.SphereGeometry(0.025, 10, 8), lam("rivet", () => ({ color: "#2a2826" })), -0.8 + i * 0.2, y, 0.46);
    // the three reel drums (axis = x)
    this.sharp = lam("reelSharp2", () => ({ map: reelTex(false), side: THREE.DoubleSide })); this.blurred = lam("reelBlur2", () => ({ map: reelTex(true), side: THREE.DoubleSide }));
    for (const x of REEL_X) {
      const m = new THREE.Mesh(drumGeo(REEL_R, REEL_W), this.sharp);
      m.position.set(x, REEL_Y, 0.02);
      for (const sx of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CircleGeometry(REEL_R, 48), lam("drumCap", () => ({ color: "#3a3230", side: THREE.DoubleSide }))); cap.rotation.y = Math.PI / 2; cap.position.x = (sx * REEL_W) / 2; m.add(cap); } this.reels.push(m); R.add(m);
    }
    // a dim cylinder shade over the reel window (dark top/bottom like a real drum in its housing)
    const shade = ctex("reelShade", 8, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "rgba(0,0,0,0.85)"); gr.addColorStop(0.3, "rgba(0,0,0,0)"); gr.addColorStop(0.7, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0.85)"); g.fillStyle = gr; g.fillRect(0, 0, 8, 256); });
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.84), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }));
    sh.scale.set(1, 1.08, 1); sh.position.set(0, REEL_Y, 0.47); sh.layers.set(NOINK); R.add(sh);
    // bulbs round the sign + a warning lamp on top
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: "#ffd27a" });
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), mat); m.position.set(-0.88 + i * 0.16, 2.47, 0.06); m.layers.set(NOINK); R.add(m); this.bulbs.push({ m, mat, i });
    }
    this.lamp = add(new THREE.SphereGeometry(0.09, 16, 12, 0, TAU, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#3a1010" }), 0, 2.48, -0.25);
    this.lamp.layers.set(NOINK);
    // lever: housing + arm + red knob, pivot on the right side
    add(new THREE.BoxGeometry(0.16, 0.34, 0.3), iron, 1.02, LEVER[1], LEVER[2]);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 12), lam("leverArm", () => ({ color: "#9a9a94" }))); arm.position.y = 0.375;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), lam("knob", () => ({ color: "#a82020" }))); knob.position.y = 0.78;
    this.lever.add(arm, knob); this.lever.position.set(LEVER[0], LEVER[1], LEVER[2]); this.lever.traverse((o) => { o.castShadow = true; }); R.add(this.lever);
    // ticket
    this.ticket = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.29), lam("ticket", () => ({ map: ticketTex(), side: THREE.DoubleSide }))); this.ticket.visible = false; R.add(this.ticket);
    this.kalle = new Actor(R);
  }
  update(f: number, cam: THREE.PerspectiveCamera) {
    // light (warm workshop lamp, deep blue-black shade)
    TONE.uLitCol.value.set(1.45, 1.12, 0.78); TONE.uShadeCol.value.set(0.13, 0.13, 0.2); TONE.uShadeLift.value.set(0.03, 0.03, 0.06);
    TONE.uLambert.value = 0.4; TONE.uSideK.value = 0.8; TONE.uTerm.value = 0.15; TONE.uBounce.value.set(0.02, 0.01, 0); TONE.uSat.value = 1.0;
    CHAR.uCharTint.value.set(1.0, 0.86, 0.7); CHAR.uCharShade.value = 0.84; CHAR.uGrad.value = 0.1; CHAR.uBodyGrad.value = 0.25; CHAR.uSideTint.value.set(0.8, 0.8, 0.95);
    const done = f >= REEL_STOP[2] + 2;
    // reels
    this.reels.forEach((m, k) => {
      const r = reel(f, k, LAND);
      m.material = r.v > 0.12 ? this.blurred : this.sharp;
      m.rotation.set(Math.PI / 2 - (TAU * (r.p + 0.5)) / NS, 0, 0);
    });
    // bulbs: flickering dead-ish bulbs while spinning, a chase once all three match
    for (const b of this.bulbs) {
      const on = done ? (Math.floor(f / 3) + b.i) % 2 === 0 : Math.sin(f * 1.7 + b.i * 3.1) < 0.75 && b.i % 4 !== 1;
      b.mat.color.setRGB(on ? 4.2 : 0.25, on ? 3.0 : 0.16, on ? 1.4 : 0.08);
    }
    (this.lamp.material as THREE.MeshBasicMaterial).color.setRGB(done ? 6 : 0.3, done ? 0.6 : 0.05, done ? 0.4 : 0.04);
    const spin = [0, 1, 2].reduce((a, k) => a + reel(f, k, LAND).p, 0);
    for (const g of this.gears) g.g.rotation.z = spin * 0.35 * g.w;
    // lever + Kalle
    const pull = f < 4 ? f / 4 : f < 10 ? 1 : Math.max(0, 1 - (f - 10) / 8);
    this.lever.rotation.z = 0.12 - 2.3 * sm(pull);
    this.kalle.r = this.pool.req(`gus${Math.round(pull * 6)}${done ? "w" : "l"}`, 1080, 1800, 1.8, (p) => drawGus(p, Math.round(pull * 6) / 6, done));
    this.kalle.mesh.visible = true; this.kalle.mesh.position.set(...KALLE);
    this.kalle.mesh.rotation.set(0, Math.atan2(cam.position.x - KALLE[0], cam.position.z - KALLE[2]), 0); this.kalle.mesh.scale.setScalar(0.85);
    // ticket slides out of the slot, curling down a little
    const k = Math.max(0, Math.min(1, (f - REEL_STOP[2] - 4) / 14));
    this.ticket.visible = k > 0;
    this.ticket.position.set(0, 0.72 - 0.2 * k, 0.47 + 0.05 * k); this.ticket.rotation.set(-0.25 * k, 0, 0.04 * k);
    this.ticket.scale.set(1, Math.max(0.01, k), 1);
    this.pool.flush(); this.kalle.bind();
  }
}

/** camera: medium wide with Kalle and the lever, slow push while the reels spin, then in to the payline and the ticket */
const camAt = (f: number) => {
  const a = { pos: V(-0.3, 1.5, 7.9), look: V(0.42, 1.2, 0.3) };
  const b = { pos: V(0.2, 1.45, 6.9), look: V(0.48, 1.22, 0.3) };
  const c = { pos: V(0.02, 1.25, 3.5), look: V(0.0, 1.0, 0.3) };
  const u1 = sm((f - 12) / 70), u2 = sm((f - (REEL_STOP[2] + 4)) / 24);
  const pos = a.pos.clone().lerp(b.pos, u1).lerp(c.pos, u2), look = a.look.clone().lerp(b.look, u1).lerp(c.look, u2);
  // impact flick on each reel lock
  let kick = 0;
  for (const s of REEL_STOP) { const n = f - s; if (n >= 0 && n < 7) kick += (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5 * (s === REEL_STOP[2] ? 1 : 0.5); }
  look.y += 0.006 * kick; look.x += 0.004 * kick;
  return { pos, look, fov: 40 - 4 * u2 };
};

const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.7, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.65 });
  const mip = b.mipmapBlurPass, setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const Inner: React.FC = () => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const world = useMemo(() => new SlotWorld(), []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera), lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }), bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), grade: new GradeEffect(GRADES.golden, 1),
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  const cam = camera as THREE.PerspectiveCamera, c = camAt(f);
  cam.position.copy(c.pos); cam.up.set(0, 1, 0); cam.lookAt(c.look); cam.fov = c.fov; cam.near = 0.05; cam.far = 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  cam.layers.enable(NOINK);
  scene.background = new THREE.Color("#07090b"); scene.fog = new THREE.Fog("#07090b", 6, 16);
  world.update(f, cam);
  noInkFallback(world.root);
  fx.lens.focus = c.pos.distanceTo(c.look); fx.lens.cInf = 9;
  gradeFor(fx.grade, "golden");
  return (
    <>
      <primitive object={world.root} dispose={null} />
      <EffectComposer multisampling={4}>
        {[<primitive key="ink" object={fx.ink} dispose={null} />, <primitive key="pre" object={fx.lens.pre} dispose={null} />, <primitive key="lens" object={fx.lens.main} dispose={null} />,
          <primitive key="bloom" object={fx.bloom} dispose={null} />, <primitive key="tone" object={fx.tone} dispose={null} />, <primitive key="grade" object={fx.grade} dispose={null} />]}
      </EffectComposer>
    </>
  );
};

export const Slots3DIntro: React.FC = () => {
  const [h] = useState(() => delayRender("slots3d"));
  useEffect(() => { continueRender(h); }, [h]);
  const f = useCurrentFrame();
  const vig = 0.75;
  return (
    <AbsoluteFill style={{ background: "#07090b" }}>
      <ThreeCanvas width={1080} height={1920} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance" }} camera={{ fov: 40, near: 0.05, far: 60 }}>
        <Inner />
      </ThreeCanvas>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 48% 46%, rgba(0,0,0,0) 45%, rgba(0,0,0,${vig}) 100%)`, opacity: f >= 0 ? 1 : 0 }} />
    </AbsoluteFill>
  );
};
