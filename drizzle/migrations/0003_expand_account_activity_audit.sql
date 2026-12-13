ALTER TABLE public.account_access_events
  ADD COLUMN page_path text,
  ADD COLUMN action_name text,
  ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.account_access_events
  DROP CONSTRAINT account_access_events_event_type_check;

ALTER TABLE public.account_access_events
  ADD CONSTRAINT account_access_events_event_type_check
  CHECK (event_type IN ('sign_in', 'sign_out', 'page_view', 'action'));

ALTER TABLE public.account_access_events
  DROP CONSTRAINT account_access_events_session_event_unique;

CREATE UNIQUE INDEX account_access_events_session_access_unique
ON public.account_access_events (user_id, session_key, event_type)
WHERE event_type IN ('sign_in', 'sign_out');

COMMENT ON TABLE public.account_access_events IS
  'Immutable account access, page visits, and completed user actions for property administrators.';

CREATE OR REPLACE FUNCTION public.record_user_activity_event(
  p_event_type text,
  p_session_key text,
  p_page_path text DEFAULT NULL,
  p_action_name text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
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
    RAISE EXCEPTION 'You must be signed in to record activity';
  END IF;

  IF p_event_type NOT IN ('page_view', 'action') THEN
    RAISE EXCEPTION 'Unsupported user activity event';
  END IF;

  IF p_session_key IS NULL OR length(p_session_key) < 16 OR length(p_session_key) > 100 THEN
    RAISE EXCEPTION 'Invalid activity session identifier';
  END IF;

  IF p_event_type = 'page_view' AND (
    p_page_path IS NULL OR left(p_page_path, 1) <> '/' OR length(p_page_path) > 300
  ) THEN
    RAISE EXCEPTION 'A valid same-origin page path is required';
  END IF;

  IF p_event_type = 'action' AND (
    p_action_name IS NULL OR p_action_name !~ '^[a-z][a-z0-9_]{1,80}$'
  ) THEN
    RAISE EXCEPTION 'A valid action name is required';
  END IF;

  IF octet_length(coalesce(p_metadata, '{}'::jsonb)::text) > 4096 THEN
    RAISE EXCEPTION 'Activity details are too large';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;

  INSERT INTO public.account_access_events (
    user_id, full_name, email, event_type, session_key,
    user_agent, page_path, action_name, metadata
  ) VALUES (
    v_user_id,
    v_profile.full_name,
    v_profile.email,
    p_event_type,
    p_session_key,
    NULL,
    left(p_page_path, 300),
    p_action_name,
    coalesce(p_metadata, '{}'::jsonb)
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_user_activity_event(text, text, text, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_user_activity_event(text, text, text, text, jsonb) TO authenticated, service_role;