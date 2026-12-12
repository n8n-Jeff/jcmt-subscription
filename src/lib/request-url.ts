import { NextResponse } from "next/server";

/** Build an absolute URL that survives reverse proxies (Hostinger binds 0.0.0.0). */
export function absoluteUrl(path: string, req: Request): URL {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = req.headers.get("host")?.split(",")[0]?.trim();
  const host = forwardedHost || hostHeader;
  const proto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (host?.includes("localhost") ? "http" : "https");

  if (
    host &&
    !/^0\.0\.0\.0(?::|$)/.test(host) &&
    !/^127\.0\.0\.1(?::|$)/.test(host)
  ) {
    return new URL(path, `${proto}://${host}`);
  }

  const appUrl = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) return new URL(path, appUrl);

  return new URL(path, req.url);
}

/** Redirect that never sends browsers to the Node bind address. */
export function redirectTo(path: string, req: Request): NextResponse {
  const url = absoluteUrl(path, req);
  if (/^(0\.0\.0\.0|127\.0\.0\.1)$/.test(url.hostname)) {
    return new NextResponse(null, {
      status: 303,
      headers: { Location: path },
    });
  }
  return NextResponse.redirect(url);
}
