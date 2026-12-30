import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReport, centsToUsd, reportCsv, status } from "./report.ts";

const supplier = "0x82b8e4EABd22CEBdD3b325611aFe76f981B61F2A" as const;
const a = "0xb5c997d576d3db0633AF268D4b5B48649096622e" as const;
const NOW = 1_800_000_000n;

const prog = (
  over: Partial<{ finalized: boolean; revealed: boolean; deadline: bigint; revealedTotal: bigint }> = {},
) => ({
  supplier,
  deadline: NOW - 10n,
  tierCount: 3,
  finalized: false,
  revealed: false,
  revealedTotal: 0n,
  ...over,
});

test("status follows the lifecycle", () => {
  assert.equal(status(prog({ deadline: NOW + 10n }), NOW), "open");
  assert.equal(status(prog(), NOW), "closed");
  assert.equal(status(prog({ finalized: true }), NOW), "finalized");
  assert.equal(status(prog({ finalized: true, revealed: true }), NOW), "revealed");
});

test("a report keeps per-buyer values sealed until the total is revealed", () => {
  const r = buildReport(
    0,
    prog({ finalized: true, revealed: true, revealedTotal: 41_000_000n }),
    [{ buyer: a, joined: true, computed: true, volumeHandle: "0x11", rebateHandle: "0x22" }],
    NOW,
  );
  assert.equal(r.status, "revealed");
  assert.equal(r.revealedTotalUsd, "$410,000.00");
  assert.equal(r.buyers[0].volume, "encrypted");
  assert.equal(r.buyers[0].rebate, "encrypted");
});

test("csv has a header, one row per buyer and a total row", () => {
  const r = buildReport(
    0,
    prog({ revealed: true, finalized: true, revealedTotal: 1_000_000n }),
    [
      { buyer: a, joined: true, computed: true, volumeHandle: "0x11", rebateHandle: "0x22" },
      {
        buyer: "0x34d4E8e9D905209460230D8aEdE308c8cFf117fE",
        joined: true,
        computed: false,
        volumeHandle: "0x00",
        rebateHandle: "0x00",
      },
    ],
    NOW,
  );
  const lines = reportCsv(r).trim().split("\n");
  assert.equal(lines.length, 4);
  assert.match(lines[0], /^programme,supplier,deadline,status,buyer/);
  assert.match(lines[3], /TOTAL/);
  assert.match(lines[3], /10000|1000000|sealed/);
});

test("cents to usd", () => {
  assert.equal(centsToUsd(41_000_000n), "$410,000.00");
});

test("full uint64 precision", () =>
  assert.equal(centsToUsd(18446744073709551615n), "$184,467,440,737,095,516.15"));
test("reports distinguish attempts from settlement", () => {
  const csv = reportCsv(
    buildReport(
      0,
      prog(),
      [
        {
          buyer: a,
          joined: true,
          computed: true,
          volumeHandle: "0x11",
          rebateHandle: "0x22",
          attempted: true,
        },
      ],
      NOW,
      { block: "123", chain: 97 },
    ),
  );
  assert.match(csv, /attempt_recorded/);
  assert.match(csv, /private,97,123/);
  assert.doesNotMatch(csv, /0x11/);
});
