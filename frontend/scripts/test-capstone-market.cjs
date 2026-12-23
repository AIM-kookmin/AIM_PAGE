const { before, after, beforeEach, afterEach, test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

const db = new PGlite()
const consume = () => db.query("SELECT public.consume_capstone_limit('test-key', 2) AS allowed")
  .then(({ rows }) => rows[0].allowed)

before(async () => {
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets (
      id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
    );
    CREATE TABLE storage.objects (bucket_id text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    GRANT USAGE ON SCHEMA storage TO anon, authenticated;
    GRANT ALL ON storage.objects TO anon, authenticated;
    CREATE POLICY overly_broad ON storage.objects FOR ALL USING (true) WITH CHECK (true);
    INSERT INTO storage.objects VALUES ('capstone-files'), ('other');
  `)
  const migration = readFileSync(join(__dirname, '../../supabase/migrations/00028_capstone_market.sql'), 'utf8')
  await db.exec(migration)
  await db.exec(migration)
})
after(async () => db.close())
beforeEach(async () => db.exec('BEGIN'))
afterEach(async () => db.exec('ROLLBACK'))

for (const role of ['anon', 'authenticated']) {
  for (const sql of [
    'SELECT * FROM public.capstone_posts',
    "INSERT INTO public.capstone_posts (draft, verifier) VALUES ('{}', 'secret')",
    'SELECT * FROM public.capstone_limits',
    "SELECT public.consume_capstone_limit('test', 1)",
    "INSERT INTO storage.objects VALUES ('capstone-files')",
  ]) {
    test(`${role} is denied ${sql}`, async () => {
      await db.exec(`SET LOCAL ROLE ${role}`)
      await assert.rejects(db.exec(sql), { code: '42501' })
    })
  }
  test(`${role} cannot access stored attachments through other policies`, async () => {
    await db.exec(`SET LOCAL ROLE ${role}`)
    const { rows } = await db.query('SELECT * FROM storage.objects')
    assert.deepEqual(rows, [{ bucket_id: 'other' }])
  })
}

test('service role can create posts and consume the shared quota until it expires', async () => {
  await db.exec('SET LOCAL ROLE service_role')
  const { rows } = await db.query("INSERT INTO public.capstone_posts (draft, verifier) VALUES ('{}', 'hash') RETURNING hidden, status")
  assert.deepEqual(rows, [{ hidden: false, status: 'open' }])
  assert.equal(await consume(), true)
  assert.equal(await consume(), true)
  assert.equal(await consume(), false)
  await db.exec("UPDATE public.capstone_limits SET started_at = now() - interval '11 minutes'")
  assert.equal(await consume(), true)
})

test('database rejects credentials mistakenly copied into the draft', async () => {
  await assert.rejects(db.exec(`INSERT INTO public.capstone_posts (draft, verifier)
    VALUES ('{"studentId":"12345678"}', 'hash')`), { code: '23514' })
})
