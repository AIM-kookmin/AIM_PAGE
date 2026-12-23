/** @jest-environment node */

import { getSupabaseAdmin } from '../admin'

jest.mock('server-only', () => ({}), { virtual: true })

it('opts privileged database and file reads out of the Next.js fetch cache', async () => {
  const previous = process.env
  process.env = {
    ...previous,
    NEXT_PUBLIC_SUPABASE_URL: 'https://example.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'local-test',
  }
  const request = jest.spyOn(global, 'fetch').mockImplementation(async () => Response.json([]))
  try {
    const client = getSupabaseAdmin()
    await client.from('member_profiles').select('id')
    await client.storage.from('capstone-files').download('attachment')
    expect(request).toHaveBeenCalledTimes(2)
    for (const [, init] of request.mock.calls) expect(init?.cache).toBe('no-store')
  } finally {
    request.mockRestore()
    process.env = previous
  }
})
