import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Redirect bare root to login — all actual route protection is client-side
// (auth tokens live in localStorage, inaccessible in Edge middleware)
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/") {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (pathname === "/platform") {
    return NextResponse.redirect(new URL("/platform/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon\\.ico|.*\\..*).*)" ],
};
