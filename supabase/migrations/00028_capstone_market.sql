-- The Next.js API is the only client. There are no club membership requirements.
CREATE TABLE IF NOT EXISTS public.capstone_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft jsonb NOT NULL CHECK (
    jsonb_typeof(draft) = 'object'
    AND NOT draft ?| ARRAY['credentials', 'studentId', 'password', 'verifier']
  ),
  verifier text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'talking', 'closed')),
  hidden boolean NOT NULL DEFAULT false,
  attachment jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS capstone_posts_latest ON public.capstone_posts (created_at DESC);

-- Keys are one-way digests, never raw IP addresses or student numbers.
CREATE TABLE IF NOT EXISTS public.capstone_limits (
  key text PRIMARY KEY,
  started_at timestamptz NOT NULL,
  hits integer NOT NULL
);
CREATE INDEX IF NOT EXISTS capstone_limit_age ON public.capstone_limits (started_at);
ALTER TABLE public.capstone_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.capstone_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.capstone_posts, public.capstone_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.capstone_posts, public.capstone_limits TO service_role;

-- Atomic across serverless instances. Lockouts expire even when requests continue.
CREATE OR REPLACE FUNCTION public.consume_capstone_limit(p_key text, p_max integer)
RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  attempts integer;
BEGIN
  DELETE FROM public.capstone_limits WHERE started_at < now() - interval '1 hour';
  INSERT INTO public.capstone_limits AS previous (key, started_at, hits)
  VALUES (p_key, now(), 1)
  ON CONFLICT (key) DO UPDATE SET
    hits = CASE WHEN previous.started_at < now() - interval '10 minutes'
      THEN 1 ELSE previous.hits + 1 END,
    started_at = CASE WHEN previous.started_at < now() - interval '10 minutes'
      THEN now() ELSE previous.started_at END
  RETURNING hits INTO attempts;
  RETURN attempts <= p_max;
END
$$;
REVOKE ALL ON FUNCTION public.consume_capstone_limit(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_capstone_limit(text, integer) TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('capstone-files', 'capstone-files', false, 3145728,
        ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false,
  file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Restrict this bucket even if a different feature grants broad storage access.
DROP POLICY IF EXISTS capstone_private_files ON storage.objects;
CREATE POLICY capstone_private_files ON storage.objects AS RESTRICTIVE
  FOR ALL TO anon, authenticated
  USING (bucket_id <> 'capstone-files')
  WITH CHECK (bucket_id <> 'capstone-files');
