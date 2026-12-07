import { SignJWT, jwtVerify } from 'jose'
import { canAccessRoute, type ModuleKey } from './roles'

export { canAccessRoute }

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'sultan-showroom-default-secret'
)

export interface JWTPayload {
  userId: string
  username: string
  role: string
  branchId?: string
  modules?: ModuleKey[]
}

export async function createToken(payload: JWTPayload): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('24h')
    .sign(JWT_SECRET)
}

export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET)
    return payload as unknown as JWTPayload
  } catch {
    return null
  }
}
