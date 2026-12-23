/** @jest-environment node */

import { GET, POST } from '@/app/api/capstone/route'
import { GET as detail, PATCH, DELETE } from '@/app/api/capstone/[id]/route'
import { GET as attachment } from '@/app/api/capstone/[id]/file/route'
import * as admin from '@/app/api/capstone/admin/route'
import { MARKET_DEADLINE, MAX_FILE_BYTES } from '@/entities/capstone'
import { getSupabaseAdmin } from '@/shared/api/supabase/admin'
import { createClient } from '@/shared/api/supabase/server'
import { makeVerifier } from '../access'
import type { PostRow } from '../database'

jest.mock('server-only', () => ({}), { virtual: true })
jest.mock('@/shared/api/supabase/admin', () => ({ getSupabaseAdmin: jest.fn() }))
jest.mock('@/shared/api/supabase/server', () => ({ createClient: jest.fn() }))

const origin = 'https://market.example'
const url = origin + '/api/capstone'
const id = '140f6f79-8490-4d7d-8354-3b37e71d3dcd'
const context = { params: { id } }
const credentials = { studentId: '12345678', password: 'private-test-password' }
const draft: PostRow['draft'] = {
  kind: 'team',
  title: '팀원 모집',
  name: 'RAG',
  department: '',
  sections: [4],
  roles: ['AI·ML'],
  skills: ['Python'],
  styles: [],
  teamSize: 2,
  openings: 1,
  description: '의료 데이터 검색에 관심 있는 팀원을 구합니다.',
  contact: 'test@example.org',
  portfolio: 'https://example.org',
}
const file = { name: '발표.pdf', path: 'private-object', size: 23 }
const query = {
  eq: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  order: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  single: jest.fn(),
  maybeSingle: jest.fn(),
}
const bucket = { upload: jest.fn(), remove: jest.fn(), download: jest.fn() }
const service = { from: jest.fn(() => query), storage: { from: () => bucket }, rpc: jest.fn() }
const session = { auth: { getUser: jest.fn() }, rpc: jest.fn() }
let row: PostRow

function json(method: string, payload: unknown) {
  return new Request(url, {
    method,
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

function form(method: string, content?: string) {
  const body = new FormData()
  body.set('payload', JSON.stringify({ credentials, draft }))
  if (content) body.set('file', new Blob([content], { type: 'application/pdf' }), file.name)
  return new Request(url, { method, headers: { origin }, body })
}

beforeAll(async () => {
  row = {
    id,
    draft,
    verifier: await makeVerifier(credentials),
    status: 'open',
    hidden: false,
    attachment: file,
    created_at: '2026-12-01',
    updated_at: '2026-12-01',
  }
})

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse(MARKET_DEADLINE) - 1)
  jest.mocked(getSupabaseAdmin).mockReturnValue(service as never)
  jest.mocked(createClient).mockResolvedValue(session as never)
  service.rpc.mockResolvedValue({ data: true, error: null })
  query.maybeSingle.mockResolvedValue({ data: row, error: null })
  query.single.mockResolvedValue({ data: row, error: null })
  session.auth.getUser.mockResolvedValue({ data: { user: null }, error: null })
  session.rpc.mockResolvedValue({ data: false, error: null })
  bucket.upload.mockResolvedValue({ error: null })
  bucket.remove.mockResolvedValue({ error: null })
  bucket.download.mockResolvedValue({ data: new Blob(['%PDF-1.7']), error: null })
})
afterEach(() => jest.restoreAllMocks())

it('lists only visible posts without contact, portfolio, verifiers, or object paths', async () => {
  query.order.mockReturnValueOnce({ eq: jest.fn().mockResolvedValue({ data: [row], error: null }) })
  const response = await GET(new Request(url))
  expect(response.headers.get('cache-control')).toContain('no-store')
  const { posts } = await response.json()
  expect(posts[0]).toMatchObject({ id, contact: '', portfolio: '', attachment: { name: file.name } })
  expect(posts[0]).not.toHaveProperty('verifier')
  expect(posts[0].attachment).not.toHaveProperty('path')
  expect(query.order.mock.results[0].value.eq).toHaveBeenCalledWith('hidden', false)
  const result = await detail(new Request(url), context)
  expect((await result.json()).post.contact).toBe(draft.contact)
  expect(query.eq).toHaveBeenCalledWith('hidden', false)
})

it('saves only a per-post verifier and validates the file before storage', async () => {
  const bad = await POST(form('POST', '<html>'))
  expect(bad.status).toBe(400)
  expect(bucket.upload).not.toHaveBeenCalled()
  const good = await POST(form('POST', '%PDF-1.7'))
  expect(good.status).toBe(201)
  const saved = query.insert.mock.calls[0][0]
  expect(Object.keys(saved).sort()).toEqual(['attachment', 'draft', 'verifier'])
  expect(saved.verifier).not.toEqual(row.verifier)
  expect(saved.verifier).toMatch(/^[0-9a-f]{32}:[0-9a-f]{64}$/)
  expect(saved.attachment.path).not.toContain(file.name)
  expect(JSON.stringify(saved)).not.toContain(credentials.password)
})

it('rejects cross-site and oversized writes before database access', async () => {
  const foreign = form('POST')
  foreign.headers.set('origin', 'https://another.example')
  expect((await POST(foreign)).status).toBe(403)
  const huge = form('POST')
  huge.headers.set('content-length', String(MAX_FILE_BYTES + 100000))
  expect((await POST(huge)).status).toBe(413)
  expect(service.rpc).not.toHaveBeenCalled()
})

