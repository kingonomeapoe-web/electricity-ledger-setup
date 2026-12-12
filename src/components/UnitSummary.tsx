import { AlertTriangle } from "lucide-react";
import { EvidenceViewer } from "@/components/EvidenceViewer";
import { formatKwh, formatDateTime } from "@/lib/audit";
import { currentMeterPosition } from "@/lib/unit-limits";
import { toArray, type TenantReading } from "@/lib/tenant-electricity";

export function UnitSummary({ limit, reading }: { limit: number; reading: TenantReading }) {
  const evidence = toArray<{ storage_path: string; original_filename: string | null; mime_type: string | null }>(reading?.evidence_files)[0];
  const position = reading ? currentMeterPosition(limit, Number(reading.reading_kwh), reading.captured_at, Boolean(evidence?.storage_path)) : null;
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div><p className="text-xs text-muted-foreground">Cumulative unit limit</p><p className="mt-1 text-2xl font-semibold tabular-nums">{formatKwh(limit)}</p></div>
        <div><p className="text-xs text-muted-foreground">{reading && !position ? "Historical confirmed reading" : "Latest confirmed reading"}</p><p className="mt-1 text-xl font-semibold tabular-nums">{reading ? formatKwh(reading.reading_kwh) : "Not recorded"}</p></div>
        <div><p className="text-xs text-muted-foreground">{position?.status === "shortfall" ? "Shortfall" : "Remaining units"}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${position && position.status !== "within_limit" ? "text-destructive" : "text-foreground"}`}>{position ? formatKwh(position.amount) : "Awaiting meter read"}</p></div>
      </div>
      {position && position.status !== "within_limit" ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {position.status === "shortfall" ? `You owe ${formatKwh(position.amount)} in units. Your physical meter reading exceeds your present unit limit. Buy more units to cover this shortfall.` : `Low units: ${formatKwh(position.amount)} remaining. Please buy more units.`}
        </p>
      ) : null}
      {reading ? <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{position ? "Meter snapshot" : "Historical meter snapshot"} · {formatDateTime(reading.captured_at)}</span>{evidence ? <EvidenceViewer storagePath={evidence.storage_path} filename={evidence.original_filename} mimeType={evidence.mime_type} label={position ? "Latest meter photo" : "Historical meter photo"} /> : <span>No photo attached.</span>}</div> : null}
      {!position ? <p className="text-xs text-muted-foreground">Awaiting a confirmed meter photo and physical reading from this month. Older readings are kept for reference, not used to calculate remaining units or units owing.</p> : null}
      <p className="text-xs text-muted-foreground">This limit is informational and does not shut off electricity. Remaining units are based on this month's confirmed snapshot, not a live meter feed.</p>
    </div>
  );
}