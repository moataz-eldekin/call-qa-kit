import { NextResponse } from "next/server";

/** Audio with Range support, so the player can jump to any second. */
export function audioResponse(request: Request, buf: Buffer, type: string): NextResponse {
  const headers: Record<string, string> = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "private, no-store" };
  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (!range || (!range[1] && !range[2])) return new NextResponse(new Uint8Array(buf), { headers: { ...headers, "Content-Length": String(buf.length) } });
  const start = range[1] ? Number(range[1]) : Math.max(0, buf.length - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(buf.length - 1, Number(range[2])) : buf.length - 1;
  if (start >= buf.length || start > end) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${buf.length}` } });
  return new NextResponse(new Uint8Array(buf.subarray(start, end + 1)), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${buf.length}`, "Content-Length": String(end - start + 1) } });
}
