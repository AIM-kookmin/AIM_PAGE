import 'server-only'
import { z } from 'zod'
import { credentialsSchema, draftSchema, MARKET_DEADLINE, MAX_FILE_BYTES } from '@/entities/capstone'

const formSchema = z
  .object({
    credentials: credentialsSchema,
    draft: draftSchema,
    removeAttachment: z.boolean().optional(),
  })
  .strict()

export class MarketError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

/** Do not cache private downloads, contact data, or hidden rows via Next or a CDN. */
export async function respond(request: Request, handler: () => Promise<unknown>) {
  const headers = { 'Cache-Control': 'private, no-store' }
  try {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      const url = new URL(request.url)
      const host = request.headers.get('host') ?? url.host
      const origin = request.headers.get('origin')
      if (origin !== `${url.protocol}//${host}` || request.headers.get('sec-fetch-site') === 'cross-site') {
        throw new MarketError(403, '같은 사이트에서만 요청할 수 있습니다.')
      }
    }
    const result = await handler()
    if (result instanceof Response) return result
    return Response.json(result, { headers, status: request.method === 'POST' ? 201 : 200 })
  } catch (error) {
    // Never echo SDK errors, SQL details, validation inputs, or upload paths.
    const failure =
      error instanceof MarketError
        ? error
        : error instanceof z.ZodError
          ? new MarketError(400, '입력한 내용을 확인해 주세요.')
          : new MarketError(503, '장터에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.')
    return Response.json({ error: failure.message }, { headers, status: failure.status })
  }
}

/** Enforce the deadline on the server, independent of the browser's clock. */
export function requireRecruitingPeriod() {
  if (Date.now() >= Date.parse(MARKET_DEADLINE)) {
    throw new MarketError(409, '신청 기한이 지나 새 모집을 시작할 수 없습니다.')
  }
}

// Count bytes on the stream as well, including requests without Content-Length.
function body(request: Request, mime: string, maxBytes: number) {
  const type = request.headers.get('content-type') ?? ''
  if (!request.body || type.split(';')[0].trim().toLowerCase() !== mime) {
    throw new MarketError(400, '요청 형식이 올바르지 않습니다.')
  }
  const tooLarge = new MarketError(413, '요청 용량이 너무 큽니다.')
  if (Number(request.headers.get('content-length')) > maxBytes) throw tooLarge
  let bytes = 0
  const stream = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength
        if (bytes > maxBytes) throw tooLarge
        controller.enqueue(chunk)
      },
    }),
  )
  return new Response(stream, { headers: { 'Content-Type': type } })
}

function malformed(error: unknown): never {
  if (error instanceof MarketError) throw error
  throw new MarketError(400, '요청 내용을 읽을 수 없습니다.')
}

export async function jsonBody(request: Request): Promise<unknown> {
  return body(request, 'application/json', 4096).json().catch(malformed)
}

/** A draft and credentials are submitted once, with at most one file. */
export async function readDraft(request: Request) {
  const form = await body(request, 'multipart/form-data', MAX_FILE_BYTES + 65536)
    .formData()
    .catch(malformed)
  const payload = form.get('payload')
  const file = form.get('file')
  if (
    typeof payload !== 'string' ||
    payload.length > 32768 ||
    typeof file === 'string' ||
    form.getAll('file').length > 1 ||
    form.getAll('payload').length !== 1 ||
    Array.from(form.keys()).some(key => key !== 'payload' && key !== 'file')
  ) {
    throw new MarketError(400, '글 한 건에 파일 한 개만 첨부할 수 있습니다.')
  }
  let data: unknown
  try {
    data = JSON.parse(payload)
  } catch (error) {
    malformed(error)
  }
  return { ...formSchema.parse(data), file }
}
