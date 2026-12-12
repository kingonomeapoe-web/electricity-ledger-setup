import { useQuery } from "@tanstack/react-query";
import { Loader2, Zap, Home, Users, Gauge } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { formatKwh, formatDateTime } from "@/lib/audit";
import { cumulativeUnitLimit } from "@/lib/unit-limits";
import { tenantLedger, latestTenantReading } from "@/lib/tenant-electricity";
import { UnitSummary } from "@/components/UnitSummary";
import { SubmeterPanel } from "@/components/admin/SubmeterPanel";
import { QueryError } from "@/components/admin/QueryError";
import { useCurrentProfile } from "@/hooks/useAuth";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ResidentLoadPreview } from "@/components/admin/ResidentLoadPreview";

type ApartmentRow = {
  id: string;
  unit_name: string;
  submeters: Array<{ id: string; identifier: string; active: boolean }>;
  resident_accounts: Array<{
    id: string;
    resident_id: string;
    active: boolean;
    profiles: { full_name: string; email: string | null } | null;
  }>;
};

export function PropertyOverview({ propertyId }: { propertyId: string }) {
  const { user } = useCurrentProfile();
  const [captureId, setCaptureId] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["property-overview", propertyId],
    enabled: !!propertyId,
    queryFn: async () => {
      const [property, meter, apartments] = await Promise.all([
        supabase.from("properties").select("id, name, address").eq("id", propertyId).maybeSingle(),
        supabase
          .from("meters")
          .select("id, identifier, meter_number, provider")
          .eq("property_id", propertyId)
          .eq("meter_type", "prepaid_main")
          .eq("active", true)
          .maybeSingle(),
        supabase
          .from("apartments")
          .select(
            "id, unit_name, submeters(id, identifier, active), resident_accounts(id, resident_id, active, profiles!resident_accounts_resident_id_fkey(full_name, email))",
          )
          .eq("property_id", propertyId)
          .eq("active", true)
          .order("unit_name"),
      ]);

      if (property.error) throw property.error;
      if (meter.error) throw meter.error;
      if (apartments.error) throw apartments.error;

      let balance: { reading_kwh: number; captured_at: string; reading_kind: string } | null = null;
      if (meter.data) {
        const { data, error } = await supabase
          .from("central_meter_readings")
          .select("reading_kwh, captured_at, reading_kind")
          .eq("meter_id", meter.data.id)
          .order("captured_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        balance = data;
      }

      const toArray = <T,>(value: unknown): T[] =>
        Array.isArray(value) ? (value as T[]) : value ? [value as T] : [];

      const apartmentRows: ApartmentRow[] = (apartments.data ?? []).map((row) => {
        const raw = row as unknown as Record<string, unknown>;
        return {
          id: raw["id"] as string,
          unit_name: raw["unit_name"] as string,
          submeters: toArray<ApartmentRow["submeters"][number]>(raw["submeters"]),
          resident_accounts: toArray<Record<string, unknown>>(raw["resident_accounts"]).map(
            (account) => ({
              id: account["id"] as string,
              resident_id: account["resident_id"] as string,
              active: account["active"] as boolean,
              profiles:
                toArray<ApartmentRow["resident_accounts"][number]["profiles"]>(
                  account["profiles"],
                )[0] ?? null,
            }),
          ),
        };
      });

      const ledger = await tenantLedger(propertyId);
      const readings = await Promise.all(apartmentRows.map(async (apartment) => {
        const submeter = apartment.submeters.find((item) => item.active);
        return { apartmentId: apartment.id, reading: submeter ? await latestTenantReading(submeter.id) : null };
      }));

      return {
        ledger,
        readings,
        property: property.data,
        meter: meter.data,
        balance,
        apartments: apartmentRows,
      };
    },
  });

  if (query.isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading property data…
      </div>
    );
  }

  if (query.isError) {
    return (
      <QueryError title="Unable to load tenant status." error={query.error} onRetry={() => void query.refetch()} />
    );
  }

  const data = query.data;
  if (!data) return null;

  if (!data.property) {
    return (
      <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Your property has not been configured yet.
      </p>
    );
  }

  const residentCount = data.apartments.reduce(
    (total, apartment) => total + apartment.resident_accounts.filter((resident) => resident.active).length,
    0,
  );
  const submeterCount = data.apartments.reduce(
    (total, apartment) => total + apartment.submeters.filter((submeter) => submeter.active).length,
    0,
  );

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">{data.property.name}</h2>
        {data.property.address ? (
          <p className="mt-1 text-sm text-muted-foreground">{data.property.address}</p>
        ) : null}
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        <Tile icon={Zap} label="Central meter balance">
          {data.meter ? (
            data.balance ? (
              <>
                <p className="text-xl font-semibold">{formatKwh(data.balance.reading_kwh)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {data.balance.reading_kind} · {formatDateTime(data.balance.captured_at)}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No opening balance recorded yet.</p>
            )
          ) : (
            <p className="text-sm text-muted-foreground">No main prepaid meter configured.</p>
          )}
        </Tile>
        <Tile icon={Home} label="Apartments">
          <p className="text-xl font-semibold">{data.apartments.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">{submeterCount} submeters</p>
        </Tile>
        <Tile icon={Users} label="Residents">
          <p className="text-xl font-semibold">{residentCount}</p>
        </Tile>
      </div>

      {data.meter ? (
        <section className="rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold">Main prepaid meter</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.meter.identifier}
            {data.meter.meter_number ? ` · meter no. ${data.meter.meter_number}` : ""}
            {data.meter.provider ? ` · ${data.meter.provider}` : ""}
          </p>
        </section>
      ) : null}

      <ResidentLoadPreview key={propertyId} residents={data.apartments.flatMap((apartment) =>
        apartment.resident_accounts.filter((resident) => resident.active).map((resident) => ({
          id: resident.id,
          name: resident.profiles?.full_name || resident.profiles?.email || "Resident",
          apartment: apartment.unit_name,
          limit: cumulativeUnitLimit(data.ledger.filter((entry) => entry.apartment_id === apartment.id && entry.resident_id === resident.resident_id)),
        }))
      )} />

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Tenant master sheet</h3>
          <Link to="/review" className="text-sm font-medium text-primary underline">Review submitted receipts</Link>
        </div>
        {data.apartments.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No apartment has been created yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {data.apartments.map((apartment) => {
              const submeter = apartment.submeters.find((item) => item.active);
              const residents = apartment.resident_accounts.filter((resident) => resident.active);
              return (
                <li
                  key={apartment.id}
                  className="space-y-4 py-5"
                >
                  <div>
                    <p className="text-sm font-medium">{apartment.unit_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {residents.length > 0
                        ? residents
                            .map((resident) => resident.profiles?.full_name ?? resident.profiles?.email ?? "Resident")
                            .join(", ")
                        : "No resident linked."}
                    </p>
                  </div>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Gauge className="h-3.5 w-3.5" />
                    {submeter ? submeter.identifier : "No submeter has been assigned."}
                  </p>
                  {residents.length > 0 ? residents.map((resident) => (
                    <div key={resident.id} className="rounded-xl bg-muted/30 p-4">
                      {residents.length > 1 ? <p className="mb-3 text-sm font-medium">{resident.profiles?.full_name ?? "Resident"}</p> : null}
                      <UnitSummary
                        limit={cumulativeUnitLimit(data.ledger.filter((entry) => entry.apartment_id === apartment.id && entry.resident_id === resident.resident_id))}
                        reading={data.readings.find((item) => item.apartmentId === apartment.id)?.reading ?? null}
                      />
                    </div>
                  )) : <p className="text-xs text-muted-foreground">Link a resident to see their unit limit.</p>}
                  {submeter && user ? <>
                    <Button variant="outline" size="sm" onClick={() => setCaptureId(captureId === submeter.id ? null : submeter.id)}>{captureId === submeter.id ? "Close meter capture" : "Record meter photo & reading"}</Button>
                    {captureId === submeter.id ? <SubmeterPanel key={submeter.id} propertyId={propertyId} userId={user.id} initialSubmeterId={submeter.id} /> : null}
                  </> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function Tile({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Zap;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </p>
      <div className="mt-2">{children}</div>
    </div>
  );
}