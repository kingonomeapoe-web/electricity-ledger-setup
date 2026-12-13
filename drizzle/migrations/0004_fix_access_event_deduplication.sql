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
  ON CONFLICT (user_id, session_key, event_type)
    WHERE event_type IN ('sign_in', 'sign_out')
    DO NOTHING
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_account_access_event(text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_account_access_event(text, text, text) TO authenticated, service_role;