CREATE TABLE public.account_access_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id),
  full_name text,
  email text,
  event_type text NOT NULL CHECK (event_type IN ('sign_in', 'sign_out')),
  session_key text NOT NULL,
  user_agent text,
  occurred_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT account_access_events_session_event_unique
    UNIQUE (user_id, session_key, event_type)
);

GRANT SELECT ON public.account_access_events TO authenticated;
GRANT ALL ON public.account_access_events TO service_role;

ALTER TABLE public.account_access_events ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_view_account_access(p_target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin() OR EXISTS (
    SELECT 1
    FROM public.property_members viewer
    JOIN public.property_members subject
      ON subject.property_id = viewer.property_id
    WHERE viewer.user_id = (select auth.uid())
      AND viewer.active = true
      AND viewer.role IN ('owner_admin', 'admin')
      AND subject.user_id = p_target_user_id
      AND subject.active = true
  );
$$;

REVOKE EXECUTE ON FUNCTION public.can_view_account_access(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_view_account_access(uuid) TO authenticated, service_role;

CREATE POLICY account_access_events_admin_select
ON public.account_access_events
FOR SELECT
TO authenticated
USING ((select public.can_view_account_access(user_id)));

CREATE OR REPLACE FUNCTION public.record_account_access_event(
  p_event_type text,
  p_session_key text,
  p_user_agent text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := (select auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to record account access';
  END IF;

  IF p_event_type NOT IN ('sign_in', 'sign_out') THEN
    RAISE EXCEPTION 'Unsupported account access event';
  END IF;

  IF p_session_key IS NULL OR length(p_session_key) < 16 OR length(p_session_key) > 100 THEN
    RAISE EXCEPTION 'Invalid access session identifier';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;

  INSERT INTO public.account_access_events (
    user_id, full_name, email, event_type, session_key, user_agent
  ) VALUES (
    v_user_id,
    v_profile.full_name,
    v_profile.email,
    p_event_type,
    p_session_key,
    left(p_user_agent, 500)
  )
  ON CONFLICT (user_id, session_key, event_type) DO NOTHING
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_account_access_event(text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_account_access_event(text, text, text) TO authenticated, service_role;

CREATE INDEX account_access_events_user_time_idx
ON public.account_access_events (user_id, occurred_at DESC);

CREATE INDEX account_access_events_time_idx
ON public.account_access_events (occurred_at DESC);

CREATE TRIGGER trg_account_access_immutable_update
BEFORE UPDATE ON public.account_access_events
FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();

CREATE TRIGGER trg_account_access_immutable_delete
BEFORE DELETE ON public.account_access_events
FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();