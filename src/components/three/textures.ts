"use client";

import * as THREE from "three";
import { drawWordmark, WORDMARK_VIEWBOX } from "@/components/brand/wordmark-paths";
import type { VialSpec } from "./vial-spec";

/** Procedural canvas textures: the printed bottle sleeve, the box lid, paper grain. No image files, so nothing to download. */

const SANS = `"Archivo Variable", "Archivo", "Helvetica Neue", Arial, sans-serif`;

type Ctx = CanvasRenderingContext2D & { fontStretch?: string; letterSpacing?: string };

function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d") as Ctx];
}

/** Resolves once the brand fonts are ready, so canvas text never renders in a fallback face. */
export function fontsReady(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
  return Promise.all([
    document.fonts.load(`800 64px ${SANS}`),
    document.fonts.load(`500 40px ${SANS}`),
  ])
    .then(() => document.fonts.ready)
    .then(() => undefined)
    .catch(() => undefined);
}

function finishTexture(canvas: HTMLCanvasElement, aniso: number, colorSpace = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (colorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Text running down the canvas (top to bottom), glyph tops pointing right: how the vial is printed. */
function drawDown(ctx: Ctx, text: string, x: number, y: number, size: number, weight: number, color: string, spacing = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${SANS}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacing}px`;
  if ("fontStretch" in ctx) ctx.fontStretch = "semi-condensed";
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/**
 * The matte black sleeve of the vial with its print. U wraps around the circumference (centre of the canvas faces the
 * camera when the mesh is rotated by PI), V runs from the cap (top) to the base (bottom).
 */
export function drawVialLabel(canvas: HTMLCanvasElement, spec: VialSpec): void {
  const ctx = canvas.getContext("2d") as Ctx;
  const W = canvas.width;
  const H = canvas.height;
  const k = H / 1696; // layout is authored at 2048 x 1696

  ctx.fillStyle = "#0a0908";
  ctx.fillRect(0, 0, W, H);
  // faint vertical sheen so the matte finish never reads as a flat fill
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.5, "rgba(255,255,255,0.025)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const cx = W * 0.5;
  const top = H * 0.075;
  const nameColor = spec.nameColor ?? "#f4eee2";

  // RED  /  FLAG (two stacked lines, the second larger)
  drawDown(ctx, spec.name[0], cx + 38 * k * 1.6, top, 92 * k * 1.1, 800, nameColor, 6 * k);
  drawDown(ctx, spec.name[1], cx - 78 * k * 1.3, top, 138 * k * 1.1, 800, nameColor, 4 * k);

  // EXTRAIT DE PARFUM (thin, spaced, accent colour)
  drawDown(ctx, spec.concentration, cx - 280 * k * 1.25, top + 22 * k, 50 * k * 1.1, 500, spec.accent, 9 * k);

  // BADDIE stencil mark near the base, rotated like the rest of the print
  const capH = 110 * k * 1.1;
  ctx.save();
  ctx.translate(cx + 34 * k * 1.6, H * 0.585);
  ctx.rotate(Math.PI / 2);
  drawWordmark(ctx, 0, -capH, capH, spec.accent);
  ctx.restore();
}

export function createVialLabelTexture(spec: VialSpec, width: number, anisotropy: number): THREE.CanvasTexture {
  const [canvas] = makeCanvas(width, Math.round((width * 1696) / 2048));
  drawVialLabel(canvas, spec);
  const tex = finishTexture(canvas, anisotropy);
  tex.userData.spec = spec;
  return tex;
}

/** Repaints an existing label texture once fonts are ready. */
export function refreshVialLabel(tex: THREE.CanvasTexture, spec: VialSpec): void {
  drawVialLabel(tex.image as HTMLCanvasElement, spec);
  tex.needsUpdate = true;
}

/**
 * The printed label of the spray bottles: matte black with a cream stencil mark, the name, the concentration and the
 * size, like the sleeve on the roll-on. `aspect` is width / height of the label on the bottle.
 */
export function drawPlate(canvas: HTMLCanvasElement, spec: VialSpec): void {
  const ctx = canvas.getContext("2d") as Ctx;
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = "#0a0908";
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.5, "rgba(255,255,255,0.03)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // hairline frame in the accent colour
  ctx.strokeStyle = spec.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = Math.max(2, W * 0.004);
  ctx.strokeRect(W * 0.06, W * 0.06, W * 0.88, H - W * 0.12);
  ctx.globalAlpha = 1;

  const nameColor = spec.nameColor ?? "#f4eee2";
  const markH = (W * 0.5 * 100) / WORDMARK_VIEWBOX.w;
  drawWordmark(ctx, W * 0.25, H * 0.085, markH, nameColor);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const fit = (text: string, weight: number, maxW: number, start: number, spacing: number) => {
    let size = start;
    for (let i = 0; i < 24; i++) {
      ctx.font = `${weight} ${size}px ${SANS}`;
      if ("letterSpacing" in ctx) ctx.letterSpacing = `${size * spacing}px`;
      if (ctx.measureText(text).width <= maxW) break;
      size *= 0.92;
    }
    return size;
  };

  const a = spec.name[0];
  const b = spec.name[1];
  const maxW = W * 0.78;
  const s1 = fit(a, 600, maxW, W * 0.16, 0.18);
  ctx.fillStyle = nameColor;
  ctx.fillText(a, W / 2, H * 0.44);
  if (b) {
    const s2 = fit(b, 800, maxW, W * 0.26, 0.05);
    ctx.fillStyle = nameColor;
    ctx.fillText(b, W / 2, H * 0.44 + s2 * 1.02);
  }
  void s1;

  fit(spec.concentration, 500, W * 0.8, W * 0.06, 0.24);
  ctx.fillStyle = spec.accent;
  ctx.fillText(spec.concentration, W / 2, H * 0.8);
  if (spec.size) {
    fit(spec.size, 500, W * 0.5, W * 0.055, 0.22);
    ctx.fillStyle = "rgba(239,231,214,0.62)";
    ctx.fillText(spec.size, W / 2, H * 0.8 + W * 0.095);
  }
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}

export function createPlateTexture(spec: VialSpec, aspect: number, width: number, anisotropy: number): THREE.CanvasTexture {
  const [canvas] = makeCanvas(width, Math.round(width / aspect));
  drawPlate(canvas, spec);
  const tex = finishTexture(canvas, anisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  return tex;
}

export function refreshPlate(tex: THREE.CanvasTexture, spec: VialSpec): void {
  drawPlate(tex.image as HTMLCanvasElement, spec);
  tex.needsUpdate = true;
}

/**
 * The box lid: matte black card with the cream stencil wordmark across it and a line of small red type in the
 * corner, as on the supplied packaging photographs. The canvas matches the lid's aspect ratio.
 */
export function createLidTexture(aspect: number, width: number, anisotropy: number, small: string): THREE.CanvasTexture {
  const h = Math.round(width / aspect);
  const [canvas, ctx] = makeCanvas(width, h);
  ctx.fillStyle = "#0b0a09";
  ctx.fillRect(0, 0, width, h);

  const markH = h * 0.62;
  const markW = (markH * WORDMARK_VIEWBOX.w) / WORDMARK_VIEWBOX.h;
  drawWordmark(ctx, (width - markW) / 2, (h - markH) / 2, markH, "#efe7d6");

  ctx.fillStyle = "#e0242c";
  ctx.font = `600 ${h * 0.045}px ${SANS}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${h * 0.012}px`;
  ctx.textBaseline = "top";
  ctx.fillText(small, width * 0.045, h * 0.07);
  return finishTexture(canvas, anisotropy);
}

export function refreshLidTexture(tex: THREE.CanvasTexture, aspect: number, small: string): void {
  const canvas = tex.image as HTMLCanvasElement;
  const fresh = createLidTexture(aspect, canvas.width, 1, small);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(fresh.image as HTMLCanvasElement, 0, 0);
  fresh.dispose();
  tex.needsUpdate = true;
}

/** Fine paper fibre noise used as a bump map on the carton so matte black never looks like plastic. */
export function createPaperBump(size = 512): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 70;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

/** A soft radial glow sprite (warm light shafts, bokeh discs). */
export function createGlowTexture(inner = "rgba(255,200,120,0.9)", outer = "rgba(255,160,60,0)"): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, inner);
  g.addColorStop(0.4, "rgba(255,170,80,0.25)");
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
