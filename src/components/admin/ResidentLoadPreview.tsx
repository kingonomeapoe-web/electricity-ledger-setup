import { useState } from "react";
import { previewUnitLoad } from "@/lib/unit-limits";
import { formatKwh } from "@/lib/audit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ResidentOption = { id: string; name: string; apartment: string; limit: number };

export function ResidentLoadPreview({ residents }: { residents: ResidentOption[] }) {
  const [residentId, setResidentId] = useState("");
  const [amount, setAmount] = useState("");
  const [units, setUnits] = useState("");
  const resident = residents.find((item) => item.id === residentId);
  const preview = resident ? previewUnitLoad(resident.limit, amount, units) : null;

  return (
    <section aria-labelledby="resident-load-title" className="rounded-xl border border-border bg-card p-5">
      <h3 id="resident-load-title" className="text-sm font-semibold">Resident load calculator</h3>
      <p className="mt-1 text-sm text-muted-foreground">Select a resident and enter the amount and units loaded. Both unit limits calculate automatically.</p>
      {residents.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Link a resident to an apartment in Property setup first.</p> : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="load-resident">Resident</Label>
            <select id="load-resident" value={residentId} onChange={(event) => {
              setResidentId(event.target.value);
              setAmount("");
              setUnits("");
            }} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Select a resident</option>
              {residents.map((item) => <option key={item.id} value={item.id}>{item.name} — {item.apartment}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="load-amount">Amount loaded (₦)</Label>
            <Input id="load-amount" type="number" inputMode="decimal" min="0.01" step="0.01" disabled={!resident} value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="load-units">Number of units (kWh)</Label>
            <Input id="load-units" type="number" inputMode="decimal" min="0.001" step="0.001" disabled={!resident} value={units} onChange={(event) => setUnits(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="load-previous">Previous unit limit (kWh)</Label>
            <Input id="load-previous" readOnly value={resident ? formatKwh(resident.limit) : ""} placeholder="Select a resident" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="load-present">Present unit limit (kWh)</Label>
            <Input id="load-present" readOnly value={preview ? formatKwh(preview.presentLimit) : ""} placeholder="Enter amount and units" />
          </div>
          {resident && (amount || units) && !preview ? <p role="status" className="text-sm text-destructive sm:col-span-2">Enter a positive amount and a positive number of units.</p> : null}
        </div>
      )}
      <p className="mt-4 text-xs text-muted-foreground">Preview only — this does not save a load or credit a resident. Confirm the submitted receipt through Review to update their actual limit.</p>
    </section>
  );
}