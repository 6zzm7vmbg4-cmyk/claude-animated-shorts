// Painted textures for the Mona Lisa short: the Louvre's river facade, slate roofs, parquet, the Salon Carre's red
// walls, the paintings on them (our own simple "old master" pastiches), the Mona Lisa herself as a cartoon, window
// views, doors, the stairwell stone and the far Eiffel tower silhouette. All drawn on canvases (cached by key).
import { ctex, jit } from "./paint";

type G = CanvasRenderingContext2D;
const INK = "#241726";
const TAU = Math.PI * 2;
const rr = (g: G, x: number, y: number, w: number, h: number, k: number) => {
  g.beginPath(); g.moveTo(x + k, y); g.arcTo(x + w, y, x + w, y + h, k); g.arcTo(x + w, y + h, x, y + h, k); g.arcTo(x, y + h, x, y, k); g.arcTo(x, y, x + w, y, k); g.closePath();
};
const ell = (g: G, x: number, y: number, rx: number, ry: number, fill: string, lw = 0, rot = 0) => {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fillStyle = fill; g.fill();
  if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); }
};
const poly = (g: G, pts: number[][], fill: string | null, lw = 0, col = INK) => {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (lw) { g.lineWidth = lw; g.strokeStyle = col; g.lineJoin = "round"; g.stroke(); }
};

