import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CapstoneDraft, CapstonePost } from '@/entities/capstone'
import { getSupabaseAdmin } from '@/shared/api/supabase/admin'

export interface StoredFile {
  path: string
  name: string
  size: number
}

export interface PostRow {
  id: string
  draft: CapstoneDraft
  verifier: string
  status: CapstonePost['status']
  hidden: boolean
  attachment: StoredFile | null
  created_at: string
  updated_at: string
}

interface MarketDatabase {
  public: {
    Tables: {
      capstone_posts: {
        Row: Required<PostRow>
        Insert: Pick<PostRow, 'draft' | 'verifier' | 'attachment'>
        Update: Partial<Omit<PostRow, 'id' | 'created_at' | 'verifier'>>
        Relationships: []
      }
    }
    Functions: {
      consume_capstone_limit: {
        Args: { p_key: string; p_max: number }
        Returns: boolean
      }
    }
    Views: Record<string, never>
  }
}

/** Limit the service client to the schema supplied by migration 00028. */
export function marketDatabase() {
  return getSupabaseAdmin() as unknown as SupabaseClient<MarketDatabase>
}
