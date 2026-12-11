// The sets of the Mona Lisa short as static batches (plus the few moving parts world.ts poses per frame):
// Paris outside (the Seine between stone quays, the Louvre's river wing with its pavilions and mansard roofs, the
// left bank with the Institut's dome, the Pont des Arts, the far Eiffel tower), and five interiors far from the city
// and from each other: the Salon Carre, the service stairwell, the police office, the room in Paris, the hotel room
// in Florence. Interior shells are inward-facing and cast no shadow (the camera-relative sun reads as window light).
import * as THREE from "three";
import { Batch, V, lam, quad, boxGeo, Kit, prop } from "./build";
import { rep, cobbleHD, stoneHD, facadeHD } from "./paint";
import {
  parquetHD, damaskHD, dadoHD, giltHD, skylightHD, limestoneHD, wallpaperHD, boardsHD, officeWallHD, doorHD, windowView,
  louvreBayHD, mansardHD, eiffelTex, paintingTex, monaTex, panelBackTex, monaFrameTex, labelTex,
} from "./paris";
import { NOINK } from "./ink";
import {
  WATER_Y, QUAY_N, QUAY_S, LOUVRE_Z, GX, GAL, MONA, PANEL_W, PANEL_H, DOOR_G, SX, STAIR_Y, STEP0_Z, STEP_RUN, NSTEP, DOOR_Z,
  OX, DESK, PX, TRUNK_P, FX, TRUNK_F,
} from "./story";

/** horizontal quad facing up (or down) */
export const flat = (x0: number, x1: number, z0: number, z1: number, y: number, u = 1, v = 1, down = false) =>
  down ? quad(V(x0, y, z0), V(x1, y, z0), V(x1, y, z1), V(x0, y, z1), u, v) : quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), u, v);
/** vertical wall quad along x at z, facing +z (dir 1) or -z (dir -1) */
const wallZ = (x0: number, x1: number, y0: number, y1: number, z: number, dir: 1 | -1, u = 1, v = 1) =>
  dir > 0 ? quad(V(x0, y0, z), V(x1, y0, z), V(x1, y1, z), V(x0, y1, z), u, v) : quad(V(x1, y0, z), V(x0, y0, z), V(x0, y1, z), V(x1, y1, z), u, v);
/** vertical wall quad along z at x, facing +x (dir 1) or -x (dir -1) */
const wallX = (z0: number, z1: number, y0: number, y1: number, x: number, dir: 1 | -1, u = 1, v = 1) =>
  dir > 0 ? quad(V(x, y0, z1), V(x, y0, z0), V(x, y1, z0), V(x, y1, z1), u, v) : quad(V(x, y0, z0), V(x, y0, z1), V(x, y1, z1), V(x, y1, z0), u, v);

const basic = (key: string, make: () => THREE.MeshBasicMaterialParameters) => {
  let m = BASIC.get(key);
  if (!m) { m = new THREE.MeshBasicMaterial(make()); BASIC.set(key, m); }
  return m;
};
const BASIC = new Map<string, THREE.MeshBasicMaterial>();
const plain = (key: string, col: string) => lam(key, () => ({ color: col }));

/** an interior shell: floor, four walls (optionally split into dado / wall / frieze), ceiling; inward faces only */
type Shell = { x0: number; x1: number; z0: number; z1: number; h: number; y?: number; floor: THREE.Material; floorTile: number;
  wall: THREE.Material; wallTile: number; dado?: THREE.Material; dadoH?: number; frieze?: THREE.Material; ceil: THREE.Material };