// ---------------- floors and walls ----------------
/** herringbone-ish oak parquet (Versailles-style blocks), 2 m per tile */
export const parquetHD = () => ctex("parquetHD", 1024, 1024, (g, r) => {
  g.fillStyle = "#a8743f"; g.fillRect(0, 0, 1024, 1024);
  const n = 8, s = 1024 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = i * s, y = j * s;
    for (let k = 0; k < 4; k++) {
      g.fillStyle = jit(r, (i + j) % 2 ? "#b27c45" : "#9e6a38", 0.08, 3, 0.1);
      if ((i + j) % 2) g.fillRect(x + 2, y + k * (s / 4) + 2, s - 4, s / 4 - 4);
      else g.fillRect(x + k * (s / 4) + 2, y + 2, s / 4 - 4, s - 4);
    }
    g.strokeStyle = "rgba(60,35,18,0.85)"; g.lineWidth = 3; g.strokeRect(x + 1, y + 1, s - 2, s - 2);
  }
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,230,190,${0.04 + r() * 0.05})`; g.fillRect(r() * 1024, r() * 1024, 60 + r() * 200, 3 + r() * 5); }
});
/** deep red damask wall fabric of the gallery (tile 2 m) */
export const damaskHD = () => ctex("damaskHD", 512, 512, (g, r) => {
  g.fillStyle = "#8e2f2c"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * 128 + (j % 2) * 64, y = j * 128;
    g.fillStyle = "rgba(120,30,30,0.55)";
    g.beginPath(); g.ellipse(x + 64, y + 64, 26, 44, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(x + 64, y + 64, 44, 18, 0, 0, TAU); g.fill();
    g.fillStyle = "rgba(170,60,52,0.35)"; g.beginPath(); g.ellipse(x + 64, y + 64, 9, 9, 0, 0, TAU); g.fill();
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.03})`; g.fillRect(r() * 512, 0, 3 + r() * 8, 512); }
});
/** dark wooden dado panels (tile 2 m wide x 1.1 m high) */
export const dadoHD = () => ctex("dadoHD", 512, 280, (g) => {
  g.fillStyle = "#5a3522"; g.fillRect(0, 0, 512, 280);
  for (const x of [16, 272]) { g.fillStyle = "#6b4029"; g.fillRect(x, 40, 224, 200); g.strokeStyle = "#2f1a10"; g.lineWidth = 6; g.strokeRect(x, 40, 224, 200); g.strokeStyle = "rgba(255,220,170,0.25)"; g.lineWidth = 3; g.strokeRect(x + 8, 48, 208, 184); }
  g.fillStyle = "#3a2216"; g.fillRect(0, 0, 512, 16); g.fillRect(0, 264, 512, 16);
});
/** gilded cornice strip */
export const giltHD = () => ctex("giltHD", 512, 128, (g) => {
  g.fillStyle = "#c9a14c"; g.fillRect(0, 0, 512, 128);
  g.fillStyle = "#e3c06a"; g.fillRect(0, 20, 512, 18); g.fillStyle = "#9a7330"; g.fillRect(0, 70, 512, 14); g.fillRect(0, 108, 512, 20);
  for (let x = 8; x < 512; x += 32) { g.fillStyle = "#a8803a"; g.beginPath(); g.ellipse(x, 56, 9, 7, 0, 0, TAU); g.fill(); g.fillStyle = "#f0d58a"; g.beginPath(); g.ellipse(x - 2, 54, 3, 2, 0, 0, TAU); g.fill(); }
});
/** skylight glass panes (bright, with iron glazing bars) */
export const skylightHD = () => ctex("skylightHD", 512, 512, (g) => {
  const gr = g.createLinearGradient(0, 0, 512, 512); gr.addColorStop(0, "#f4f8ff"); gr.addColorStop(1, "#cfe0f6");
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = "#4a4e5a"; g.lineWidth = 10;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
});
/** stairwell / courtyard dressed stone (warm limestone courses) */
export const limestoneHD = () => ctex("limestoneHD", 1024, 1024, (g, r) => {
  g.fillStyle = "#cdbf9f"; g.fillRect(0, 0, 1024, 1024);
  const ch = 128;
  for (let row = 0; row < 8; row++) {
    let x = row % 2 ? -110 : 0;
    while (x < 1024) {
      const w = 180 + r() * 120;
      g.fillStyle = jit(r, "#d6c9aa", 0.06, 4, 0.12); g.fillRect(x + 3, row * ch + 3, w - 6, ch - 6);
      g.fillStyle = "rgba(255,255,255,0.07)"; g.fillRect(x + 3, row * ch + 3, w - 6, 10);
      x += w;
    }
    g.fillStyle = "#8f8068"; g.fillRect(0, row * ch - 2, 1024, 5);
  }
});
/** plain plaster with a faint stripe wallpaper (cheap room in Paris) */
export const wallpaperHD = (key: string, base: string, stripe: string, flowers = true) => ctex("wp" + key, 512, 512, (g, r) => {
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 64) { g.fillStyle = stripe; g.fillRect(x, 0, 18, 512); }
  if (flowers) for (let x = 40; x < 512; x += 64) for (let y = 30; y < 512; y += 90) {
    g.fillStyle = "rgba(160,70,60,0.35)"; g.beginPath(); g.arc(x + ((y / 90) % 2) * 8, y, 7, 0, TAU); g.fill();
    g.fillStyle = "rgba(70,110,70,0.35)"; g.beginPath(); g.ellipse(x + 10, y + 10, 8, 3, 0.6, 0, TAU); g.fill();
  }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(90,60,30,${0.02 + r() * 0.04})`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 20 + r() * 60, 10 + r() * 40, 0, 0, TAU); g.fill(); }
});
/** worn floorboards */
export const boardsHD = (key: string, base = "#8a5f3c") => ctex("boards" + key, 512, 512, (g, r) => {
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) { g.fillStyle = jit(r, base, 0.1, 3, 0.1); g.fillRect(i * 64 + 2, 0, 60, 512); g.fillStyle = "#3a2414"; g.fillRect(i * 64, 0, 3, 512); const y = r() * 512; g.fillRect(i * 64, y, 64, 3); }
});
/** green-grey painted office wall with a dark dado band */
export const officeWallHD = () => ctex("officeWall", 512, 512, (g) => {
  g.fillStyle = "#9aa889"; g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#5e6a52"; g.fillRect(0, 380, 512, 132); g.fillStyle = "#3e4636"; g.fillRect(0, 372, 512, 10);
});

// ---------------- doors and windows ----------------
/** panelled door (w x h px ~ 1 x 2.2 m) */
export const doorHD = (key: string, col: string, knob = true) => ctex("door" + key, 256, 560, (g) => {
  g.fillStyle = col; g.fillRect(0, 0, 256, 560);
  g.strokeStyle = INK; g.lineWidth = 8; g.strokeRect(4, 4, 248, 552);
  for (const [y, h] of [[40, 210], [300, 220]]) { g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(36, y, 184, h); g.strokeStyle = "rgba(36,23,38,0.8)"; g.lineWidth = 5; g.strokeRect(36, y, 184, h); g.strokeStyle = "rgba(255,255,255,0.18)"; g.lineWidth = 3; g.strokeRect(44, y + 8, 168, h - 16); }
  if (knob) { g.fillStyle = "#d8b45a"; g.beginPath(); g.arc(214, 290, 13, 0, TAU); g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke(); }
});
/** a window looking out: sky, and a painted view (Paris rooftops / Florence's dome / bright courtyard) */
export const windowView = (kind: "paris" | "florence" | "court") => ctex("win" + kind, 512, 768, (g) => {
  const sky = g.createLinearGradient(0, 0, 0, 768);
  sky.addColorStop(0, kind === "court" ? "#fff8e4" : "#79a9e6"); sky.addColorStop(1, kind === "court" ? "#ffe6b0" : "#cfe2f6");
  g.fillStyle = sky; g.fillRect(0, 0, 512, 768);
  if (kind === "paris") {
    for (let i = 0; i < 7; i++) { const x = i * 80 - 20, h = 300 + (i % 3) * 60; g.fillStyle = ["#e9dcc0", "#ded0b0", "#f0e4cc"][i % 3]; g.fillRect(x, 768 - h, 82, h); g.fillStyle = "#6f7a8c"; g.fillRect(x - 4, 768 - h - 50, 90, 54); g.fillStyle = "#c9774f"; g.fillRect(x + 50, 768 - h - 90, 16, 44); for (let k = 0; k < 4; k++) { g.fillStyle = "#3a4458"; g.fillRect(x + 12, 768 - h + 30 + k * 70, 18, 36); g.fillRect(x + 48, 768 - h + 30 + k * 70, 18, 36); } }
  } else if (kind === "florence") {
    g.fillStyle = "#e8b48a"; g.fillRect(0, 560, 512, 208);
    g.fillStyle = "#c8613f"; g.beginPath(); g.ellipse(260, 470, 130, 150, 0, Math.PI, TAU); g.fill(); g.fillRect(130, 470, 260, 100);
    g.strokeStyle = "#f4ead6"; g.lineWidth = 8; for (const dx of [-80, 0, 80]) { g.beginPath(); g.moveTo(260 + dx * 1.2, 470); g.quadraticCurveTo(260 + dx * 0.6, 340, 260, 320); g.stroke(); }
    g.fillStyle = "#f4ead6"; g.fillRect(245, 285, 30, 40); g.fillStyle = "#f4ead6"; g.fillRect(120, 560, 280, 30);
    g.fillStyle = "#3f6a3a"; for (const x of [40, 470]) { g.beginPath(); g.ellipse(x, 560, 22, 120, 0, 0, TAU); g.fill(); }
  } else {
    g.fillStyle = "#e9d6a8"; g.fillRect(0, 430, 512, 338); g.fillStyle = "#f6ead0"; for (let x = 0; x < 512; x += 128) g.fillRect(x + 20, 460, 70, 140);
  }
  g.strokeStyle = "#f2efe6"; g.lineWidth = 22; g.strokeRect(11, 11, 490, 746); g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 768); g.moveTo(0, 384); g.lineTo(512, 384); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(3, 3, 506, 762);
});

// ---------------- the Louvre outside ----------------
/** one 8 m bay of the river facade: rusticated ground floor with arches, tall arched windows between pilasters */
export const louvreBayHD = () => ctex("louvreBay", 512, 1152, (g, r) => {
  const H = 1152, m = H / 18; // 18 m wall
  g.fillStyle = "#e6d8b8"; g.fillRect(0, 0, 512, H);
  // rustication on the ground floor (0-6 m)
  for (let row = 0; row < 8; row++) { const y = H - (row + 1) * (6 * m) / 8; g.fillStyle = "#a8987a"; g.fillRect(0, y - 2, 512, 4); }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,100,70,${0.03 + r() * 0.04})`; g.beginPath(); g.ellipse(r() * 512, r() * H, 30 + r() * 80, 10 + r() * 30, 0, 0, TAU); g.fill(); }
  // ground floor arch (dark)
  const ax = 256, aw = 150, ay = H - 6 * m;
  g.fillStyle = "#4a4652"; g.beginPath(); g.moveTo(ax - aw / 2, H); g.lineTo(ax - aw / 2, ay + 1.2 * m); g.arc(ax, ay + 1.2 * m, aw / 2, Math.PI, TAU); g.lineTo(ax + aw / 2, H); g.fill();
  g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
  // string course
  g.fillStyle = "#f2e6c8"; g.fillRect(0, ay - 26, 512, 26); g.fillStyle = "#8f8068"; g.fillRect(0, ay - 4, 512, 6);
  // pilasters
  for (const x of [0, 470]) { g.fillStyle = "#efe2c4"; g.fillRect(x, 2 * m, 42, ay - 2 * m - 26); g.fillStyle = "rgba(120,100,70,0.35)"; g.fillRect(x + 34, 2 * m, 8, ay - 2 * m - 26); }
  // tall arched window (6-15 m)
  const wx = 256, ww = 170, wy0 = ay - 40, wy1 = 3.2 * m;
  g.fillStyle = "#f2e6c8"; g.beginPath(); g.moveTo(wx - ww / 2 - 22, wy0 + 10); g.lineTo(wx - ww / 2 - 22, wy1); g.arc(wx, wy1, ww / 2 + 22, Math.PI, TAU); g.lineTo(wx + ww / 2 + 22, wy0 + 10); g.fill();
  const glass = g.createLinearGradient(0, wy1 - ww / 2, 0, wy0); glass.addColorStop(0, "#5b6f92"); glass.addColorStop(1, "#3a4766");
  g.fillStyle = glass; g.beginPath(); g.moveTo(wx - ww / 2, wy0); g.lineTo(wx - ww / 2, wy1); g.arc(wx, wy1, ww / 2, Math.PI, TAU); g.lineTo(wx + ww / 2, wy0); g.closePath(); g.fill();
  g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
  g.strokeStyle = "#e9e2d0"; g.lineWidth = 6; g.beginPath(); g.moveTo(wx, wy0); g.lineTo(wx, wy1 - ww / 2); for (let k = 1; k < 6; k++) { const y = wy1 + ((wy0 - wy1) * k) / 6; g.moveTo(wx - ww / 2, y); g.lineTo(wx + ww / 2, y); } g.stroke();
  g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(wx - ww / 2 + 10, wy1, 18, wy0 - wy1 - 10);
  // keystone + cornice
  g.fillStyle = "#f6ecd2"; poly(g, [[wx - 18, wy1 - ww / 2 - 26], [wx + 18, wy1 - ww / 2 - 26], [wx + 12, wy1 - ww / 2 + 6], [wx - 12, wy1 - ww / 2 + 6]], "#f6ecd2", 4);
  g.fillStyle = "#f2e6c8"; g.fillRect(0, 0, 512, 2 * m - 30); g.fillStyle = "#8f8068"; g.fillRect(0, 2 * m - 34, 512, 8); g.fillRect(0, 26, 512, 6);
  for (let x = 10; x < 512; x += 40) { g.fillStyle = "#c9b88f"; g.fillRect(x, 40, 22, 30); }
});
/** a mansard / dormer roof band: grey-blue slate with oeil-de-boeuf windows (8 m wide x 6 m high) */
export const mansardHD = () => ctex("mansardHD", 512, 384, (g, r) => {
  g.fillStyle = "#6f7d92"; g.fillRect(0, 0, 512, 384);
  for (let row = 0; row < 16; row++) for (let i = 0; i < 18; i++) { g.fillStyle = jit(r, "#71809a", 0.07, 3, 0.1); g.fillRect(i * 30 + (row % 2) * 15 - 15, row * 24, 28, 22); }
  g.fillStyle = "#efe2c4"; g.beginPath(); g.arc(256, 230, 56, 0, TAU); g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
  g.fillStyle = "#3a4766"; g.beginPath(); g.arc(256, 230, 36, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = "#b9a46e"; g.fillRect(0, 0, 512, 10);
});
/** the far Eiffel tower: a hazy painted silhouette on a card (alpha) */
export const eiffelTex = () => ctex("eiffel", 256, 768, (g) => {
  g.clearRect(0, 0, 256, 768);
  const c = "#8e93ae";
  g.fillStyle = c;
  const leg = (s: number) => { g.beginPath(); g.moveTo(128 + s * 120, 768); g.quadraticCurveTo(128 + s * 50, 420, 128 + s * 8, 60); g.lineTo(128 + s * 2, 60); g.quadraticCurveTo(128 + s * 30, 430, 128 + s * 80, 768); g.closePath(); g.fill(); };
  leg(-1); leg(1);
  g.fillRect(40, 560, 176, 18); g.fillRect(78, 380, 100, 14); g.fillRect(118, 160, 20, 10); g.fillRect(124, 0, 8, 60);
  g.beginPath(); g.moveTo(60, 768); g.quadraticCurveTo(128, 600, 196, 768); g.lineTo(186, 768); g.quadraticCurveTo(128, 625, 70, 768); g.closePath(); g.fill();
});

// ---------------- paintings ----------------
const FR = 34; // frame width in px on a 512-wide canvas
/** a gilt frame around the picture area */
const frame = (g: G, w: number, h: number, f = FR) => {
  g.fillStyle = "#c9a14c"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#e6c46e"; g.fillRect(6, 6, w - 12, 8); g.fillRect(6, 6, 8, h - 12);
  g.fillStyle = "#8a6528"; g.fillRect(f - 8, f - 8, w - 2 * f + 16, h - 2 * f + 16);
  g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); g.strokeRect(f - 2, f - 2, w - 2 * f + 4, h - 2 * f + 4);
  for (let x = f; x < w - f; x += 26) { g.fillStyle = "#a8803a"; g.beginPath(); g.arc(x, f / 2, 5, 0, TAU); g.arc(x, h - f / 2, 5, 0, TAU); g.fill(); }
};
const skyBand = (g: G, x: number, y: number, w: number, h: number, top: string, bot: string) => {
  const s = g.createLinearGradient(0, y, 0, y + h); s.addColorStop(0, top); s.addColorStop(1, bot); g.fillStyle = s; g.fillRect(x, y, w, h);
};
const figure = (g: G, x: number, y: number, s: number, robe: string, skin = "#f1c9a0") => {
  poly(g, [[x - 18 * s, y], [x + 18 * s, y], [x + 11 * s, y - 70 * s], [x - 11 * s, y - 70 * s]], robe, 3);
  ell(g, x, y - 82 * s, 11 * s, 13 * s, skin, 3);
};
/** a family of old-master pastiches: 0 landscape, 1 portrait, 2 battle/history crowd, 3 still life, 4 seascape, 5 saint */
export const paintingTex = (kind: number, w = 512, h = 384, seed = 0) => ctex(`ptg${kind}_${w}_${h}_${seed}`, w, h, (g, r) => {
  frame(g, w, h);
  const x0 = FR, y0 = FR, iw = w - 2 * FR, ih = h - 2 * FR;
  g.save(); g.beginPath(); g.rect(x0, y0, iw, ih); g.clip();
  if (kind === 0 || kind === 4) {
    skyBand(g, x0, y0, iw, ih * 0.65, kind === 4 ? "#6f8fb0" : "#8fb0c8", "#f0d9a8");
    if (kind === 0) {
      g.fillStyle = "#6f7f4a"; g.beginPath(); g.moveTo(x0, y0 + ih * 0.6); for (let i = 0; i <= 8; i++) g.lineTo(x0 + (iw * i) / 8, y0 + ih * (0.55 + 0.1 * Math.sin(i + seed))); g.lineTo(x0 + iw, y0 + ih); g.lineTo(x0, y0 + ih); g.fill();
      g.fillStyle = "#4e5f33"; g.fillRect(x0, y0 + ih * 0.8, iw, ih * 0.2);
      g.fillStyle = "#3f5a2e"; ell(g, x0 + iw * (0.25 + 0.4 * r()), y0 + ih * 0.42, iw * 0.12, ih * 0.2, "#3f5a2e"); g.fillStyle = "#5a3a22"; g.fillRect(x0 + iw * 0.3, y0 + ih * 0.5, 8, ih * 0.25);
    } else {
      g.fillStyle = "#3f5f7a"; g.fillRect(x0, y0 + ih * 0.62, iw, ih * 0.38);
      g.strokeStyle = "rgba(255,255,255,0.4)"; g.lineWidth = 3; for (let i = 0; i < 12; i++) { const yy = y0 + ih * (0.66 + r() * 0.3); g.beginPath(); g.moveTo(x0 + r() * iw, yy); g.lineTo(x0 + r() * iw, yy); g.stroke(); }
      poly(g, [[x0 + iw * 0.4, y0 + ih * 0.66], [x0 + iw * 0.64, y0 + ih * 0.66], [x0 + iw * 0.6, y0 + ih * 0.74], [x0 + iw * 0.44, y0 + ih * 0.74]], "#5a3a22", 3);
      poly(g, [[x0 + iw * 0.5, y0 + ih * 0.66], [x0 + iw * 0.5, y0 + ih * 0.2], [x0 + iw * 0.64, y0 + ih * 0.6]], "#f2ead6", 3);
    }
  } else if (kind === 1 || kind === 5) {
    g.fillStyle = kind === 5 ? "#3a3022" : "#2e2a24"; g.fillRect(x0, y0, iw, ih);
    if (kind === 5) { g.fillStyle = "rgba(240,200,90,0.5)"; g.beginPath(); g.arc(x0 + iw / 2, y0 + ih * 0.3, iw * 0.2, 0, TAU); g.fill(); }
    const robe = ["#7a2a2a", "#2f3f6a", "#4a2a4a", "#2a2420"][seed % 4];
    poly(g, [[x0 + iw * 0.15, y0 + ih], [x0 + iw * 0.85, y0 + ih], [x0 + iw * 0.7, y0 + ih * 0.58], [x0 + iw * 0.3, y0 + ih * 0.58]], robe, 4);
    ell(g, x0 + iw / 2, y0 + ih * 0.36, iw * 0.15, ih * 0.17, "#efc59c", 4);
    g.fillStyle = INK; g.beginPath(); g.arc(x0 + iw * 0.46, y0 + ih * 0.35, 3, 0, TAU); g.arc(x0 + iw * 0.54, y0 + ih * 0.35, 3, 0, TAU); g.fill();
    g.fillStyle = seed % 2 ? "#2a1a12" : "#c8c0b0"; g.beginPath(); g.ellipse(x0 + iw / 2, y0 + ih * 0.24, iw * 0.16, ih * 0.08, 0, Math.PI, TAU); g.fill();
    if (seed % 3 === 0) { g.fillStyle = "#f4efe2"; g.beginPath(); g.ellipse(x0 + iw / 2, y0 + ih * 0.56, iw * 0.16, ih * 0.04, 0, 0, TAU); g.fill(); }
  } else if (kind === 2) {
    skyBand(g, x0, y0, iw, ih, "#9a8a6a", "#e8c890");
    g.fillStyle = "#6a5a3a"; g.fillRect(x0, y0 + ih * 0.72, iw, ih * 0.28);
    const robes = ["#8a2a22", "#2a4a7a", "#d8c8a0", "#4a6a3a", "#6a3a6a", "#c86a2a"];
    for (let i = 0; i < 9; i++) figure(g, x0 + iw * (0.08 + 0.105 * i + 0.03 * r()), y0 + ih * (0.86 + 0.06 * r()), (ih / 220) * (0.8 + 0.4 * r()), robes[(i + seed) % 6]);
    g.fillStyle = "rgba(255,240,200,0.35)"; g.beginPath(); g.arc(x0 + iw * 0.7, y0 + ih * 0.25, iw * 0.08, 0, TAU); g.fill();
  } else {
    g.fillStyle = "#3a2e22"; g.fillRect(x0, y0, iw, ih);
    g.fillStyle = "#6a4a2a"; g.fillRect(x0, y0 + ih * 0.7, iw, ih * 0.3);
    ell(g, x0 + iw * 0.4, y0 + ih * 0.62, iw * 0.12, ih * 0.12, "#c8402a", 3);
    ell(g, x0 + iw * 0.58, y0 + ih * 0.64, iw * 0.09, ih * 0.1, "#e0b040", 3);
    poly(g, [[x0 + iw * 0.25, y0 + ih * 0.72], [x0 + iw * 0.3, y0 + ih * 0.35], [x0 + iw * 0.36, y0 + ih * 0.72]], "#9ab0b8", 3);
  }
  // varnish glaze + age
  const v = g.createRadialGradient(x0 + iw / 2, y0 + ih / 2, iw * 0.2, x0 + iw / 2, y0 + ih / 2, iw * 0.75);
  v.addColorStop(0, "rgba(255,220,140,0.05)"); v.addColorStop(1, "rgba(60,40,10,0.35)"); g.fillStyle = v; g.fillRect(x0, y0, iw, ih);
  g.restore();
});

