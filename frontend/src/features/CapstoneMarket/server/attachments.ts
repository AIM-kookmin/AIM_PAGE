import 'server-only'
import { randomUUID } from 'node:crypto'
import { validateAttachment } from '@/entities/capstone'
import { marketDatabase, type StoredFile } from './database'
import { MarketError } from './http'

const storage = () => marketDatabase().storage.from('capstone-files')

function matchesSignature(mime: string, head: Buffer) {
  switch (mime) {
    case 'application/pdf':
      return head.toString('latin1', 0, 5) === '%PDF-'
    case 'image/png':
      return head.toString('hex', 0, 8) === '89504e470d0a1a0a'
    case 'image/jpeg':
      return head.toString('hex', 0, 3) === 'ffd8ff'
    case 'image/webp':
      return head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP'
    default:
      return false
  }
}

/** Private object paths are independent of any names supplied by visitors. */
export async function upload(file: File): Promise<StoredFile> {
  const message = validateAttachment(file)
  if (message) throw new MarketError(400, message)
  const header = Buffer.from(await file.slice(0, 12).arrayBuffer())
  if (!matchesSignature(file.type, header)) {
    throw new MarketError(400, '파일 내용과 형식이 일치하지 않습니다.')
  }
  const path = randomUUID()
  const { error } = await storage().upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw error
  return { name: file.name, size: file.size, path }
}

/** A cleanup failure must not report an already committed post update as failed. */
export async function discard(file: StoredFile | null) {
  if (!file) return
  try {
    const { error } = await storage().remove([file.path])
    if (error) throw error
  } catch {
    console.error('[capstone] private attachment cleanup failed')
  }
}

/** Proxy the file so a hidden or deleted post never has a reusable public URL. */
export async function download(file: StoredFile) {
  const { data, error } = await storage().download(file.path)
  if (error || !data) throw new MarketError(404, '첨부 파일을 찾을 수 없습니다.')
  const filename = encodeURIComponent(file.name).replace(/'/g, '%27')
  return new Response(data, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename*=UTF-8''${filename}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}
