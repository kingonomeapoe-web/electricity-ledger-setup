import assert from "node:assert/strict";
import { test } from "node:test";

import { cumulativeUnitLimit, currentMeterPosition, previewUnitLoad, unitPosition } from "@/lib/unit-limits";

const snapshotNow = new Date("2026-12-12T14:39:00Z");

test("an old setup reading cannot supply remaining units or a debt", () => {
  assert.equal(currentMeterPosition(1716.07, 1390.3, "2026-09-06T10:00:00Z", true, snapshotNow), null);
  assert.equal(currentMeterPosition(867, 870, "2026-11-30T10:00:00Z", true, snapshotNow), null);
});

test("this month's photographed reading supplies remaining units and shortfall", () => {
  assert.deepEqual(currentMeterPosition(1716.07, 1390.3, "2026-12-10T10:00:00Z", true, snapshotNow), { status: "within_limit", amount: 325.77 });
  assert.deepEqual(currentMeterPosition(867, 870, "2026-12-10T10:00:00Z", true, snapshotNow), { status: "shortfall", amount: 3 });
});

test("a missing photo, missing date, invalid date or future reading awaits a meter read", () => {
  assert.equal(currentMeterPosition(867, 857, "2026-12-10T10:00:00Z", false, snapshotNow), null);
  for (const date of [null, "invalid", "2026-12-13T10:00:00Z"]) {
    assert.equal(currentMeterPosition(867, 857, date, true, snapshotNow), null);
  }
});

test("month boundaries follow the property's Nigerian calendar and expire next month", () => {
  assert.deepEqual(currentMeterPosition(867, 857, "2026-11-30T23:30:00Z", true, snapshotNow), { status: "low", amount: 10 });
  assert.equal(currentMeterPosition(867, 857, "2026-12-10T10:00:00Z", true, new Date("2026-12-31T23:00:00Z")), null);
});

test("Mrs. Ngozi's cumulative limit is 867 kWh", () => {
  assert.equal(
    cumulativeUnitLimit([
      { transaction_type: "opening_balance", units_kwh: 733.1 },
      { transaction_type: "credit", units_kwh: 133.9 },
    ]),
    867,
  );
});

test("admin load preview computes previous and present limits from the purchased units", () => {
  assert.deepEqual(previewUnitLoad(733.1, "9000", "133.9"), {
    amountNaira: 9000, unitsKwh: 133.9, previousLimit: 733.1, presentLimit: 867,
  });
  assert.equal(previewUnitLoad(1686.47, "1000", "14.8")?.presentLimit, 1701.27);
});

test("naira amount does not determine units or change the previous limit", () => {
  assert.equal(previewUnitLoad(733.1, "10000", "133.9")?.presentLimit, 867);
  assert.equal(previewUnitLoad(733.1, "10000", "133.9")?.previousLimit, 733.1);
});

test("admin load preview rejects missing, nonfinite, zero and negative entries", () => {
  for (const value of ["", " ", "0", "-1", "invalid", "Infinity"]) {
    assert.equal(previewUnitLoad(733.1, value, "133.9"), null);
    assert.equal(previewUnitLoad(733.1, "9000", value), null);
  }
});

test("Mr. Mike's cumulative limit is 1701.27 kWh", () => {
  assert.equal(
    cumulativeUnitLimit([
      { transaction_type: "opening_balance", units_kwh: 1686.47 },
      { transaction_type: "credit", units_kwh: 14.8 },
    ]),
    1701.27,
  );
});

test("Ms. Damilola's cumulative limit is 901.9 kWh", () => {
  assert.equal(
    cumulativeUnitLimit([
      { transaction_type: "opening_balance", units_kwh: 753.1 },
      { transaction_type: "credit", units_kwh: 148.8 },
    ]),
    901.9,
  );
});

test("Jennifer's cumulative limit is 1728.68 kWh", () => {
  assert.equal(
    cumulativeUnitLimit([
      { transaction_type: "opening_balance", units_kwh: 1654.28 },
      { transaction_type: "credit", units_kwh: 74.4 },
    ]),
    1728.68,
  );
});

test("Mr. Jimi's cumulative limit is 1890.3 kWh", () => {
  assert.equal(
    cumulativeUnitLimit([
      { transaction_type: "opening_balance", units_kwh: 1845.7 },
      { transaction_type: "credit", units_kwh: 44.6 },
    ]),
    1890.3,
  );
});

test("Mrs. Kemi's cumulative limit is 141.5 kWh", () => {
  assert.equal(
    cumulativeUnitLimit([
      { transaction_type: "opening_balance", units_kwh: 111.8 },
      { transaction_type: "credit", units_kwh: 29.7 },
    ]),
    141.5,
  );
});

test("debit entries do not reduce the informational cumulative limit", () => {
  assert.equal(
    cumulativeUnitLimit([
      { transaction_type: "opening_balance", units_kwh: 733.1 },
      { transaction_type: "credit", units_kwh: 133.9 },
      { transaction_type: "debit", units_kwh: -5 },
    ]),
    867,
  );
});

test("10 kWh remaining triggers the red-warning status", () => {
  assert.deepEqual(unitPosition(867, 857), { status: "low", amount: 10 });
});

test("more than 10 kWh remaining stays within the limit", () => {
  assert.deepEqual(unitPosition(867, 856.9), { status: "within_limit", amount: 10.1 });
});

test("a meter reading beyond the limit displays the shortfall", () => {
  assert.deepEqual(unitPosition(867, 870), { status: "shortfall", amount: 3 });
});

test("a physical meter reading at the present limit is not a debt", () => {
  assert.deepEqual(unitPosition(867, 867), { status: "low", amount: 0 });
});

test("physical meter usage does not decrease the cumulative present limit", () => {
  const entries = [
    { transaction_type: "opening_balance", units_kwh: 733.1 },
    { transaction_type: "credit", units_kwh: 133.9 },
    { transaction_type: "debit", units_kwh: -870 },
  ];
  assert.equal(cumulativeUnitLimit(entries), 867);
  assert.deepEqual(unitPosition(cumulativeUnitLimit(entries), 870), { status: "shortfall", amount: 3 });
});

test("a new purchase covers an existing shortfall before showing remaining units", () => {
  const limit = cumulativeUnitLimit([
    { transaction_type: "opening_balance", units_kwh: 867 },
    { transaction_type: "credit", units_kwh: 14.8 },
  ]);
  assert.deepEqual(unitPosition(limit, 870), { status: "within_limit", amount: 11.8 });
});