const shell = (b: Batch, s: Shell, skip: { n?: boolean } = {}) => {
  const y = s.y ?? 0, { x0, x1, z0, z1, h } = s, w = x1 - x0, d = z1 - z0, dh = s.dado ? s.dadoH ?? 1.1 : 0;
  b.add(flat(x0, x1, z0, z1, y, w / s.floorTile, d / s.floorTile), s.floor);
  b.add(flat(x0, x1, z0, z1, y + h, w / 3, d / 3, true), s.ceil);
  const fh = s.frieze ? 0.45 : 0;
  const seg = (fn: (y0: number, y1: number, m: THREE.Material, u: number, v: number) => void, len: number) => {
    if (dh) fn(y, y + dh, s.dado!, len / 2, 1);
    fn(y + dh, y + h - fh, s.wall, len / s.wallTile, (h - dh - fh) / s.wallTile);
    if (fh) fn(y + h - fh, y + h, s.frieze!, len / 4, 1);
  };
  if (!skip.n) seg((a, c, m, u, v) => b.add(wallZ(x0, x1, a, c, z0, 1, u, v), m), w);
  seg((a, c, m, u, v) => b.add(wallZ(x0, x1, a, c, z1, -1, u, v), m), w);
  seg((a, c, m, u, v) => b.add(wallX(z0, z1, a, c, x0, 1, u, v), m), d);
  seg((a, c, m, u, v) => b.add(wallX(z0, z1, a, c, x1, -1, u, v), m), d);
};
/** a framed picture hung on a wall: centre (x, y) on wall z (facing +z) etc. */
const hangZ = (b: Batch, x: number, y: number, z: number, dir: 1 | -1, w: number, h: number, kind: number, seed: number) => {
  const tw = 512, th = Math.round((512 * h) / w), m = lam(`ptg${kind}_${seed}_${tw}_${th}`, () => ({ map: paintingTex(kind, tw, th, seed) }));
  b.add(boxGeo(V(x - w / 2, y - h / 2, dir > 0 ? z : z - 0.06), V(x + w / 2, y + h / 2, dir > 0 ? z + 0.06 : z)), plain("frameEdge", "#8a6528"));
  b.add(wallZ(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z + dir * 0.065, dir), m);
};
const hangX = (b: Batch, z: number, y: number, x: number, dir: 1 | -1, w: number, h: number, kind: number, seed: number) => {
  const tw = 512, th = Math.round((512 * h) / w), m = lam(`ptg${kind}_${seed}_${tw}_${th}`, () => ({ map: paintingTex(kind, tw, th, seed) }));
  b.add(boxGeo(V(dir > 0 ? x : x - 0.06, y - h / 2, z - w / 2), V(dir > 0 ? x + 0.06 : x, y + h / 2, z + w / 2)), plain("frameEdge", "#8a6528"));
  b.add(wallX(z - w / 2, z + w / 2, y - h / 2, y + h / 2, x + dir * 0.065, dir), m);
};

// ---------------- the Mona Lisa as a movable object ----------------
/** panel (front painted, back bare poplar), optional carved frame and glass case; origin = panel centre, facing +z */
export const makeMona = (frameOn: boolean, panelOn: boolean) => {
  const g = new THREE.Group();
  if (panelOn) {
    const front = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), lam("monaFront", () => ({ map: monaTex() })));
    front.position.z = 0.012;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), lam("monaBack", () => ({ map: panelBackTex() })));
    back.rotation.y = Math.PI; back.position.z = -0.012;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(PANEL_W, PANEL_H, 0.022), plain("panelEdge", "#b88a52"));
    g.add(front, back, edge);
  }
  if (frameOn) {
    const fw = 0.78, fh = 1.01;
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), lam("monaFrame", () => ({ map: monaFrameTex(), alphaTest: 0.5, side: THREE.DoubleSide })));
    fr.position.z = 0.03;
    const depth = new THREE.Mesh(boxRing(fw, fh, 0.07, 0.08), plain("monaFrameWood", "#5a3a20"));
    depth.position.z = -0.01;
    // the glass case: thin wooden edges and a faint glazed front (unlit, see-through)
    const cw = 0.92, ch = 1.15, cd = 0.16;
    const box = new THREE.Mesh(boxRing(cw, ch, 0.035, cd), plain("caseWood", "#3e2a1c"));
    box.position.z = 0.02;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.06, ch - 0.06), new THREE.MeshBasicMaterial({ map: glintTex(), transparent: true, depthWrite: false }));
    glass.position.z = 0.02 + cd / 2; glass.layers.set(NOINK);
    g.add(fr, depth, box, glass);
  }
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
};
/** rectangular ring (a frame's sides) w x h, bar width t, depth d, centred */
const boxRing = (w: number, h: number, t: number, d: number) => {
  const parts = [
    new THREE.BoxGeometry(w, t, d).translate(0, h / 2 - t / 2, 0), new THREE.BoxGeometry(w, t, d).translate(0, -h / 2 + t / 2, 0),
    new THREE.BoxGeometry(t, h, d).translate(-w / 2 + t / 2, 0, 0), new THREE.BoxGeometry(t, h, d).translate(w / 2 - t / 2, 0, 0),
  ];
  const b = new Batch(), grp = new THREE.Group(), m = plain("tmpRing", "#ffffff");
  parts.forEach((p) => b.add(p, m)); b.build(grp);
  return (grp.children[0] as THREE.Mesh).geometry;
};
let glintT: THREE.CanvasTexture | null = null;
const glintTex = () => {
  if (glintT) return glintT;
  const c = document.createElement("canvas"); c.width = 128; c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(220,235,255,0.06)"; g.fillRect(0, 0, 128, 160);
  g.fillStyle = "rgba(255,255,255,0.16)"; g.beginPath(); g.moveTo(10, 60); g.lineTo(50, 10); g.lineTo(66, 10); g.lineTo(18, 74); g.fill();
  g.beginPath(); g.moveTo(16, 96); g.lineTo(80, 20); g.lineTo(88, 20); g.lineTo(22, 104); g.fill();
  glintT = new THREE.CanvasTexture(c); glintT.colorSpace = THREE.SRGBColorSpace;
  return glintT;
};

