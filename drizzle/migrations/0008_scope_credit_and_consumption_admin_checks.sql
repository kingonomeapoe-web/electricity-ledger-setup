DO $$
DECLARE v_sql text; v_guard text;
BEGIN
 SELECT pg_get_functiondef('public.confirm_central_meter_credit(uuid,numeric,numeric,numeric,uuid,uuid,text)'::regprocedure) INTO v_sql;
 v_guard := E'  if not public.is_admin() then\n    raise exception ''Only an administrator can confirm a central meter credit'';\n  end if;';
 IF position(v_guard in v_sql)=0 THEN RAISE EXCEPTION 'Expected central-credit authorization guard not found'; END IF;
 IF position('public.is_property_admin(v_payment.property_id)' in v_sql)=0 THEN RAISE EXCEPTION 'Property authorization guard is required'; END IF;
 EXECUTE replace(v_sql,v_guard,'');
 SELECT pg_get_functiondef('public.post_confirmed_submeter_consumption(uuid)'::regprocedure) INTO v_sql;
 v_guard := E'  if not public.is_admin() then\n    raise exception ''Only an administrator can post submeter consumption'';\n  end if;';
 IF position(v_guard in v_sql)=0 THEN RAISE EXCEPTION 'Expected consumption authorization guard not found'; END IF;
 v_sql := replace(v_sql,v_guard,'');
 v_guard := '  select * into v_apartment from public.apartments where id = v_submeter.apartment_id;';
 IF position(v_guard in v_sql)=0 THEN RAISE EXCEPTION 'Expected apartment lookup not found'; END IF;
 EXECUTE replace(v_sql,v_guard,v_guard || E'\n  if not public.is_property_admin(v_apartment.property_id) then\n    raise exception ''Only an administrator of this property can post submeter consumption'';\n  end if;');
END $$;