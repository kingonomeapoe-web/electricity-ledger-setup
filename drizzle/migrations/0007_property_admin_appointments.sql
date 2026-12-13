CREATE TABLE public.user_roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role public.app_role NOT NULL,
 UNIQUE(user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
INSERT INTO public.user_roles(user_id, role) SELECT id, 'admin'::public.app_role FROM public.profiles WHERE role='admin' AND active=true;
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id WHERE r.user_id=(select auth.uid()) AND r.role='admin' AND p.active=true);
$$;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;
CREATE POLICY user_roles_select ON public.user_roles FOR SELECT TO authenticated USING(user_id=(select auth.uid()) OR (select public.is_admin()));
COMMENT ON COLUMN public.profiles.role IS 'DEPRECATED for authorization: system authority uses public.user_roles; property authority uses public.property_members.';
CREATE OR REPLACE FUNCTION public.is_property_admin(p_property_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_admin() OR EXISTS(SELECT 1 FROM public.property_members pm JOIN public.profiles p ON p.id=pm.user_id WHERE pm.property_id=p_property_id AND pm.user_id=(select auth.uid()) AND pm.active AND pm.role IN ('owner_admin','admin') AND p.active);
$$;
REVOKE EXECUTE ON FUNCTION public.is_property_admin(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_property_admin(uuid) TO authenticated, service_role;
DROP POLICY profiles_admin_manage ON public.profiles;
ALTER POLICY profiles_select_self ON public.profiles USING(id=(select auth.uid()) OR (select public.can_view_account_access(id)));
CREATE POLICY profiles_superadmin_insert ON public.profiles FOR INSERT TO authenticated WITH CHECK((select public.is_admin()));
CREATE POLICY profiles_superadmin_update ON public.profiles FOR UPDATE TO authenticated USING((select public.is_admin())) WITH CHECK((select public.is_admin()));
CREATE POLICY profiles_superadmin_delete ON public.profiles FOR DELETE TO authenticated USING((select public.is_admin()));
DROP POLICY property_members_admin_manage ON public.property_members;
REVOKE INSERT, UPDATE, DELETE ON public.property_members FROM authenticated, anon;
ALTER POLICY property_members_select ON public.property_members USING(user_id=(select auth.uid()) OR public.is_property_admin(property_id));
CREATE INDEX IF NOT EXISTS property_members_apartment_idx ON public.property_members(apartment_id);
CREATE INDEX IF NOT EXISTS resident_accounts_apartment_idx ON public.resident_accounts(apartment_id);
CREATE OR REPLACE FUNCTION public.appoint_property_admin(p_property_id uuid, p_email text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_user uuid; v_member uuid; v_old jsonb;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Only the superadmin can appoint property administrators'; END IF;
 PERFORM 1 FROM public.properties WHERE id=p_property_id AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active property not found'; END IF;
 SELECT id INTO v_user FROM public.profiles WHERE lower(email)=lower(trim(p_email)) AND active;
 IF v_user IS NULL THEN RAISE EXCEPTION 'No active account found. Ask this person to create an account first.'; END IF;
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=v_user AND role='admin') THEN RAISE EXCEPTION 'This account is already a superadmin; its access cannot be changed here'; END IF;
 SELECT to_jsonb(pm) INTO v_old FROM public.property_members pm WHERE property_id=p_property_id AND user_id=v_user FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.property_members WHERE property_id=p_property_id AND user_id=v_user AND role IN ('resident','owner_admin')) OR EXISTS(SELECT 1 FROM public.resident_accounts WHERE property_id=p_property_id AND resident_id=v_user AND active) THEN RAISE EXCEPTION 'Use a separate admin account; existing resident or owner access must remain unchanged'; END IF;
 INSERT INTO public.property_members(property_id,user_id,role,active) VALUES(p_property_id,v_user,'admin',true)
 ON CONFLICT(property_id,user_id) DO UPDATE SET role='admin',active=true,apartment_id=NULL RETURNING id INTO v_member;
 PERFORM public.log_admin_audit(p_property_id,'PROPERTY_ADMIN_APPOINTED','property_member',v_member,v_old,jsonb_build_object('user_id',v_user,'role','admin','active',true),jsonb_build_object('scope','assigned_property_only'));
 RETURN v_member;
END; $$;
CREATE OR REPLACE FUNCTION public.remove_property_admin(p_property_id uuid, p_user_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_member uuid; v_old jsonb;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Only the superadmin can remove property administrators'; END IF;
 PERFORM 1 FROM public.properties WHERE id=p_property_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_user_id AND role='admin') THEN RAISE EXCEPTION 'Superadmin access cannot be removed here'; END IF;
 SELECT id,to_jsonb(pm) INTO v_member,v_old FROM public.property_members pm WHERE property_id=p_property_id AND user_id=p_user_id AND role='admin' AND active FOR UPDATE;
 IF v_member IS NULL THEN RAISE EXCEPTION 'Active property administrator not found'; END IF;
 UPDATE public.property_members SET active=false WHERE id=v_member;
 PERFORM public.log_admin_audit(p_property_id,'PROPERTY_ADMIN_REMOVED','property_member',v_member,v_old,jsonb_build_object('user_id',p_user_id,'role','admin','active',false),'{}'::jsonb);
 RETURN v_member;
END; $$;
REVOKE EXECUTE ON FUNCTION public.appoint_property_admin(uuid,text), public.remove_property_admin(uuid,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.appoint_property_admin(uuid,text), public.remove_property_admin(uuid,uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.can_view_property_activity(p_target_user_id uuid,p_metadata jsonb) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_admin() OR (public.can_view_account_access(p_target_user_id)
 AND NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_target_user_id AND role='admin')
 AND (coalesce(p_metadata->>'propertyId','')='' OR EXISTS(SELECT 1 FROM public.property_members WHERE user_id=(select auth.uid()) AND active AND role IN ('owner_admin','admin') AND property_id::text=p_metadata->>'propertyId')));
$$;
REVOKE EXECUTE ON FUNCTION public.can_view_property_activity(uuid,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.can_view_property_activity(uuid,jsonb) TO authenticated,service_role;
ALTER POLICY account_access_events_admin_select ON public.account_access_events USING(public.can_view_property_activity(user_id,metadata));