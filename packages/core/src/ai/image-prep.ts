/**
 * image-prep.ts — fetch an image, downscale to ≤ 512 px, export JPEG (q 0.8),
 * and return base64 + sha256. Returns null on any failure (CORS, size, decode),
 * so the caller falls through to the heuristic tier.
 */

import type { PreparedImage } from './types';
import { sha256Hex } from './hash';

export type FetchPort = (input: string, init?: RequestInit) => Promise<Response>;

export interface PrepareOptions {
  fetch?: FetchPort;
  maxSide?: number;
  /** Raw download cap. */
  maxBytes?: number;
}

const MAX_SVG_DATA_URI = 200 * 1024;

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Decode with createImageBitmap, or via <img> for SVG (Chrome can't bitmap SVG blobs). */
async function decode(blob: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  if (!blob.type.includes('svg') && typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob);
    } catch {
      // fall through to <img>
    }
  }
  if (typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('No image decoder available');
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    // SVGs without intrinsic size report 0; give them a sane default.
    if (!img.naturalWidth) {
      img.width = 512;
      img.height = 512;
    } else {
      img.width = img.naturalWidth;
      img.height = img.naturalHeight;
    }
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function toJpeg(source: CanvasImageSource, w: number, h: number): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No 2d context');
    ctx.fillStyle = '#ffffff'; // JPEG has no alpha
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2d context');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.8),
  );
}

export async function prepareImage(src: string, options: PrepareOptions = {}): Promise<PreparedImage | null> {
  const fetchFn: FetchPort = options.fetch ?? ((i, init) => fetch(i, init));
  const maxSide = options.maxSide ?? 512;
  const maxBytes = options.maxBytes ?? 8 * 1024 * 1024;

  try {
    if (src.startsWith('data:image/svg') && src.length > MAX_SVG_DATA_URI) return null;

    const res = await fetchFn(src, { credentials: 'same-origin' });
    if (!res.ok) return null;
    const raw = await res.blob();
    if (raw.size === 0 || raw.size > maxBytes) return null;

    const decoded = await decode(raw);
    const scale = Math.min(1, maxSide / Math.max(decoded.width, decoded.height, 1));
    const w = Math.max(1, Math.round(decoded.width * scale));
    const h = Math.max(1, Math.round(decoded.height * scale));

    const blob = await toJpeg(decoded, w, h);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { blob, base64: await blobToBase64(blob), hash: await sha256Hex(bytes), width: w, height: h };
  } catch {
    return null;
  }
}
