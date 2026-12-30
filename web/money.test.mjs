import { test } from "node:test";
import assert from "node:assert/strict";
import { units, ladder, calculate, maxVolume } from "./src/lib/money.ts";
test("strict cents", () => {
  assert.equal(units("1.01"), 101n);
  for (const s of ["-1", "0.001", "2x", "NaN", "1e7", ""])
    assert.throws(() => units(s));
});
test("thresholds and cent truncation", () => {
  const tiers = ladder([
    { min: "1", rate: "3.33" },
    { min: "2", rate: "10" },
  ]);
  assert.deepEqual(
    [99n, 100n, 101n, 199n, 200n, 201n].map((x) => calculate(x, tiers)),
    [0n, 3n, 3n, 6n, 20n, 20n],
  );
  assert.equal(calculate(maxVolume + 1n, tiers), 0n);
});
test("malformed schedules", () => {
  for (const v of [
    [],
    [{ min: "1", rate: "101" }],
    [
      { min: "1", rate: "1" },
      { min: "1", rate: "3" },
    ],
  ])
    assert.throws(() => ladder(v));
});
test("recorded example sums exactly", () => {
  const tiers = ladder([
    { min: "0", rate: "2" },
    { min: "1000000", rate: "4" },
    { min: "4000000", rate: "6" },
  ]);
  assert.equal(
    ["500000", "2500000", "5000000"].reduce(
      (sum, x) => sum + calculate(units(x), tiers),
      0n,
    ),
    41000000n,
  );
});

import { statement } from "./src/lib/statement.ts";
import { readFileSync } from "node:fs";
const sample = JSON.parse(
  readFileSync(
    new URL("../docs/sample-statement.json", import.meta.url),
    "utf8",
  ),
);
test("issuer reconciles sales net of returns without emitting line items", () => {
  assert.deepEqual(statement(JSON.stringify(sample), sample), {
    amount: "500000.00",
    reference: sample.reference,
    count: 2,
  });
});
test("issuer rejects wrong context, duplicates and negative net", () => {
  for (const change of [
    { currency: "EUR" },
    { chainId: 1 },
    { programId: "1" },
    { buyer: "0x00" },
    { contract: "0x00" },
    { entries: [sample.entries[1]] },
    { entries: [sample.entries[0], sample.entries[0]] },
  ])
    assert.throws(() =>
      statement(JSON.stringify({ ...sample, ...change }), sample),
    );
});
