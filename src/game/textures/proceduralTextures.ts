import * as THREE from 'three';
import { FighterAppearance } from '../types';

function configureColorTex(canvas: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

function configureLinearTex(canvas: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random helper for crisp procedural grain
function hash2(x: number, y: number, seed = 1337): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export interface RingTextureSet {
  canvasColor: THREE.CanvasTexture;
  canvasBump: THREE.CanvasTexture;
  canvasRoughness: THREE.CanvasTexture;
  apronColor: THREE.CanvasTexture;
  cornerRed: THREE.CanvasTexture;
  cornerBlue: THREE.CanvasTexture;
  cornerWhite: THREE.CanvasTexture;
  dispose: () => void;
}

export function createRingTextures(maxAnisotropy: number): RingTextureSet {
  // 1. Heavy woven boxing ring canvas with championship markings
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  // Base slate-ivory canvas gradient (classic championship matte canvas)
  const bgGrad = ctx.createRadialGradient(size / 2, size / 2, 60, size / 2, size / 2, size * 0.72);
  bgGrad.addColorStop(0, '#dbd8cf');
  bgGrad.addColorStop(0.62, '#c8c5bc');
  bgGrad.addColorStop(1, '#a7a59d');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle woven canvas threads
  ctx.strokeStyle = 'rgba(0,0,0,0.032)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 4) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  // Subtle scuff marks and resin dust around the center
  for (let i = 0; i < 160; i++) {
    const r = hash2(i, 1, 7) * 360;
    const a = hash2(i, 2, 19) * Math.PI * 2;
    const x = size / 2 + Math.cos(a) * r;
    const y = size / 2 + Math.sin(a) * r;
    const w = 14 + hash2(i, 3, 23) * 44;
    const h = 3 + hash2(i, 4, 31) * 7;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(hash2(i, 5, 41) * Math.PI);
    ctx.fillStyle = `rgba(60, 56, 48, ${0.025 + hash2(i, 6, 53) * 0.045})`;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  // Corner colored triangles (Red corner bottom-left, Blue corner top-right)
  ctx.fillStyle = 'rgba(182, 40, 32, 0.85)';
  ctx.beginPath();
  ctx.moveTo(0, size);
  ctx.lineTo(185, size);
  ctx.lineTo(0, size - 185);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(30, 74, 150, 0.85)';
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(size - 185, 0);
  ctx.lineTo(size, 185);
  ctx.closePath();
  ctx.fill();

  // Outer perimeter double border line
  ctx.strokeStyle = 'rgba(20, 22, 26, 0.72)';
  ctx.lineWidth = 10;
  ctx.strokeRect(52, 52, size - 104, size - 104);
  ctx.strokeStyle = 'rgba(184, 138, 60, 0.65)';
  ctx.lineWidth = 3;
  ctx.strokeRect(68, 68, size - 136, size - 136);

  // Center championship emblem ring
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.beginPath();
  ctx.arc(0, 0, 178, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(20, 23, 29, 0.78)';
  ctx.lineWidth = 14;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 156, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(196, 148, 66, 0.88)';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = 'rgba(18, 20, 25, 0.82)';
  ctx.font = '800 56px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('REAL BOXING', 0, -14);

  ctx.fillStyle = 'rgba(162, 115, 42, 0.9)';
  ctx.font = '700 22px "Barlow Condensed", sans-serif';
  ctx.fillText('WORLD CHAMPIONSHIP', 0, 32);

  // Horizontal center accent bars
  ctx.fillStyle = 'rgba(182, 40, 32, 0.8)';
  ctx.fillRect(-108, 60, 102, 4);
  ctx.fillStyle = 'rgba(30, 74, 150, 0.8)';
  ctx.fillRect(6, 60, 102, 4);
  ctx.restore();

  // Bump & roughness canvas maps for authentic matte woven surface
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    for (let x = 0; x < 512; x += 2) {
      const weave = ((x + y) % 4 === 0 ? 18 : -16) + (hash2(x, y, 99) - 0.5) * 18;
      const v = Math.max(0, Math.min(255, Math.round(128 + weave)));
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(x, y, 2, 2);
    }
  }

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {
    const x = hash2(i, 11, 5) * 512;
    const y = hash2(i, 12, 9) * 512;
    const rad = 18 + hash2(i, 13, 17) * 52;
    const g = rCtx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, 'rgba(155,155,155,0.45)');
    g.addColorStop(1, 'rgba(215,215,215,0)');
    rCtx.fillStyle = g;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Apron skirt texture
  const apronCanvas = document.createElement('canvas');
  apronCanvas.width = 1024;
  apronCanvas.height = 256;
  const aCtx = apronCanvas.getContext('2d')!;
  aCtx.fillStyle = '#11141a';
  aCtx.fillRect(0, 0, 1024, 256);
  aCtx.fillStyle = '#d4a24c';
  aCtx.fillRect(0, 0, 1024, 8);
  aCtx.fillRect(0, 248, 1024, 8);
  aCtx.fillStyle = '#eae6dc';
  aCtx.font = '800 84px "Barlow Condensed", sans-serif';
  aCtx.textAlign = 'center';
  aCtx.textBaseline = 'middle';
  aCtx.fillText('REAL BOXING', 512, 112);
  aCtx.fillStyle = '#d4a24c';
  aCtx.font = '600 28px "Barlow Condensed", sans-serif';
  aCtx.fillText('CHAMPIONSHIP SERIES', 512, 182);

  const makeCornerTex = (bg: string, label: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const cx = c.getContext('2d')!;
    cx.fillStyle = bg;
    cx.fillRect(0, 0, 256, 512);
    // Padding seam highlights
    cx.fillStyle = 'rgba(255,255,255,0.08)';
    cx.fillRect(0, 0, 18, 512);
    cx.fillStyle = 'rgba(0,0,0,0.22)';
    cx.fillRect(238, 0, 18, 512);
    cx.strokeStyle = 'rgba(255,255,255,0.2)';
    cx.lineWidth = 4;
    cx.strokeRect(20, 18, 216, 476);
    cx.save();
    cx.translate(128, 256);
    cx.rotate(-Math.PI / 2);
    cx.fillStyle = bg === '#e6e3db' ? '#171a20' : '#f4f2ec';
    cx.font = '800 66px "Barlow Condensed", sans-serif';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText(label, 0, 0);
    cx.restore();
    return configureColorTex(c, maxAnisotropy);
  };

  const canvasColor = configureColorTex(colorCanvas, maxAnisotropy);
  const canvasBump = configureLinearTex(bumpCanvas, maxAnisotropy);
  const canvasRoughness = configureLinearTex(roughCanvas, maxAnisotropy);
  canvasBump.repeat.set(6, 6);
  canvasBump.wrapS = THREE.RepeatWrapping;
  canvasBump.wrapT = THREE.RepeatWrapping;
  canvasRoughness.repeat.set(2, 2);
  canvasRoughness.wrapS = THREE.RepeatWrapping;
  canvasRoughness.wrapT = THREE.RepeatWrapping;

  const apronColor = configureColorTex(apronCanvas, maxAnisotropy);
  const cornerRed = makeCornerTex('#9f2119', 'RED CORNER');
  const cornerBlue = makeCornerTex('#1b4588', 'BLUE CORNER');
  const cornerWhite = makeCornerTex('#e6e3db', 'NEUTRAL');

  return {
    canvasColor,
    canvasBump,
    canvasRoughness,
    apronColor,
    cornerRed,
    cornerBlue,
    cornerWhite,
    dispose: () => {
      canvasColor.dispose();
      canvasBump.dispose();
      canvasRoughness.dispose();
      apronColor.dispose();
      cornerRed.dispose();
      cornerBlue.dispose();
      cornerWhite.dispose();
    },
  };
}

export interface FighterTextureSet {
  skinColor: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  torsoColor: THREE.CanvasTexture;
  shortsColor: THREE.CanvasTexture;
  shortsBump: THREE.CanvasTexture;
  gloveColor: THREE.CanvasTexture;
  gloveBump: THREE.CanvasTexture;
  dispose: () => void;
}

// Shared leather/skin pore bump cache to minimize memory on mobile
let cachedSkinBump: THREE.CanvasTexture | null = null;
let cachedLeatherBump: THREE.CanvasTexture | null = null;
let cachedFabricBump: THREE.CanvasTexture | null = null;

function getSharedSkinBump(maxAnisotropy: number): THREE.CanvasTexture {
  if (cachedSkinBump) return cachedSkinBump;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const n = (hash2(x, y, 31) - 0.5) * 42;
      const pore = hash2(x * 0.5, y * 0.5, 73) > 0.92 ? -24 : 0;
      const v = Math.max(0, Math.min(255, Math.round(128 + n + pore)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = configureLinearTex(c, maxAnisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedSkinBump = tex;
  return tex;
}

function getSharedLeatherBump(maxAnisotropy: number): THREE.CanvasTexture {
  if (cachedLeatherBump) return cachedLeatherBump;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#757575';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const x = hash2(i, 1, 211) * 256;
    const y = hash2(i, 2, 317) * 256;
    const r = 1.6 + hash2(i, 3, 409) * 2.8;
    const g = ctx.createRadialGradient(x, y, 0.2, x, y, r);
    g.addColorStop(0, '#c2c2c2');
    g.addColorStop(1, '#545454');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = configureLinearTex(c, maxAnisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedLeatherBump = tex;
  return tex;
}

function getSharedFabricBump(maxAnisotropy: number): THREE.CanvasTexture {
  if (cachedFabricBump) return cachedFabricBump;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 2) {
    ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, i, 256, 1);
  }
  // Vertical fabric folds
  for (let i = 0; i < 14; i++) {
    const x = (i / 14) * 256;
    const g = ctx.createLinearGradient(x, 0, x + 18, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 18, 256);
  }
  const tex = configureLinearTex(c, maxAnisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedFabricBump = tex;
  return tex;
}

export function createFighterTextures(
  appearance: FighterAppearance,
  maxAnisotropy: number,
): FighterTextureSet {
  // Subtle organic skin variation canvas (used for limbs/head base)
  const skinCanvas = document.createElement('canvas');
  skinCanvas.width = 512;
  skinCanvas.height = 512;
  const sCtx = skinCanvas.getContext('2d')!;
  sCtx.fillStyle = appearance.skinBase;
  sCtx.fillRect(0, 0, 512, 512);

  // Subtle subsurface warmth blotches & micro freckles/veins
  for (let i = 0; i < 180; i++) {
    const x = hash2(i, 1, 13) * 512;
    const y = hash2(i, 2, 29) * 512;
    const rad = 14 + hash2(i, 3, 47) * 38;
    const g = sCtx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, i % 2 === 0 ? appearance.skinHighlight : appearance.skinShadow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.globalAlpha = 0.08 + hash2(i, 4, 61) * 0.08;
    sCtx.fillStyle = g;
    sCtx.beginPath();
    sCtx.arc(x, y, rad, 0, Math.PI * 2);
    sCtx.fill();
  }
  sCtx.globalAlpha = 1;

  // Torso anatomical muscle definition map (pecs, sternum, abs, obliques, serratus)
  const torsoCanvas = document.createElement('canvas');
  torsoCanvas.width = 512;
  torsoCanvas.height = 512;
  const tCtx = torsoCanvas.getContext('2d')!;
  tCtx.drawImage(skinCanvas, 0, 0);

  // Note: Three.js Cylinder/Lathe UVs wrap 0..1 around Y; front (+Z) sits near u=0.5 (or u=0 depending on lathe)
  // Paint subtle symmetric chest/ab contours centered at u=0.25 and u=0.75? Wait: we compute front at u=0.5 on our torso mesh.
  const drawMuscleContours = (cx: number) => {
    tCtx.save();
    // Pectoral shadows
    tCtx.globalAlpha = 0.34;
    tCtx.fillStyle = appearance.skinShadow;
    tCtx.beginPath();
    tCtx.ellipse(cx - 40, 152, 38, 12, 0.14, 0, Math.PI * 2);
    tCtx.fill();
    tCtx.beginPath();
    tCtx.ellipse(cx + 40, 152, 38, 12, -0.14, 0, Math.PI * 2);
    tCtx.fill();

    // Pectoral highlights
    tCtx.globalAlpha = 0.24;
    tCtx.fillStyle = appearance.skinHighlight;
    tCtx.beginPath();
    tCtx.ellipse(cx - 38, 122, 34, 22, 0.08, 0, Math.PI * 2);
    tCtx.fill();
    tCtx.beginPath();
    tCtx.ellipse(cx + 38, 122, 34, 22, -0.08, 0, Math.PI * 2);
    tCtx.fill();

    // Linea alba (center vertical groove)
    tCtx.globalAlpha = 0.32;
    tCtx.fillStyle = appearance.skinShadow;
    tCtx.fillRect(cx - 3, 120, 6, 260);

    // 6-pack abdominal segments
    for (let row = 0; row < 3; row++) {
      const y = 212 + row * 48;
      tCtx.globalAlpha = 0.22;
      tCtx.fillStyle = appearance.skinHighlight;
      tCtx.beginPath();
      tCtx.ellipse(cx - 21, y, 16, 18, 0, 0, Math.PI * 2);
      tCtx.ellipse(cx + 21, y, 16, 18, 0, 0, Math.PI * 2);
      tCtx.fill();
      tCtx.globalAlpha = 0.26;
      tCtx.fillStyle = appearance.skinShadow;
      tCtx.beginPath();
      tCtx.ellipse(cx - 21, y + 19, 17, 5, 0, 0, Math.PI * 2);
      tCtx.ellipse(cx + 21, y + 19, 17, 5, 0, 0, Math.PI * 2);
      tCtx.fill();
    }

    // Serratus & obliques
    tCtx.globalAlpha = 0.24;
    tCtx.strokeStyle = appearance.skinShadow;
    tCtx.lineWidth = 6;
    tCtx.beginPath();
    tCtx.moveTo(cx - 64, 170);
    tCtx.quadraticCurveTo(cx - 46, 275, cx - 50, 380);
    tCtx.stroke();
    tCtx.beginPath();
    tCtx.moveTo(cx + 64, 170);
    tCtx.quadraticCurveTo(cx + 46, 275, cx + 50, 380);
    tCtx.stroke();

    // Subtle collarbone line
    tCtx.globalAlpha = 0.2;
    tCtx.lineWidth = 5;
    tCtx.beginPath();
    tCtx.moveTo(cx - 72, 72);
    tCtx.quadraticCurveTo(cx - 32, 82, cx - 6, 86);
    tCtx.moveTo(cx + 72, 72);
    tCtx.quadraticCurveTo(cx + 32, 82, cx + 6, 86);
    tCtx.stroke();

    tCtx.restore();
  };

  drawMuscleContours(256);

  // Back lat/spine definition on seam (x=0 / x=512)
  tCtx.save();
  tCtx.globalAlpha = 0.28;
  tCtx.fillStyle = appearance.skinShadow;
  tCtx.fillRect(0, 80, 7, 300);
  tCtx.fillRect(505, 80, 7, 300);
  tCtx.restore();

  // Boxing shorts texture with waistband stitching & distinct design per fighter
  const shortsCanvas = document.createElement('canvas');
  shortsCanvas.width = 512;
  shortsCanvas.height = 512;
  const shCtx = shortsCanvas.getContext('2d')!;
  shCtx.fillStyle = appearance.shortsPrimary;
  shCtx.fillRect(0, 0, 512, 512);

  // Subtle satin vertical sheen folds
  for (let i = 0; i < 18; i++) {
    const x = (i / 18) * 512;
    const g = shCtx.createLinearGradient(x, 0, x + 28, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.09)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0.09)');
    shCtx.fillStyle = g;
    shCtx.fillRect(x, 0, 28, 512);
  }

  // Stripe motif
  shCtx.fillStyle = appearance.shortsSecondary;
  if (appearance.shortsStripe === 'vertical') {
    shCtx.fillRect(108, 92, 34, 420);
    shCtx.fillRect(370, 92, 34, 420);
    shCtx.fillStyle = appearance.shortsTrim;
    shCtx.fillRect(142, 92, 8, 420);
    shCtx.fillRect(362, 92, 8, 420);
  } else if (appearance.shortsStripe === 'horizontal') {
    shCtx.fillRect(0, 355, 512, 58);
    shCtx.fillStyle = appearance.shortsTrim;
    shCtx.fillRect(0, 346, 512, 9);
    shCtx.fillRect(0, 413, 512, 9);
  } else if (appearance.shortsStripe === 'panel') {
    shCtx.fillRect(72, 110, 96, 360);
    shCtx.fillRect(344, 110, 96, 360);
    shCtx.strokeStyle = appearance.shortsTrim;
    shCtx.lineWidth = 8;
    shCtx.strokeRect(72, 110, 96, 360);
    shCtx.strokeRect(344, 110, 96, 360);
  } else {
    // chevron
    for (let k = 0; k < 2; k++) {
      const cx = k === 0 ? 128 : 384;
      shCtx.beginPath();
      shCtx.moveTo(cx - 60, 240);
      shCtx.lineTo(cx, 320);
      shCtx.lineTo(cx + 60, 240);
      shCtx.lineTo(cx + 60, 290);
      shCtx.lineTo(cx, 370);
      shCtx.lineTo(cx - 60, 290);
      shCtx.closePath();
      shCtx.fill();
    }
    shCtx.fillStyle = appearance.shortsTrim;
    shCtx.fillRect(0, 458, 512, 16);
  }

  // Thick championship waistband with stitching lines
  shCtx.fillStyle = appearance.shortsSecondary;
  shCtx.fillRect(0, 0, 512, 96);
  shCtx.fillStyle = appearance.shortsTrim;
  shCtx.fillRect(0, 88, 512, 10);
  shCtx.strokeStyle = 'rgba(0,0,0,0.35)';
  shCtx.lineWidth = 2;
  shCtx.setLineDash([8, 6]);
  shCtx.beginPath();
  shCtx.moveTo(0, 26);
  shCtx.lineTo(512, 26);
  shCtx.moveTo(0, 52);
  shCtx.lineTo(512, 52);
  shCtx.moveTo(0, 74);
  shCtx.lineTo(512, 74);
  shCtx.stroke();
  shCtx.setLineDash([]);

  // Center front waistband crest patch
  shCtx.fillStyle = '#0d0f14';
  shCtx.fillRect(210, 14, 92, 66);
  shCtx.strokeStyle = appearance.shortsTrim;
  shCtx.lineWidth = 3;
  shCtx.strokeRect(210, 14, 92, 66);
  shCtx.fillStyle = appearance.shortsTrim;
  shCtx.font = '800 32px "Barlow Condensed", sans-serif';
  shCtx.textAlign = 'center';
  shCtx.textBaseline = 'middle';
  shCtx.fillText('RB', 256, 48);

  // Hem border at bottom of shorts
  shCtx.fillStyle = appearance.shortsTrim;
  shCtx.fillRect(0, 486, 512, 26);

  // Glove leather texture with stitched seam & brand stripe
  const gloveCanvas = document.createElement('canvas');
  gloveCanvas.width = 256;
  gloveCanvas.height = 256;
  const gCtx = gloveCanvas.getContext('2d')!;
  gCtx.fillStyle = appearance.glovePrimary;
  gCtx.fillRect(0, 0, 256, 256);
  gCtx.fillStyle = appearance.gloveSecondary;
  gCtx.fillRect(0, 182, 256, 36);
  gCtx.strokeStyle = 'rgba(0,0,0,0.32)';
  gCtx.lineWidth = 3;
  gCtx.setLineDash([6, 4]);
  gCtx.beginPath();
  gCtx.moveTo(0, 180);
  gCtx.lineTo(256, 180);
  gCtx.stroke();
  gCtx.setLineDash([]);

  const skinColor = configureColorTex(skinCanvas, maxAnisotropy);
  const torsoColor = configureColorTex(torsoCanvas, maxAnisotropy);
  const shortsColor = configureColorTex(shortsCanvas, maxAnisotropy);
  const gloveColor = configureColorTex(gloveCanvas, maxAnisotropy);

  return {
    skinColor,
    skinBump: getSharedSkinBump(maxAnisotropy),
    torsoColor,
    shortsColor,
    shortsBump: getSharedFabricBump(maxAnisotropy),
    gloveColor,
    gloveBump: getSharedLeatherBump(maxAnisotropy),
    dispose: () => {
      skinColor.dispose();
      torsoColor.dispose();
      shortsColor.dispose();
      gloveColor.dispose();
    },
  };
}

export interface ScoreboardTextureController {
  texture: THREE.CanvasTexture;
  update: (
    round: number,
    totalRounds: number,
    timeSeconds: number,
    playerName: string,
    opponentName: string,
    pHealth: number,
    oHealth: number,
  ) => void;
  dispose: () => void;
}

export function createScoreboardTexture(maxAnisotropy: number): ScoreboardTextureController {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const texture = configureColorTex(canvas, maxAnisotropy);
  let lastKey = '';

  const update = (
    round: number,
    totalRounds: number,
    timeSeconds: number,
    playerName: string,
    opponentName: string,
    pHealth: number,
    oHealth: number,
  ) => {
    const mins = Math.floor(Math.max(0, timeSeconds) / 60);
    const secs = Math.floor(Math.max(0, timeSeconds) % 60);
    const key = `${round}-${mins}:${secs}-${Math.round(pHealth)}-${Math.round(oHealth)}-${playerName}-${opponentName}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, 1024, 256);

    ctx.strokeStyle = '#d4a24c';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 1008, 240);

    // Center Round / Clock
    ctx.fillStyle = '#151822';
    ctx.fillRect(392, 22, 240, 212);
    ctx.fillStyle = '#d4a24c';
    ctx.font = '700 32px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`ROUND ${round} / ${totalRounds}`, 512, 74);

    ctx.fillStyle = '#f5f2ea';
    ctx.font = '700 84px "IBM Plex Mono", monospace';
    ctx.fillText(`${mins}:${secs.toString().padStart(2, '0')}`, 512, 168);

    // Player (Red) side
    ctx.fillStyle = '#e5483a';
    ctx.font = '800 44px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(playerName.toUpperCase(), 38, 92);
    ctx.fillStyle = '#222631';
    ctx.fillRect(38, 130, 316, 30);
    ctx.fillStyle = '#d93829';
    ctx.fillRect(38, 130, Math.max(0, Math.min(1, pHealth / 100)) * 316, 30);

    // Opponent (Blue) side
    ctx.fillStyle = '#4f8ef7';
    ctx.textAlign = 'right';
    ctx.fillText(opponentName.toUpperCase(), 986, 92);
    ctx.fillStyle = '#222631';
    ctx.fillRect(670, 130, 316, 30);
    ctx.fillStyle = '#2563eb';
    const bw = Math.max(0, Math.min(1, oHealth / 100)) * 316;
    ctx.fillRect(986 - bw, 130, bw, 30);

    texture.needsUpdate = true;
  };

  update(1, 3, 180, 'RED CORNER', 'BLUE CORNER', 100, 100);

  return {
    texture,
    update,
    dispose: () => texture.dispose(),
  };
}
