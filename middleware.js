import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

// Runs before any /dashboard request. If there's no valid session cookie,
// bounce to /login. Uses `jose` rather than `jsonwebtoken` because this
// file runs on Next.js's Edge runtime, where jsonwebtoken doesn't work.
export async function middleware(req) {
  const token = req.cookies.get("admin_session")?.value;

  if (!token) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  try {
    const secret = new TextEncoder().encode(process.env.SESSION_SECRET);
    await jwtVerify(token, secret);
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL("/login", req.url));
  }
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
