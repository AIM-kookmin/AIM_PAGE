import 'server-only'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { CapstoneCredentials } from '@/entities/capstone'
import { createClient } from '@/shared/api/supabase/server'
import { marketDatabase } from './database'
import { MarketError } from './http'

function derive({ studentId, password }: CapstoneCredentials, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    // No independent student ID lookup or cross-post identifier.
    scrypt(
      JSON.stringify([studentId, password]),
      salt,
      32,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    )
  })
}

/** Store only a salted verifier for this specific post. */
export async function makeVerifier(credentials: CapstoneCredentials) {
  const salt = randomBytes(16).toString('hex')
  const key = await derive(credentials, salt)
  return `${salt}:${key.toString('hex')}`
}

/** Check both fields in a single timing-safe comparison. */
export async function requireOwner(credentials: CapstoneCredentials, verifier: string) {
  const [salt, value] = verifier.split(':')
  const key = await derive(credentials, salt)
  if (!timingSafeEqual(key, Buffer.from(value, 'hex'))) {
    throw new MarketError(403, '학번 또는 게시글 비밀번호가 일치하지 않습니다.')
  }
}

/** Use the verified session and the existing active-admin predicate, never request flags. */
export async function isAdmin() {
  const client = await createClient()
  const {
    data: { user },
    error,
  } = await client.auth.getUser()
  if (error || !user) return false
  const result = await client.rpc('is_admin')
  return !result.error && result.data === true
}

async function consume(key: string, max: number) {
  const { data, error } = await marketDatabase().rpc('consume_capstone_limit', {
    p_key: createHash('sha256').update(key).digest('hex'),
    p_max: max,
  })
  if (error) throw error
  if (!data) throw new MarketError(429, '요청이 너무 많습니다. 10분 후에 다시 시도해 주세요.')
}

/** Vercel overwrites forwarded IPs. One network must not lock out owners on another. */
export async function limitWrite(request: Request, id?: string) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local'
  await consume(`${id ? 'manage' : 'create'}:${ip}`, id ? 40 : 10)
  if (id) await consume(`post:${id.toLowerCase()}:${ip}`, 15)
}
