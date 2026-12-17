import { NextResponse } from "next/server";

// Server-side fetch of a TradingView snapshot link (tradingview.com/x/<id>/).
// Only that exact URL shape is accepted, and the image is fetched from
// TradingView's own snapshot host, so this can't be used to reach other hosts.

const TV_RE = /^https?:\/\/(?:www\.)?tradingview\.com\/x\/([A-Za-z0-9]{6,12})\/?$/;
const MAX_BYTES = 10 * 1024 * 1024;

export async function GET(req: Request) {
  const link = new URL(req.url).searchParams.get("url") ?? "";
  const m = TV_RE.exec(link.trim());
  if (!m) return new NextResponse("Not a TradingView snapshot link (tradingview.com/x/…)", { status: 400 });
  const id = m[1];
  const src = `https://s3.tradingview.com/snapshots/${id[0].toLowerCase()}/${id}.png`;
  try {
    const r = await fetch(src, { redirect: "error" });
    if (!r.ok) return new NextResponse("TradingView snapshot not found", { status: 404 });
    const type = r.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) return new NextResponse("TradingView did not return an image", { status: 502 });
    const buf = await r.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) return new NextResponse("Image is larger than 10 MB", { status: 413 });
    return new NextResponse(buf, { headers: { "content-type": type, "cache-control": "private, max-age=3600" } });
  } catch {
    return new NextResponse("Could not reach TradingView", { status: 502 });
  }
}
