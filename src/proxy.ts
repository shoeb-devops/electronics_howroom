import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifyToken, canAccessRoute } from '@/lib/jwt'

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
    if (pathname.startsWith('/api/settings') && !['SUPER_ADMIN', 'OWNER'].includes(session.role)) {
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

  // Role-based page access check
  if (!canAccessRoute(session.role, pathname)) {
    return NextResponse.redirect(new URL('/?unauthorized=1', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
