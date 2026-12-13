import { useQuery } from "@tanstack/react-query";
import { Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EvidenceViewer } from "@/components/EvidenceViewer";
import { supabase } from "@/integrations/supabase/client";
import { formatDateTime, formatKwh } from "@/lib/audit";
import { toArray } from "@/lib/tenant-electricity";

export function ResidentCentralMeter({ propertyId }: { propertyId: string }) {
  const query = useQuery({
    queryKey: ["resident-central-meter", propertyId],
    queryFn: async () => {
      const { data: meter, error: meterError } = await supabase.from("meters")
        .select("id, identifier").eq("property_id", propertyId)
        .eq("meter_type", "prepaid_main").eq("active", true).maybeSingle();
      if (meterError) throw meterError;
      if (!meter) return null;
      const { data: reading, error } = await supabase.from("central_meter_readings")
        .select("id, reading_kwh, captured_at, evidence_files(storage_path, original_filename, mime_type)")
        .eq("meter_id", meter.id).not("confirmed_at", "is", null)
        .order("captured_at", { ascending: false }).order("id").limit(1).maybeSingle();
      if (error) throw error;
      return { meter, reading };
    },
  });
  const reading = query.data?.reading;
  const photo = toArray<{ storage_path: string; original_filename: string | null; mime_type: string | null }>(reading?.evidence_files)[0];

  return (
    <section aria-label="Property central meter" className="mt-6 rounded-2xl border border-border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Zap className="h-4 w-4 text-primary" /> Property central meter</h2>
        <Button type="button" variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>Refresh central meter</Button>
      </div>
      {query.isPending ? <p className="text-sm text-muted-foreground">Loading the central meter snapshot…</p>
        : query.isError ? <p role="alert" className="text-sm text-destructive">Unable to load the central meter. Please try refreshing.</p>
        : !query.data ? <p className="text-sm text-muted-foreground">No active central meter configured for this property yet.</p>
        : !reading ? <p className="text-sm text-muted-foreground">Awaiting a confirmed central meter reading.</p>
        : <div className="space-y-3">
          <div><p className="text-xs text-muted-foreground">Latest confirmed central meter reading</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatKwh(reading.reading_kwh)}</p></div>
          <p className="text-xs text-muted-foreground">{query.data.meter.identifier} · Captured {formatDateTime(reading.captured_at)}</p>
          {photo?.storage_path ? <EvidenceViewer storagePath={photo.storage_path} filename={photo.original_filename} mimeType={photo.mime_type} label="View central meter photo" /> : <p className="text-xs text-muted-foreground">No photo attached to this confirmed reading.</p>}
        </div>}
      <p className="mt-3 text-xs text-muted-foreground">Shared with residents of your property. This is the building meter’s latest confirmed snapshot, not a live feed or your personal unit balance.</p>
    </section>
  );
}