import { NextResponse } from "next/server";

const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

/** Relative in-app path. Rejects protocol-relative and backslash redirects. */
export function safeRedirectPath(path: string): string {
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    path.includes("\n") ||
    path.includes("\r")
  ) {
    return "/login";
  }
  return path;
}

function configuredAppUrl(): URL | null {
  const raw = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

function requestHost(req: Request): string {
  return (
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim();
}

/** Build an absolute URL that survives reverse proxies (Hostinger binds 0.0.0.0). */
export function absoluteUrl(path: string, req: Request): URL {
  const safePath = safeRedirectPath(path);
  const host = requestHost(req);

  // Local dev stays on loopback even when APP_URL points at production.
  if (host && LOOPBACK_HOST.test(host)) {
    return new URL(safePath, `http://${host}`);
  }

  const appUrl = configuredAppUrl();
  if (appUrl) return new URL(safePath, appUrl);

  if (
    host &&
    !/^0\.0\.0\.0(?::\d+)?$/.test(host) &&
    /^[a-z0-9.-]+(?::\d+)?$/i.test(host)
  ) {
    const protoHeader = (req.headers.get("x-forwarded-proto") || "https")
      .split(",")[0]
      .trim();
    const proto = protoHeader === "http" ? "http" : "https";
    return new URL(safePath, `${proto}://${host}`);
  }

  return new URL(safePath, "https://app.jcmt.online");
}

/**
 * Browser form posts send Origin. Reject a mismatched origin so a login or
 * logout form on another site cannot complete against this app.
 */
export function isSameOriginPost(req: Request): boolean {
  const expected = absoluteUrl("/", req).origin;
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).origin === expected;
    } catch {
      return false;
    }
  }
  const referer = req.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).origin === expected;
    } catch {
      return false;
    }
  }
  return false;
}

/** Redirect that never sends browsers to the Node bind address. */
export function redirectTo(path: string, req: Request): NextResponse {
  const url = absoluteUrl(path, req);
  if (/^(0\.0\.0\.0|127\.0\.0\.1)$/.test(url.hostname)) {
    return new NextResponse(null, {
      status: 303,
      headers: { Location: safeRedirectPath(path) },
    });
  }
  return NextResponse.redirect(url);
}
