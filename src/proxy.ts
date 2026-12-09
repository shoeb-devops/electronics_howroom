import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifyToken, canAccessRoute } from '@/lib/jwt'
import { isAdminRole } from '@/lib/roles'

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Allow auth endpoints and static assets
  if (pathname.startsWith('/api/auth')) {
    return NextResponse.next()
  }

  const token = request.cookies.get('auth-token')?.value
  const session = token ? await verifyToken(token) : null

  // Login page handling
  if (pathname === '/login') {
    if (session) {
      return NextResponse.redirect(new URL('/', request.url))
    }
    return NextResponse.next()
  }

  // Protect API routes
  if (pathname.startsWith('/api/')) {
    if (!session) {
      return NextResponse.json({ error: 'অনুমোদিত নয় (Unauthorized)' }, { status: 401 })
    }
    if (
      (pathname.startsWith('/api/settings') || pathname.startsWith('/api/audit')) &&
      !isAdminRole(session.role)
    ) {
      return NextResponse.json({ error: 'এই সেকশনে প্রবেশাধিকার নেই (Forbidden)' }, { status: 403 })
    }
    return NextResponse.next()
  }

  // Protect UI routes
  if (!session) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('next', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Settings & Audit Log pages are strictly Admin only
  if ((pathname.startsWith('/settings') || pathname.startsWith('/audit')) && !isAdminRole(session.role)) {
    return NextResponse.redirect(new URL('/?unauthorized=1', request.url))
  }

  // Role + custom module page access check
  if (!canAccessRoute(session.role, pathname, session.modules)) {
    return NextResponse.redirect(new URL('/?unauthorized=1', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
