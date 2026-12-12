export type UnitLimitEntry = {
  transaction_type: string;
  units_kwh: number;
};

const LIMIT_TRANSACTION_TYPES = new Set([
  "opening_balance",
  "credit",
  "adjustment",
  "reversal",
  "correction",
]);

export const LOW_UNITS_WARNING_KWH = 10;

function roundKwh(value: number) {
  return Math.round(value * 1000) / 1000;
}

export function cumulativeUnitLimit(entries: UnitLimitEntry[]) {
  return roundKwh(
    entries.reduce(
      (total, entry) =>
        LIMIT_TRANSACTION_TYPES.has(entry.transaction_type) ? total + Number(entry.units_kwh) : total,
      0,
    ),
  );
}

export function previewUnitLoad(previousLimit: number, amountNaira: string, unitsKwh: string) {
  const amount = Number(amountNaira);
  const units = Number(unitsKwh);
  if (!Number.isFinite(previousLimit) || !Number.isFinite(amount) || amount <= 0 ||
      !Number.isFinite(units) || units <= 0) return null;
  return { amountNaira: amount, unitsKwh: units, previousLimit, presentLimit: roundKwh(previousLimit + units) };
}

export function unitPosition(limit: number, reading: number) {
  const difference = roundKwh(limit - reading);

  if (difference < 0) {
    return { status: "shortfall" as const, amount: Math.abs(difference) };
  }

  if (difference <= LOW_UNITS_WARNING_KWH) {
    return { status: "low" as const, amount: difference };
  }

  return { status: "within_limit" as const, amount: difference };
}

// The property's calendar month is Nigeria's, independent of the viewer's timezone.
export function currentMeterPosition(
  limit: number,
  reading: number,
  capturedAt: string | null | undefined,
  hasPhoto: boolean,
  now = new Date(),
) {
  if (!capturedAt || !hasPhoto || !Number.isFinite(reading)) return null;
  const captured = new Date(capturedAt);
  if (!Number.isFinite(captured.getTime()) || captured > now) return null;
  const month = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit",
  });
  return month.format(captured) === month.format(now) ? unitPosition(limit, reading) : null;
}