/** the Mona Lisa as a cartoon (our own drawing of the public-domain portrait): panel 530 x 770 px, no frame */
export const monaTex = () => ctex("monaHD", 1060, 1540, (g) => {
  const W = 1060, H = 1540;
  g.save(); g.scale(2, 2);
  const w = 530, h = 770;
  // sfumato landscape: hazy blue-green sky and distant crags, winding road, bridge on the right
  skyBand(g, 0, 0, w, 360, "#a9bfae", "#d6d8b0");
  g.fillStyle = "#8fa898"; poly(g, [[0, 250], [60, 200], [110, 230], [150, 180], [190, 240], [190, 330], [0, 330]], "#8fa898");
  poly(g, [[340, 240], [380, 190], [430, 220], [480, 170], [530, 210], [530, 330], [340, 330]], "#8fa898");
  poly(g, [[0, 330], [190, 300], [190, 420], [0, 440]], "#8a8a5a"); poly(g, [[340, 300], [530, 320], [530, 440], [340, 420]], "#8a8a5a");
  g.strokeStyle = "#c8b078"; g.lineWidth = 8; g.beginPath(); g.moveTo(30, 420); g.quadraticCurveTo(90, 360, 60, 330); g.quadraticCurveTo(40, 300, 110, 280); g.stroke();
  g.strokeStyle = "#7a6a4a"; g.lineWidth = 6; g.beginPath(); g.arc(470, 360, 30, Math.PI, TAU); g.stroke();
  // shoulders / dark dress, folded hands
  const dress = "#3a3324";
  poly(g, [[40, 770], [490, 770], [470, 560], [400, 470], [330, 440], [200, 440], [130, 470], [60, 560]], dress, 5);
  g.fillStyle = "#c79a5a"; g.beginPath(); g.moveTo(190, 450); g.quadraticCurveTo(265, 530, 340, 450); g.lineTo(330, 445); g.quadraticCurveTo(265, 510, 200, 445); g.fill(); // neckline trim
  ell(g, 265, 470, 64, 30, "#e7c08e", 0); // decolletage
  poly(g, [[150, 690], [250, 640], [330, 650], [400, 690], [360, 730], [250, 720], [170, 730]], "#e7c08e", 5); // hands
  g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); for (const x of [270, 295, 320]) { g.moveTo(x, 655); g.lineTo(x - 10, 690); } g.stroke();
  poly(g, [[110, 600], [190, 560], [230, 650], [150, 700]], "#7a5a30", 4); // sleeve
  poly(g, [[420, 600], [350, 560], [320, 650], [400, 700]], "#7a5a30", 4);
  // hair: dark, centre-parted, falling to the shoulders, a thin veil
  poly(g, [[180, 160], [265, 110], [350, 160], [380, 300], [370, 450], [330, 440], [330, 260], [200, 260], [200, 440], [160, 450], [150, 300]], "#2e2216", 5);
  // face
  ell(g, 265, 270, 76, 98, "#ecc592", 5);
  g.strokeStyle = "rgba(60,40,20,0.35)"; g.lineWidth = 3; g.beginPath(); g.moveTo(190, 205); g.quadraticCurveTo(265, 165, 340, 205); g.stroke(); // veil edge
  g.fillStyle = "#2e2216"; g.beginPath(); g.moveTo(195, 230); g.quadraticCurveTo(265, 160, 335, 230); g.quadraticCurveTo(265, 195, 195, 230); g.fill(); // hairline
  // eyes (looking at us), no brows, the famous half smile
  for (const x of [235, 297]) { ell(g, x, 262, 15, 8, "#f6eedc", 3); ell(g, x + 2, 262, 6, 6, "#3a2414", 0); }
  g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(266, 270); g.quadraticCurveTo(258, 300, 270, 310); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(240, 334); g.quadraticCurveTo(266, 346, 296, 330); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.moveTo(296, 330); g.lineTo(302, 326); g.moveTo(240, 334); g.lineTo(235, 331); g.stroke();
  // varnish: warm yellowed glaze and dark edges
  const v = g.createRadialGradient(w / 2, h * 0.4, w * 0.2, w / 2, h / 2, w * 0.85);
  v.addColorStop(0, "rgba(230,190,90,0.08)"); v.addColorStop(1, "rgba(50,40,10,0.45)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
  g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  g.restore();
  void W; void H;
});
/** back of the poplar panel: pale wood with grain and old labels */
export const panelBackTex = () => ctex("panelBack", 530, 770, (g, r) => {
  g.fillStyle = "#c9a46c"; g.fillRect(0, 0, 530, 770);
  for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(110,70,30,${0.15 + r() * 0.2})`; g.lineWidth = 2 + r() * 3; const x = r() * 530; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 20 * (r() - 0.5), 250, x + 20 * (r() - 0.5), 500, x + 10 * (r() - 0.5), 770); g.stroke(); }
  g.fillStyle = "#efe6cc"; g.fillRect(150, 300, 150, 90); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(150, 300, 150, 90);
  g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(3, 3, 524, 764);
});
/** the carved walnut frame of the Mona Lisa (the picture area is cut out by alpha) */
export const monaFrameTex = () => ctex("monaFrame", 400, 520, (g) => {
  g.fillStyle = "#6a4426"; g.fillRect(0, 0, 400, 520);
  g.fillStyle = "#8a5a34"; g.fillRect(14, 14, 372, 492);
  g.fillStyle = "#c9a14c"; g.fillRect(44, 44, 312, 432);
  g.clearRect(58, 58, 284, 404);
  g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(3, 3, 394, 514); g.strokeRect(58, 58, 284, 404);
  for (let x = 30; x < 380; x += 24) { g.fillStyle = "#5a3a20"; g.beginPath(); g.arc(x, 28, 5, 0, TAU); g.arc(x, 492, 5, 0, TAU); g.fill(); }
});
/** a museum label card */
export const labelTex = () => ctex("label", 256, 128, (g) => {
  g.fillStyle = "#f2ead6"; g.fillRect(0, 0, 256, 128); g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(3, 3, 250, 122);
  g.fillStyle = "#4a3e3a"; for (let i = 0; i < 4; i++) g.fillRect(24, 26 + i * 22, 200 - i * 30, 8);
});
void rr;
