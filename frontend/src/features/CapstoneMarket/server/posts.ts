import 'server-only'
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { z } from 'zod'
import { credentialsSchema, statusSchema, type CapstonePost } from '@/entities/capstone'
import { isAdmin, limitWrite, makeVerifier, requireOwner } from './access'
import { discard, download, upload } from './attachments'
import { marketDatabase, type PostRow } from './database'
import { jsonBody, MarketError, readDraft, requireRecruitingPeriod } from './http'

const recordId = z.string().uuid()
const ownerSchema = z.object({ credentials: credentialsSchema })
const statusChange = ownerSchema.extend({ status: statusSchema }).strict()
const moderation = z.object({ id: recordId, hidden: z.boolean() }).strict()
const table = () => marketDatabase().from('capstone_posts')
const notFound = () => new MarketError(404, '게시글을 찾을 수 없습니다.')
const changed = () => new MarketError(409, '게시글이 변경되었습니다. 새로고침 후 다시 시도해 주세요.')

// Explicitly project database fields. No verifier or object path crosses this boundary.
function present(
  row: Omit<PostRow, 'verifier'>,
  view: 'summary' | 'detail' | 'admin' = 'detail',
): CapstonePost {
  const { draft, attachment } = row
  const closed = row.status === 'closed' && view !== 'admin'
  const redact = view === 'summary' || closed
  return {
    ...draft,
    contact: redact ? '' : draft.contact,
    portfolio: redact ? '' : draft.portfolio,
    id: row.id,
    status: row.status,
    hidden: row.hidden,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    attachment: closed || !attachment ? null : { name: attachment.name, size: attachment.size },
  }
}

async function find(id: string, includeHidden = false) {
  const query = table().select('*').eq('id', recordId.parse(id))
  const visible = includeHidden ? query : query.eq('hidden', false)
  const { data, error } = await visible.maybeSingle()
  if (error) throw error
  if (!data) throw notFound()
  return data
}

/** Read listings without pulling password verifiers into the feed. */
export async function listPosts(admin = false) {
  const query = table()
    .select('id,draft,attachment,status,hidden,created_at,updated_at')
    .order('created_at', { ascending: false })
  const { data, error } = await (admin ? query : query.eq('hidden', false))
  if (error) throw error
  return { posts: data.map(row => present(row, admin ? 'admin' : 'summary')) }
}

export async function getPost(id: string) {
  return { post: present(await find(id)) }
}

export async function getAttachment(id: string) {
  const row = await find(id, true)
  if (!row.attachment || ((row.hidden || row.status === 'closed') && !(await isAdmin()))) throw notFound()
  return download(row.attachment)
}

// A timeout or lost response may follow a successful commit. Only remove the
// upload when the database explicitly rejected the write.
async function finishWrite(
  { data, error, status }: PostgrestSingleResponse<PostRow>,
  uploaded: PostRow['attachment'] = null,
) {
  if (error) {
    // The write targets one unique ID. A singular result mismatch means zero rows matched.
    const conflict = error.code === 'PGRST116'
    if (conflict || (status >= 400 && status < 500 && status !== 408)) await discard(uploaded)
    if (conflict) throw changed()
    throw error
  }
  if (!data) throw new Error('Missing capstone write response')
  return { post: present(data) }
}

/** Only upload after checking the request. */
export async function createPost(request: Request) {
  requireRecruitingPeriod()
  const { credentials, draft, file } = await readDraft(request)
  await limitWrite(request)
  const verifier = await makeVerifier(credentials)
  const attachment = file && (await upload(file))
  const result = await table().insert({ draft, verifier, attachment }).select().single()
  return finishWrite(result, attachment)
}

// Guard changes by the version used to authorize the action. This also serializes
// concurrent file replacements so the loser only removes its own upload.
async function update(
  row: PostRow,
  change: Partial<Pick<PostRow, 'draft' | 'attachment' | 'status' | 'hidden'>>,
) {
  const result = await table()
    .update({ ...change, updated_at: new Date().toISOString() })
    .eq('id', row.id)
    .eq('updated_at', row.updated_at)
    .select()
    .single()
  return finishWrite(result, change.attachment)
}

async function remove(row: PostRow) {
  const { data, error } = await table()
    .delete()
    .eq('id', row.id)
    .eq('updated_at', row.updated_at)
    .select('id')
    .maybeSingle()
  if (error) throw error
  if (!data) throw changed()
  await discard(row.attachment)
  return { ok: true }
}

/** Re-check ownership for every change. A public visitor can never set hidden. */
export async function managePost(request: Request, id: string) {
  await limitWrite(request, recordId.parse(id))
  const row = await find(id)
  if (request.method === 'DELETE') {
    const { credentials } = ownerSchema.strict().parse(await jsonBody(request))
    await requireOwner(credentials, row.verifier)
    return remove(row)
  }
  if (request.headers.get('content-type')?.startsWith('application/json')) {
    const { credentials, status } = statusChange.parse(await jsonBody(request))
    await requireOwner(credentials, row.verifier)
    if (status !== 'closed') requireRecruitingPeriod()
    return update(row, { status })
  }
  const { draft, credentials, file, removeAttachment } = await readDraft(request)
  await requireOwner(credentials, row.verifier)
  if (!file && !removeAttachment) return update(row, { draft })
  const attachment = file && (await upload(file))
  const result = await update(row, { draft, attachment })
  await discard(row.attachment)
  return result
}

/** Moderation uses club admin authentication independently from post ownership. */
export async function moderate(request: Request) {
  if (!(await isAdmin())) throw new MarketError(403, '관리자 권한이 필요합니다.')
  if (request.method === 'GET' || request.method === 'HEAD') return listPosts(true)
  const body = await jsonBody(request)
  if (request.method === 'DELETE') {
    const { id } = moderation.pick({ id: true }).parse(body)
    return remove(await find(id, true))
  }
  const { id, hidden } = moderation.parse(body)
  await update(await find(id, true), { hidden })
  return { ok: true }
}