it('denies an incorrect student number or password without touching stored files', async () => {
  for (const wrong of [{ password: 'wrong-pass' }, { studentId: '11111111' }]) {
    const response = await DELETE(json('DELETE', { credentials: { ...credentials, ...wrong } }), context)
    expect(response.status).toBe(403)
  }
  expect(query.delete).not.toHaveBeenCalled()
  expect(bucket.remove).not.toHaveBeenCalled()
})

it('checks the shared rate limit before password verification and fails closed on RPC errors', async () => {
  service.rpc.mockResolvedValueOnce({ data: false })
  expect((await DELETE(json('DELETE', { credentials }), context)).status).toBe(429)
  service.rpc.mockResolvedValueOnce({ error: { message: 'secret database details' } })
  const result = await DELETE(json('DELETE', { credentials }), context)
  expect(result.status).toBe(503)
  expect(await result.text()).not.toContain('secret')
  expect(query.delete).not.toHaveBeenCalled()
})

it('limits repeated requests for one post without locking out another network', async () => {
  const hits = new Map<string, number>()
  service.rpc.mockImplementation(async (_, { p_key, p_max }) => {
    const count = (hits.get(p_key) ?? 0) + 1
    hits.set(p_key, count)
    return { data: count <= p_max }
  })
  for (let i = 0; i < 16; i++) {
    const malformed = json('DELETE', {})
    malformed.headers.set('x-forwarded-for', '192.0.2.1')
    expect((await DELETE(malformed, context)).status).toBe(i < 15 ? 400 : 429)
  }
  const owner = json('DELETE', { credentials })
  owner.headers.set('x-forwarded-for', '192.0.2.2')
  expect((await DELETE(owner, context)).status).toBe(200)
})

it('prevents new recruitment after the deadline but permits closing and deleting', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse(MARKET_DEADLINE))
  expect((await POST(form('POST'))).status).toBe(409)
  expect((await PATCH(json('PATCH', { credentials, status: 'open' }), context)).status).toBe(409)
  expect((await PATCH(json('PATCH', { credentials, status: 'closed' }), context)).status).toBe(200)
  expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'closed' }))
  expect((await DELETE(json('DELETE', { credentials }), context)).status).toBe(200)
  expect(bucket.remove).toHaveBeenCalledWith([file.path])
})

it('discards only the new upload on a concurrent edit conflict', async () => {
  query.single.mockResolvedValueOnce({ status: 406, error: { code: 'PGRST116' } })
  const response = await PATCH(form('PATCH', '%PDF-1.7'), context)
  expect(response.status).toBe(409)
  expect(query.eq).toHaveBeenCalledWith('updated_at', row.updated_at)
  expect(bucket.remove).toHaveBeenCalledTimes(1)
  expect(bucket.remove).toHaveBeenCalledWith([bucket.upload.mock.calls[0][0]])
  expect(bucket.remove).not.toHaveBeenCalledWith([file.path])
})

it('discards a new upload when the insert violates a database constraint', async () => {
  query.single.mockResolvedValueOnce({ status: 400, error: { code: '23514' } })
  expect((await POST(form('POST', '%PDF-1.7'))).status).toBe(503)
  expect(bucket.remove).toHaveBeenCalledWith([bucket.upload.mock.calls[0][0]])
})

it.each(['POST', 'PATCH'])('keeps attachments when the %s result is ambiguous', async method => {
  query.single.mockResolvedValueOnce({ status: 0, error: { code: '', message: 'fetch failed' } })
  const request = form(method, '%PDF-1.7')
  const response = method === 'POST' ? await POST(request) : await PATCH(request, context)
  expect(response.status).toBe(503)
  expect(bucket.upload).toHaveBeenCalledTimes(1)
  expect(bucket.remove).not.toHaveBeenCalled()
})

it('withdraws contact and files from a closed post even through a previously saved link', async () => {
  query.maybeSingle.mockResolvedValue({ data: { ...row, status: 'closed' } })
  const response = await detail(new Request(url), context)
  expect((await response.json()).post).toMatchObject({ contact: '', portfolio: '', attachment: null })
  expect((await attachment(new Request(url), context)).status).toBe(404)
  expect(bucket.download).not.toHaveBeenCalled()
})

it('requires verified admin status to download hidden files and moderate posts', async () => {
  query.maybeSingle.mockResolvedValue({ data: { ...row, hidden: true } })
  expect((await admin.GET(new Request(url))).status).toBe(403)
  expect((await attachment(new Request(url), context)).status).toBe(404)
  expect(bucket.download).not.toHaveBeenCalled()
  session.auth.getUser.mockResolvedValue({ data: { user: { id: 'visitor' } } })
  expect((await admin.DELETE(json('DELETE', { id }))).status).toBe(403)
  expect(query.delete).not.toHaveBeenCalled()
  session.rpc.mockResolvedValue({ data: true })
  const response = await attachment(new Request(url), context)
  expect(response.status).toBe(200)
  expect(response.headers.get('content-disposition')).toMatch(/^attachment;/)
  expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  expect((await admin.PATCH(json('PATCH', { id, hidden: false }))).status).toBe(200)
  expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ hidden: false }))
})
