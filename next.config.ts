// next.config.ts
import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

function parseOrigin(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

// =====================================================
// CSP: DOMAIN DINAMIS DARI ENV (SERVER-ONLY)
// =====================================================
function getSupabaseNewsOrigins(): string[] {
  const raw = process.env.SUPABASE_NEWS_URL?.trim();
  if (!raw) return [];
  try {
    const url = new URL(raw);
    return [url.origin, `wss://${url.host}`];
  } catch {
    return [];
  }
}

function getBackendOrigins(): string[] {
  const origins = [
    parseOrigin(process.env.BACKEND_URL),
    parseOrigin(process.env.NEWS_API_URL),
  ].filter((origin): origin is string => Boolean(origin));
  return origins;
}

function getSupabaseImageRemotePatterns(): NonNullable<
  NonNullable<NextConfig["images"]>["remotePatterns"]
> {
  const raw = process.env.SUPABASE_NEWS_URL?.trim();
  if (!raw) return [];
  const bucket =
    process.env.NEWS_THUMBNAIL_BUCKET?.trim() || "news-thumbnails";
  try {
    const url = new URL(raw);
    const protocol = url.protocol === "http:" ? "http" : "https";
    return [
      {
        protocol,
        hostname: url.hostname,
        ...(url.port ? { port: url.port } : {}),
        pathname: `/storage/v1/object/public/${bucket}/**`,
      },
    ];
  } catch {
    return [];
  }
}

const connectSrc = Array.from(
  new Set([
    "'self'",
    ...getBackendOrigins(),
    ...getSupabaseNewsOrigins(),
  ]),
).join(" ");

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "font-src 'self' data:",
      `connect-src ${connectSrc}`,
      "frame-src 'self' blob: https://accounts.google.com",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      ...(isProd ? ["upgrade-insecure-requests"] : []),
    ].join("; "),
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), geolocation=()",
  },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: false,
  images: {
    remotePatterns: getSupabaseImageRemotePatterns(),
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        source: "/api/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, private",
          },
          { key: "Pragma", value: "no-cache" },
        ],
      },
    ];
  },
  outputFileTracingIncludes: {
    "/api/**/*": ["./node_modules/sharp/**/*"],
  },
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
};

export default nextConfig;