import assert from "node:assert/strict";
import { test } from "node:test";

import { cumulativeUnitLimit, unitPosition } from "@/lib/unit-limits";

test("Mrs. Ngozi's cumulative limit is 867 kWh", () => {
  assert.equal(
    cumulativeUnitLimit([
      { transaction_type: "opening_balance", units_kwh: 733.1 },
      { transaction_type: "credit", units_kwh: 133.9 },
    ]),
    867,
  );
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

test("a new purchase covers an existing shortfall before showing remaining units", () => {
  const limit = cumulativeUnitLimit([
    { transaction_type: "opening_balance", units_kwh: 867 },
    { transaction_type: "credit", units_kwh: 14.8 },
  ]);
  assert.deepEqual(unitPosition(limit, 870), { status: "within_limit", amount: 11.8 });
});