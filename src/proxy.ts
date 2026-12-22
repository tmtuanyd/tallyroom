import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/session-cookie";

/** Runs before every page and API route: gives each visitor a session, and sets the security headers. */
export function proxy(request: NextRequest): NextResponse {
  const headers = new Headers(request.headers);
  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy(nonce);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", policy);
  headers.set("x-request-id", crypto.randomUUID());

  const existing = request.cookies.get(SESSION_COOKIE)?.value;
  // The API never starts a session, so a script cannot create workspaces by calling it.
  const isApi = request.nextUrl.pathname.startsWith("/api/");
  const token = existing ?? (isApi ? null : newToken());
  if (token && !existing) headers.set("cookie", [request.headers.get("cookie"), `${SESSION_COOKIE}=${token}`].filter(Boolean).join("; "));

  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", policy);
  response.headers.set("x-content-type-options", "nosniff");
  response.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  response.headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  if (token && !existing) {
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: (request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol).startsWith("https"),
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return response;
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

function contentSecurityPolicy(nonce: string): string {
  const isDevelopment = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    // React needs eval in development only, for readable error traces.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    // Inline style attributes position the boxes on the invoice.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export const config = { matcher: ["/((?!_next/static|_next/image|samples/|icon.svg|favicon.ico).*)"] };
