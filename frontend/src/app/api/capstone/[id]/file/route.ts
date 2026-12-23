import { respond } from '@/features/CapstoneMarket/server/http'
import { getAttachment } from '@/features/CapstoneMarket/server/posts'

export const dynamic = 'force-dynamic'

interface Context {
  params: { id: string }
}

export function GET(request: Request, { params }: Context) {
  return respond(request, () => getAttachment(params.id))
}
