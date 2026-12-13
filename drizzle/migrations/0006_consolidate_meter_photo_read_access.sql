ALTER POLICY evidence_select ON public.evidence_files USING (
  uploaded_by = (select auth.uid())
  OR public.is_property_admin(property_id)
  OR (
    evidence_type = 'submeter_reading'::public.evidence_type
    AND EXISTS (
      SELECT 1
      FROM public.submeter_readings r
      JOIN public.submeters sm ON sm.id = r.submeter_id
      JOIN public.apartments a ON a.id = sm.apartment_id
      JOIN public.resident_accounts ra ON ra.apartment_id = a.id
      WHERE r.evidence_id = evidence_files.id
        AND r.confirmed_at IS NOT NULL
        AND a.property_id = evidence_files.property_id
        AND ra.property_id = a.property_id
        AND ra.resident_id = (select auth.uid())
        AND ra.active = true
    )
  )
);
DROP POLICY evidence_select_own_confirmed_submeter ON public.evidence_files;