/** a door leaf that swings on its left hinge: group origin = hinge (bottom), leaf toward +x */
export const makeDoor = (key: string, col: string, w = 1.0, h = 2.2) => {
  const g = new THREE.Group();
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06).translate(w / 2, h / 2, 0), [
    plain("doorEdge" + key, col), plain("doorEdge" + key, col), plain("doorEdge" + key, col), plain("doorEdge" + key, col),
    lam("door" + key, () => ({ map: doorHD(key, col) })), lam("door" + key, () => ({ map: doorHD(key, col) })),
  ] as unknown as THREE.Material);
  leaf.castShadow = true; leaf.receiveShadow = true;
  g.add(leaf);
  return g;
};
/** travelling trunk: body + lid hinged at the back edge (group origin = floor centre, front facing +z) */
export const makeTrunk = () => {
  const g = new THREE.Group(), w = 0.95, d = 0.55, h = 0.48;
  const wood = lam("trunkWood", () => ({ map: rep(boardsHD("trunk", "#7a4a2a"), 0.5, 0.5) })), band = plain("trunkBand", "#3a3038"), brass = plain("trunkBrass", "#d8b45a");
  const inner = plain("trunkInner", "#5a2a2a");
  const body = new THREE.Group();
  for (const [a, b] of [[[-w / 2, 0, -d / 2], [w / 2, h, -d / 2 + 0.03]], [[-w / 2, 0, d / 2 - 0.03], [w / 2, h, d / 2]], [[-w / 2, 0, -d / 2], [-w / 2 + 0.03, h, d / 2]], [[w / 2 - 0.03, 0, -d / 2], [w / 2, h, d / 2]]] as const)
    body.add(new THREE.Mesh(boxGeo(V(...a), V(...b), 0, true), wood));
  body.add(new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.02, d - 0.06).translate(0, 0.12, 0), inner));
  for (const x of [-0.3, 0.3]) body.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, h + 0.01, d + 0.012).translate(x, h / 2, 0), band));
  body.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.02).translate(0, h - 0.08, d / 2 + 0.01), brass));
  const lid = new THREE.Group();
  lid.position.set(0, h, -d / 2);
  const lidBox = new THREE.Mesh(boxGeo(V(-w / 2, 0, 0), V(w / 2, 0.12, d), 0, true), wood);
  lid.add(lidBox);
  for (const x of [-0.3, 0.3]) lid.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, d + 0.012).translate(x, 0.06, d / 2), band));
  g.add(body, lid);
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return { g, lid };
};

// ---------------- Paris outside ----------------
const parisBlock = (b: Batch, x: number, zFront: number, w: number, h: number, d: number, k: number, facing: 1 | -1) => {
  const walls = ["#ecdfc4", "#e6d6b6", "#efe4cf", "#e2d2b0"], wall = walls[k % 4];
  const st = { wall, shutter: "#5f6b80", door: false };
  const fr = lam(`pb${k % 4}_${w}_${h}`, () => ({ map: facadeHD(`pb${k % 4}_${w}_${h}`, w, h, st) }));
  const z0 = facing > 0 ? zFront - d : zFront, z1 = facing > 0 ? zFront : zFront + d;
  b.add(wallZ(x - w / 2, x + w / 2, 0, h, zFront, facing), fr);
  b.add(wallX(z0, z1, 0, h, x - w / 2, -1, d / 8, h / 8), plain("pbSide" + (k % 4), wall));
  b.add(wallX(z0, z1, 0, h, x + w / 2, 1, d / 8, h / 8), plain("pbSide" + (k % 4), wall));
  // mansard: steep slate slope + flat top
  const slate = lam("mansard", () => ({ map: mansardHD() })), rh = 4.2, inset = 2.2;
  const zf = zFront, zi = zFront - facing * inset;
  b.add(facing > 0 ? quad(V(x - w / 2, h, zf), V(x + w / 2, h, zf), V(x + w / 2, h + rh, zi), V(x - w / 2, h + rh, zi), w / 8, 1)
    : quad(V(x + w / 2, h, zf), V(x - w / 2, h, zf), V(x - w / 2, h + rh, zi), V(x + w / 2, h + rh, zi), w / 8, 1), slate);
  b.add(flat(x - w / 2, x + w / 2, Math.min(zi, z0 + (facing > 0 ? 0 : d)), Math.max(zi, facing > 0 ? z0 : z1), h + rh, 1, 1), plain("roofTop", "#5f6b80"));
  b.add(boxGeo(V(x - w / 2 - 0.1, h - 0.35, Math.min(zf, zf + facing * 0.25)), V(x + w / 2 + 0.1, h, Math.max(zf, zf + facing * 0.25))), plain("corniceP", "#f3e9d2"));
  b.add(boxGeo(V(x + w * 0.2, h + rh - 0.5, zi - facing * 1.5 - 0.5), V(x + w * 0.2 + 1.0, h + rh + 1.4, zi - facing * 1.5 + 0.5)), plain("chimP", "#c9774f"));
};

