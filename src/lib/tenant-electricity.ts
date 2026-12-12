import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export function toArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : value ? [value as T] : [];
}

// Read every page: a cumulative allowance must never use only recent transactions.
export async function tenantLedger(propertyId: string, residentId?: string, apartmentId?: string) {
  const rows: Tables<"ledger_transactions">[] = [];
  for (let offset = 0; ; offset += 500) {
    let request = supabase.from("ledger_transactions").select("*")
      .eq("property_id", propertyId).order("created_at", { ascending: false }).order("id")
      .range(offset, offset + 499);
    if (residentId) request = request.eq("resident_id", residentId);
    if (apartmentId) request = request.eq("apartment_id", apartmentId);
    const { data, error } = await request;
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < 500) return rows;
  }
}

export async function latestTenantReading(submeterId: string) {
  const { data, error } = await supabase.from("submeter_readings")
    .select("id, reading_kwh, captured_at, evidence_files(storage_path, original_filename, mime_type)")
    .eq("submeter_id", submeterId).not("confirmed_at", "is", null)
    .order("captured_at", { ascending: false }).order("id").limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

export type TenantReading = Awaited<ReturnType<typeof latestTenantReading>>;