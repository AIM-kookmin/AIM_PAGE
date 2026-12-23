import { respond } from '@/features/CapstoneMarket/server/http'
import { getPost, managePost } from '@/features/CapstoneMarket/server/posts'

export const dynamic = 'force-dynamic'

interface Context {
  params: { id: string }
}

export function GET(request: Request, { params }: Context) {
  return respond(request, () => getPost(params.id))
}

export function PATCH(request: Request, { params }: Context) {
  return respond(request, () => managePost(request, params.id))
}

export const DELETE = PATCH