export const buildParis = (root: THREE.Object3D, kit: Kit) => {
  const b = new Batch();
  const cob = lam("cobbleHD", () => ({ map: cobbleHD() })), quay = lam("quayStone", () => ({ map: stoneHD("quayHD", ["#d3c6ab", "#c9bc9f", "#ddd0b6", "#c2b498"], "#9a8c72") }));
  const walk = lam("walkHD", () => ({ map: stoneHD("walkHD", ["#cfc6b8", "#c6bcad", "#d6cdc0", "#bfb5a6"], "#9f9586") }));
  // north quay road and the left bank
  b.add(flat(-700, 700, QUAY_N, LOUVRE_Z, 0, 350, 3.5), cob);
  b.add(flat(-700, 700, LOUVRE_Z + 20, 400, 0, 350, 95), walk);
  b.add(flat(-700, 700, -400, QUAY_S, 0, 350, 82), walk);
  b.add(flat(-700, 700, QUAY_N - 0.01, QUAY_N + 1.2, 0.6, 350, 1), quay); // parapet top
  b.add(wallZ(-700, 700, WATER_Y - 1, 0.6, QUAY_N, -1, 350, 1.2), quay);
  b.add(wallZ(-700, 700, WATER_Y - 1, 0.6, QUAY_S, 1, 350, 1.2), quay);
  b.add(flat(-700, 700, QUAY_S - 1.2, QUAY_S, 0.6, 350, 1), quay);
  // the Louvre's river wing: 18 m stone facade in 8 m bays, mansard roof, two taller pavilions
  const bay = lam("louvreBay", () => ({ map: louvreBayHD() })), slate = lam("mansard", () => ({ map: mansardHD() }));
  const stone = plain("louvreStone", "#e6d8b8");
  const L0 = -264, L1 = 264, Z0 = LOUVRE_Z, Z1 = LOUVRE_Z + 20, H = 18;
  for (let x = L0; x < L1; x += 8) {
    const pav = Math.abs(x + 4 - -120) < 13 || Math.abs(x + 4 - 120) < 13;
    if (pav) continue;
    b.add(wallZ(x, x + 8, 0, H, Z0, -1), bay);
  }
  b.add(wallX(Z0, Z1, 0, H, L0, -1, 1, 1), stone); b.add(wallX(Z0, Z1, 0, H, L1, 1, 1, 1), stone);
  b.add(quad(V(L1, H, Z0), V(L0, H, Z0), V(L0, H + 6, Z0 + 4), V(L1, H + 6, Z0 + 4), (L1 - L0) / 8, 1), slate);
  b.add(flat(L0, L1, Z0 + 4, Z1, H + 6, 1, 1), plain("roofTop", "#5f6b80"));
  b.add(boxGeo(V(L0, H - 0.6, Z0 - 0.4), V(L1, H, Z0)), plain("louvreCornice", "#f3e9d2"));
  for (const px of [-120, 120]) {
    const w = 26, ph = 24, z0 = Z0 - 3;
    for (let x = px - w / 2; x < px + w / 2; x += 8.666) b.add(wallZ(x, x + 8.666, 0, ph, z0, -1, 1, ph / 18), bay);
    b.add(wallX(z0, Z1, 0, ph, px - w / 2, -1, 3, 3), stone); b.add(wallX(z0, Z1, 0, ph, px + w / 2, 1, 3, 3), stone);
    b.add(boxGeo(V(px - w / 2 - 0.3, ph - 0.8, z0 - 0.5), V(px + w / 2 + 0.3, ph, z0)), plain("louvreCornice", "#f3e9d2"));
    // steep pavilion roof (truncated pyramid)
    const t = ph + 10, i0 = 6;
    b.add(quad(V(px + w / 2, ph, z0), V(px - w / 2, ph, z0), V(px - w / 2 + i0, t, z0 + i0), V(px + w / 2 - i0, t, z0 + i0), 3, 2), slate);
    b.add(quad(V(px - w / 2, ph, z0), V(px - w / 2, ph, Z1), V(px - w / 2 + i0, t, Z1 - i0), V(px - w / 2 + i0, t, z0 + i0), 3, 2), slate);
    b.add(quad(V(px + w / 2, ph, Z1), V(px + w / 2, ph, z0), V(px + w / 2 - i0, t, z0 + i0), V(px + w / 2 - i0, t, Z1 - i0), 3, 2), slate);
    b.add(flat(px - w / 2 + i0, px + w / 2 - i0, z0 + i0, Z1 - i0, t, 1, 1), plain("roofTop", "#5f6b80"));
  }
  // the rest of the city behind the Louvre (seen from the air)
  for (let x = -600; x < 600; x += 30) parisBlock(b, x + 15, LOUVRE_Z + 60, 28, 16 + ((x / 30) % 3) * 2, 20, Math.abs(x / 30), -1);
  // left bank: a row of apartment blocks facing the river, the Institut's dome at the end of the bridge
  for (let x = -600; x < 600; x += 24) if (Math.abs(x + 12 - 30) > 26) parisBlock(b, x + 12, QUAY_S - 14, 22, 17 + (Math.abs(x / 24) % 3) * 1.5, 18, Math.abs(x / 24) + 1, 1);
  const dome = lam("domeSlate", () => ({ color: "#6f7d92" })), drum = plain("drumStone", "#e9dcc0");
  b.add(new THREE.CylinderGeometry(9, 9, 10, 32, 1, true).translate(30, 22, QUAY_S - 30), drum);
  b.add(new THREE.SphereGeometry(9.4, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(30, 27, QUAY_S - 30), dome);
  b.add(new THREE.CylinderGeometry(1.4, 1.8, 4, 12).translate(30, 38, QUAY_S - 30), drum);
  b.add(boxGeo(V(6, 0, QUAY_S - 36), V(54, 17, QUAY_S - 14)), lam("institut", () => ({ map: facadeHD("institut", 48, 17, { wall: "#e9dcc0", shutter: "#5f6b80" }) })));
  // the Pont des Arts: iron footbridge on stone piers
  const iron = plain("bridgeIron", "#4a5160"), deck = plain("bridgeDeck", "#b48a5a");
  b.add(boxGeo(V(25, 1.0, QUAY_S - 1), V(35, 1.4, QUAY_N + 1), 0, true), deck);
  for (const sx of [25, 34.8]) b.add(boxGeo(V(sx, 1.4, QUAY_S - 1), V(sx + 0.2, 2.5, QUAY_N + 1)), iron);
  for (let k = 1; k < 8; k++) {
    const z = QUAY_S + (k * (QUAY_N - QUAY_S)) / 8;
    b.add(boxGeo(V(25.5, WATER_Y - 1, z - 1.2), V(34.5, -0.6, z + 1.2)), quay);
    for (const sx of [25.6, 34.2]) b.add(boxGeo(V(sx, -0.6, z - 0.15), V(sx + 0.2, 1.0, z + 0.15)), iron);
  }
  // quay lamps
  for (let lx = -200; lx <= 200; lx += 16) prop(b, kit, "lantern", lx, 0, QUAY_N + 1.8, 3.4);
  b.build(root);
  // the far Eiffel tower: hazy silhouette cards, unfogged, behind everything
  const et = new THREE.MeshBasicMaterial({ map: eiffelTex(), transparent: true, alphaTest: 0.3, fog: false, side: THREE.DoubleSide, depthWrite: false });
  for (const a of [0, Math.PI / 2]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(44, 132), et);
    m.position.set(-1150, 66 - 6, -140); m.rotation.y = a + 0.3; m.layers.set(NOINK); m.renderOrder = -0.4;
    root.add(m);
  }
};

