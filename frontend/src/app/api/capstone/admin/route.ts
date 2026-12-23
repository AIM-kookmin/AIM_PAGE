import { respond } from '@/features/CapstoneMarket/server/http'
import { moderate } from '@/features/CapstoneMarket/server/posts'

export const dynamic = 'force-dynamic'

function handle(request: Request) {
  return respond(request, () => moderate(request))
}

export { handle as GET, handle as PATCH, handle as DELETE }
