// Client-side image processing: convert to WebP at 1920 px max width, plus a 400 px thumbnail.

export const MAX_BYTES = 10 * 1024 * 1024;
export const ACCEPTED = ["image/png", "image/jpeg", "image/webp"];

async function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) return createImageBitmap(blob);
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function resize(src: ImageBitmap | HTMLImageElement, maxW: number, quality: number): Promise<Blob> {
  const w = "naturalWidth" in src ? src.naturalWidth : src.width;
  const h = "naturalHeight" in src ? src.naturalHeight : src.height;
  const scale = Math.min(1, maxW / w);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(src, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Image encoding failed"))), "image/webp", quality));
}

export function validateImage(file: Blob): string | undefined {
  if (!ACCEPTED.includes(file.type)) return "Use a PNG, JPG or WebP image.";
  if (file.size > MAX_BYTES) return "Images must be 10 MB or smaller.";
}

export async function processImage(file: Blob): Promise<{ image: Blob; thumb: Blob }> {
  const err = validateImage(file);
  if (err) throw new Error(err);
  const bmp = await loadBitmap(file);
  const [image, thumb] = await Promise.all([resize(bmp, 1920, 0.85), resize(bmp, 400, 0.75)]);
  return { image, thumb };
}

/** Small data-URL image for blueprint example charts. */
export async function toExampleDataUrl(file: Blob): Promise<string> {
  const err = validateImage(file);
  if (err) throw new Error(err);
  const blob = await resize(await loadBitmap(file), 1000, 0.8);
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.readAsDataURL(blob);
  });
}

const TV_RE = /^https?:\/\/(?:www\.)?tradingview\.com\/x\/([A-Za-z0-9]{6,12})\/?$/;
export const isTradingViewLink = (s: string) => TV_RE.test(s.trim());

/** Fetches a TradingView snapshot through the app's server route (the browser can't, because of CORS). */
export async function fetchTradingView(link: string): Promise<Blob> {
  const r = await fetch(`/api/tv-snapshot?url=${encodeURIComponent(link.trim())}`);
  if (!r.ok) throw new Error((await r.text()) || "Could not fetch the TradingView snapshot");
  return r.blob();
}