// ---------------- the interiors ----------------
export type Interior = { gDoor: THREE.Group; cDoor: THREE.Group; knob: THREE.Mesh; trunkP: { g: THREE.Group; lid: THREE.Group }; trunkF: { g: THREE.Group; lid: THREE.Group } };
export const buildInteriors = (root: THREE.Object3D): Interior => {
  const b = new Batch(); // shells (no shadows)
  const p = new Batch(); // furniture and pictures (cast shadows)
  // ---- the Salon Carre ----
  const ceil = plain("galCeil", "#efe3c6");
  shell(b, { ...GAL, floor: lam("parquet", () => ({ map: parquetHD() })), floorTile: 2, wall: lam("damask", () => ({ map: damaskHD() })), wallTile: 2,
    dado: lam("dado", () => ({ map: dadoHD() })), dadoH: 1.1, frieze: lam("gilt", () => ({ map: giltHD() })), ceil: ceil }, { n: true });
  // north wall with the storeroom door opening (x DOOR_G .. +1.0, 0..2.2)
  const dx0 = DOOR_G[0], dx1 = dx0 + 1.0, z0 = GAL.z0, dm = lam("damask", () => ({ map: damaskHD() })), dd = lam("dado", () => ({ map: dadoHD() })), gl = lam("gilt", () => ({ map: giltHD() }));
  for (const [a, c] of [[GAL.x0, dx0], [dx1, GAL.x1]] as const) { b.add(wallZ(a, c, 0, 1.1, z0, 1, (c - a) / 2, 1), dd); b.add(wallZ(a, c, 1.1, GAL.h - 0.45, z0, 1, (c - a) / 2, (GAL.h - 1.55) / 2), dm); }
  b.add(wallZ(dx0, dx1, 2.2, GAL.h - 0.45, z0, 1, 0.5, (GAL.h - 2.65) / 2), dm);
  b.add(wallZ(GAL.x0, GAL.x1, GAL.h - 0.45, GAL.h, z0, 1, (GAL.x1 - GAL.x0) / 4, 1), gl);
  // door casing + the dark storeroom behind it
  const casing = plain("casing", "#5a3522");
  b.add(boxGeo(V(dx0 - 0.12, 0, z0), V(dx0, 2.32, z0 + 0.06)), casing); b.add(boxGeo(V(dx1, 0, z0), V(dx1 + 0.12, 2.32, z0 + 0.06)), casing);
  b.add(boxGeo(V(dx0 - 0.12, 2.2, z0), V(dx1 + 0.12, 2.36, z0 + 0.07)), casing);
  const dark = plain("closetDark", "#2a2026");
  b.add(wallZ(dx0, dx1, 0, 2.2, z0 - 1.3, 1), dark); b.add(wallX(z0 - 1.3, z0, 0, 2.2, dx0, 1), dark); b.add(wallX(z0 - 1.3, z0, 0, 2.2, dx1, -1), dark);
  b.add(flat(dx0, dx1, z0 - 1.3, z0, 0.005), dark); b.add(flat(dx0, dx1, z0 - 1.3, z0, 2.2, 1, 1, true), dark);
  // skylight: a glazed lantern over a ceiling opening
  const sk = basic("skylight", () => ({ map: skylightHD(), color: new THREE.Color(1.15, 1.15, 1.2) }));
  const ox0 = GX - 5, ox1 = GX + 5, oz0 = -4, oz1 = 4, H = GAL.h;
  b.add(flat(ox0, ox1, oz0, oz1, H + 1.6, 3, 2.5, true), sk);
  b.add(wallZ(ox0, ox1, H, H + 1.6, oz0, 1, 3, 0.5), ceil); b.add(wallZ(ox0, ox1, H, H + 1.6, oz1, -1, 3, 0.5), ceil);
  b.add(wallX(oz0, oz1, H, H + 1.6, ox0, 1, 3, 0.5), ceil); b.add(wallX(oz0, oz1, H, H + 1.6, ox1, -1, 3, 0.5), ceil);
  // the ceiling around the opening is already the shell's ceiling: cut it by laying the lantern's frame band
  b.add(boxGeo(V(ox0 - 0.3, H - 0.25, oz0 - 0.3), V(ox1 + 0.3, H, oz0)), gl); b.add(boxGeo(V(ox0 - 0.3, H - 0.25, oz1), V(ox1 + 0.3, H, oz1 + 0.3)), gl);
  // pictures, hung salon-style
  hangZ(b, GX - 4.3, 2.75, z0, 1, 3.2, 2.4, 2, 1); hangZ(b, GX + 5.6, 2.6, z0, 1, 2.6, 2.0, 0, 2);
  hangZ(b, GX, 5.7, z0, 1, 5.4, 3.4, 2, 3); hangZ(b, GX - 6.6, 6.1, z0, 1, 2.6, 2.0, 1, 4); hangZ(b, GX + 6.4, 6.1, z0, 1, 2.6, 2.0, 5, 5);
  hangZ(b, GX - 1.75, 1.95, z0, 1, 0.9, 1.15, 1, 6);
  hangZ(b, GX + 4.2, 6.3, z0, 1, 1.4, 1.8, 1, 13);
  hangX(b, -3.5, 2.6, GAL.x0, 1, 3.4, 2.4, 4, 7); hangX(b, 2.0, 2.4, GAL.x0, 1, 2.0, 1.6, 3, 8); hangX(b, 0, 5.8, GAL.x0, 1, 6.0, 3.6, 2, 9);
  hangX(b, 4.5, 2.5, GAL.x0, 1, 1.4, 1.8, 1, 14);
  hangX(b, -3.0, 2.6, GAL.x1, -1, 3.0, 2.2, 0, 10); hangX(b, 2.6, 2.5, GAL.x1, -1, 2.4, 1.9, 1, 11); hangX(b, 0, 5.9, GAL.x1, -1, 5.6, 3.4, 4, 12);
  hangX(b, -5.6, 2.2, GAL.x1, -1, 1.2, 1.5, 5, 15);
  hangZ(b, GX - 3, 2.6, GAL.z1, -1, 3.0, 2.2, 2, 16); hangZ(b, GX + 3, 2.6, GAL.z1, -1, 3.0, 2.2, 0, 17); hangZ(b, GX, 6, GAL.z1, -1, 6, 3.4, 4, 18);
  // the four iron hooks of the Mona Lisa (seen when she is gone) and her label
  const hookM = plain("hookIron", "#2a2830");
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const hx = MONA[0] + sx * 0.3, hy = MONA[1] + sy * 0.42;
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 10).rotateX(Math.PI / 2).translate(hx, hy, z0 + 0.05), hookM);
    b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.07, 10).translate(hx, hy + 0.03, z0 + 0.1), hookM);
  }
  b.add(wallZ(MONA[0] - 0.12, MONA[0] + 0.12, MONA[1] - 0.85, MONA[1] - 0.73, z0 + 0.005, 1), lam("label", () => ({ map: labelTex() })));
  // velvet ottoman in the middle
  const velvet = plain("velvet", "#7a3a3a"), legs = plain("benchLeg", "#3a2216");
  p.add(boxGeo(V(GX - 1.6, 0.3, 1.2), V(GX + 1.6, 0.5, 2.1)), velvet);
  for (const [x, z] of [[-1.5, 1.3], [1.5, 1.3], [-1.5, 2.0], [1.5, 2.0]]) p.add(boxGeo(V(GX + x - 0.05, 0, z - 0.05), V(GX + x + 0.05, 0.3, z + 0.05)), legs);
  // ---- the service stairwell ----
  const ls = lam("limestone", () => ({ map: limestoneHD() })), stepM = plain("stepStone", "#d9cdb2"), stepFace = plain("stepFace", "#b8aa8c");
  const xa = SX - 1.0, xb = SX + 1.0, top = 3.6;
  b.add(wallX(DOOR_Z, 4, STAIR_Y, top, xa, 1, 14.2 / 3, (top - STAIR_Y) / 3), ls);
  b.add(wallX(DOOR_Z, 4, STAIR_Y, top, xb, -1, 14.2 / 3, (top - STAIR_Y) / 3), ls);
  b.add(wallZ(xa, xb, 0, top, 4, -1, 0.7, 1.2), ls);
  b.add(flat(xa, xb, STEP0_Z, 4, 0, 1, 1), stepM);
  b.add(flat(xa, xb, DOOR_Z, 4, top, 1, 4, true), plain("stairCeil", "#e6dcc6"));
  for (let i = 0; i < NSTEP; i++) {
    const za = STEP0_Z - (i + 1) * STEP_RUN, zb = STEP0_Z - i * STEP_RUN, y = -(i + 1) * (-STAIR_Y / NSTEP), yp = -i * (-STAIR_Y / NSTEP);
    p.add(flat(xa, xb, za, zb, y, 1, 0.15), stepM);
    p.add(wallZ(xa, xb, y, yp, zb, -1, 1, 0.1), stepFace);
  }
  const zl = STEP0_Z - NSTEP * STEP_RUN;
  b.add(flat(xa, xb, DOOR_Z, zl, STAIR_Y, 1, 1), stepM);
  // the courtyard door wall with its opening (x SX-0.45 .. SX+0.65, 2.3 m), bright courtyard behind
  const dl = SX - 0.45, dr = SX + 0.65;
  b.add(wallZ(xa, dl, STAIR_Y, top, DOOR_Z, 1, 0.4, 2.7), ls); b.add(wallZ(dr, xb, STAIR_Y, top, DOOR_Z, 1, 0.2, 2.7), ls);
  b.add(wallZ(dl, dr, STAIR_Y + 2.3, top, DOOR_Z, 1, 0.4, 1.8), ls);
  const court = basic("court", () => ({ map: windowView("court"), color: new THREE.Color(1.25, 1.2, 1.1) }));
  b.add(wallZ(SX - 1.6, SX + 1.8, STAIR_Y - 0.2, STAIR_Y + 3.4, DOOR_Z - 0.8, 1), court);
  b.add(flat(SX - 1.6, SX + 1.8, DOOR_Z - 0.8, DOOR_Z, STAIR_Y, 1, 1), plain("courtStone", "#efe0bc"));
  b.add(boxGeo(V(dl - 0.12, STAIR_Y, DOOR_Z), V(dl, STAIR_Y + 2.42, DOOR_Z + 0.08)), casing); b.add(boxGeo(V(dr, STAIR_Y, DOOR_Z), V(dr + 0.12, STAIR_Y + 2.42, DOOR_Z + 0.08)), casing);
  b.add(boxGeo(V(dl - 0.12, STAIR_Y + 2.3, DOOR_Z), V(dr + 0.12, STAIR_Y + 2.46, DOOR_Z + 0.09)), casing);
  // a small high window lighting the stairs
  b.add(wallX(-3.5, -2.3, 1.2, 2.6, xa + 0.01, 1), basic("winParis", () => ({ map: windowView("paris") })));
  // iron handrail
  const rail = plain("rail", "#2e2a30");
  p.add(new THREE.CylinderGeometry(0.025, 0.025, Math.hypot(NSTEP * STEP_RUN, -STAIR_Y), 8).rotateX(-Math.atan2(-STAIR_Y, NSTEP * STEP_RUN) + Math.PI / 2).translate(xb - 0.08, STAIR_Y / 2 + 0.9, STEP0_Z - (NSTEP * STEP_RUN) / 2), rail);
  // ---- the police office ----
  shell(b, { x0: OX - 4, x1: OX + 4, z0: -4, z1: 4, h: 3.6, floor: lam("boardsO", () => ({ map: boardsHD("o") })), floorTile: 2, wall: lam("officeWall", () => ({ map: officeWallHD() })), wallTile: 2.4, ceil: plain("offCeil", "#e8e0cc") });
  const deskW = plain("deskWood", "#6a4026");
  p.add(boxGeo(V(DESK[0] - 0.9, 0.72, DESK[2] - 0.45), V(DESK[0] + 0.9, 0.78, DESK[2] + 0.45)), deskW);
  p.add(boxGeo(V(DESK[0] - 0.85, 0, DESK[2] - 0.4), V(DESK[0] - 0.35, 0.72, DESK[2] + 0.4)), deskW);
  p.add(boxGeo(V(DESK[0] + 0.35, 0, DESK[2] - 0.4), V(DESK[0] + 0.85, 0.72, DESK[2] + 0.4)), deskW);
  p.add(boxGeo(V(DESK[0] - 0.2, 0.78, DESK[2] - 0.1), V(DESK[0] + 0.3, 0.8, DESK[2] + 0.25)), plain("paper", "#f4efe2"));
  p.add(boxGeo(V(OX + 2.6, 0, -3.9), V(OX + 3.6, 1.9, -3.3)), plain("cabinet", "#5a5048"));
  b.add(wallZ(OX - 2.4, OX - 1.0, 1.1, 2.9, -3.99, 1), basic("winParisO", () => ({ map: windowView("paris") })));
  b.add(wallZ(OX + 0.6, OX + 1.4, 1.4, 2.4, -3.98, 1), lam("wanted", () => ({ map: paintingTex(1, 256, 320, 21) })));
  // ---- Peruggia's room in Paris ----
  shell(b, { x0: PX - 2, x1: PX + 2, z0: -2, z1: 2, h: 3.0, floor: lam("boardsP", () => ({ map: boardsHD("p", "#7a5236") })), floorTile: 2,
    wall: lam("wpP", () => ({ map: wallpaperHD("p", "#d8c8a0", "rgba(150,120,80,0.25)") })), wallTile: 1.5, ceil: plain("pCeil", "#e4d8bc") });
  p.add(boxGeo(V(PX - 1.95, 0, -1.9), V(PX - 1.0, 0.45, 0.2)), plain("bedFrame", "#5a3a22"));
  p.add(boxGeo(V(PX - 1.92, 0.45, -1.87), V(PX - 1.03, 0.6, 0.17)), plain("mattress", "#eae2d0"));
  p.add(boxGeo(V(PX - 1.9, 0.6, -1.85), V(PX - 1.05, 0.72, -1.45)), plain("pillow", "#f6f2e8"));
  p.add(boxGeo(V(PX - 1.92, 0.6, -1.2), V(PX - 1.03, 0.66, 0.15)), plain("blanket", "#7a4a5a"));
  b.add(wallZ(PX + 0.5, PX + 1.5, 1.0, 2.5, -1.99, 1), basic("winParisP", () => ({ map: windowView("paris") })));
  p.add(boxGeo(V(PX + 1.3, 0, 0.6), V(PX + 1.9, 0.72, 1.6)), deskW);
  // ---- the hotel room in Florence ----
  shell(b, { x0: FX - 3, x1: FX + 3, z0: -3, z1: 3, h: 3.6, floor: lam("tileF", () => ({ map: boardsHD("f", "#b8643c") })), floorTile: 1.2,
    wall: lam("wpF", () => ({ map: wallpaperHD("f", "#e3b98a", "rgba(200,140,90,0.3)", false) })), wallTile: 2, ceil: plain("fCeil", "#f0e2c8") });
  b.add(wallZ(FX + 0.6, FX + 1.8, 1.0, 2.8, -2.99, 1), basic("winFlo", () => ({ map: windowView("florence") })));
  p.add(boxGeo(V(FX + 1.9, 0, -2.9), V(FX + 2.9, 0.8, -2.2)), deskW);
  p.add(boxGeo(V(FX - 2.9, 0, -2.9), V(FX - 1.6, 0.5, -0.6)), plain("bedFrameF", "#6a4026"));
  p.add(boxGeo(V(FX - 2.85, 0.5, -2.85), V(FX - 1.65, 0.65, -0.65)), plain("mattressF", "#efe6d2"));
  b.build(root, false);
  p.build(root);
  // ---- moving parts ----
  const gDoor = makeDoor("store", "#6b4029"); gDoor.position.set(DOOR_G[0], 0, z0 + 0.03); root.add(gDoor);
  const cDoor = makeDoor("court", "#4f5f6a", 1.1, 2.3); cDoor.position.set(dl, STAIR_Y, DOOR_Z + 0.04); root.add(cDoor);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), plain("knobBrass", "#d8b45a"));
  knob.castShadow = true; root.add(knob);
  const trunkP = makeTrunk(); trunkP.g.position.set(...TRUNK_P); root.add(trunkP.g);
  const trunkF = makeTrunk(); trunkF.g.position.set(...TRUNK_F); root.add(trunkF.g);
  return { gDoor, cDoor, knob, trunkP, trunkF };
};
