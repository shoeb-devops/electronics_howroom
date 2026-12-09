import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { verifyPassword, createToken, getSession } from '@/lib/auth'
import { seedDatabase } from '@/lib/seedDatabase'
import { resolveEffectivePermissions } from '@/lib/roles'
import { extractRequestIp, recordAuditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        permissions: true,
        isActive: true,
        branchId: true,
        branch: { select: { name: true } },
      },
    })

    if (!user || !user.isActive) {
      const res = NextResponse.json({ authenticated: false }, { status: 401 })
      res.cookies.delete('auth-token')
      return res
    }

    const effective = resolveEffectivePermissions(user.role, user.permissions)

    const response = NextResponse.json({
      authenticated: true,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        branch: user.branch?.name || 'Main Outlet',
        permissions: effective,
      },
    })

    // Refresh token seamlessly if Admin updated this user's role or modules
    const modulesChanged =
      JSON.stringify(session.modules || []) !== JSON.stringify(effective.modules)
    if (session.role !== user.role || modulesChanged) {
      const freshToken = await createToken({
        userId: user.id,
        username: user.username,
        role: user.role,
        branchId: user.branchId || undefined,
        modules: effective.modules,
      })
      const isHttps =
        req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'
      response.cookies.set('auth-token', freshToken, {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24,
      })
    }

    return response
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json()

    if (!username || !password) {
      return NextResponse.json({ error: 'ইউজারনেম এবং পাসওয়ার্ড দিন' }, { status: 400 })
    }

    // First-boot auto-seed on an empty PostgreSQL database (Vercel + Neon ready)
    const userCount = await prisma.user.count()
    if (userCount === 0) {
      await seedDatabase(prisma)
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: String(username).trim() }, { email: String(username).trim() }],
      },
      include: { branch: true },
    })

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: 'ভুল ইউজারনেম অথবা অ্যাকাউন্টটি নিষ্ক্রিয় করা আছে' },
        { status: 401 }
      )
    }

    const isMatch = await verifyPassword(password, user.password)
    if (!isMatch) {
      return NextResponse.json({ error: 'ভুল ইউজারনেম বা পাসওয়ার্ড' }, { status: 401 })
    }

    const effective = resolveEffectivePermissions(user.role, user.permissions)

    const token = await createToken({
      userId: user.id,
      username: user.username,
      role: user.role,
      branchId: user.branchId || undefined,
      modules: effective.modules,
    })

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    })

    await recordAuditLog({
      userId: user.id,
      action: 'LOGIN',
      entity: 'Auth',
      entityId: user.id,
      ipAddress: extractRequestIp(req),
      newValues: {
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        branch: user.branch?.name || 'Main Outlet',
      },
    })

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        branch: user.branch?.name,
        permissions: effective,
      },
    })

    const isHttps =
      req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'

    response.cookies.set('auth-token', token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24, // 24 hours
    })

    return response
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (session?.userId) {
    await recordAuditLog({
      userId: session.userId,
      action: 'LOGOUT',
      entity: 'Auth',
      entityId: session.userId,
      ipAddress: extractRequestIp(req),
      newValues: {
        username: session.username,
        role: session.role,
      },
    })
  }
  const response = NextResponse.json({ success: true, message: 'Logged out' })
  response.cookies.delete('auth-token')
  return response
}
