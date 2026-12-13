CREATE POLICY evidence_select_own_confirmed_submeter
ON public.evidence_files
FOR SELECT TO authenticated
USING (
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
      AND ra.resident_id = auth.uid()
      AND ra.active = true
  )
);