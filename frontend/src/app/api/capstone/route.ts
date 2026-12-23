import { respond } from '@/features/CapstoneMarket/server/http'
import { createPost, listPosts } from '@/features/CapstoneMarket/server/posts'

export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  return respond(request, () => listPosts())
}

export function POST(request: Request) {
  return respond(request, () => createPost(request))
}
