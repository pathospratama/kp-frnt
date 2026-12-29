// src/proxy.ts
import { NextRequest, NextResponse } from "next/server";

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/backend")) {
    return new NextResponse("Not Found", { status: 404 });
  }
  if (pathname.includes("..") || pathname.includes("//")) {
    return new NextResponse("Bad Request", { status: 400 });
  }

  const res = NextResponse.next();
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "SAMEORIGIN");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return res;
}

export const config = {
  matcher: [
    /*
     * Match semua path KECUALI:
     *   - _next/static (build assets: JS, CSS, chunks)
     *   - _next/image (image optimization)
     *   - _next/webpack-hmr, _next/hmr (WebSocket HMR)
     *   - _next/data (Next.js data routes)
     *   - favicon.ico
     *   - file statis umum (gambar, font, sourcemap)
     */
    "/((?!_next/static|_next/image|_next/webpack-hmr|_next/hmr|_next/data|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|map)$).*)",
  ],
};