import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function cents(value) {
  if (
    typeof value !== "string" ||
    !/^(0|[1-9][0-9]{0,19})$/.test(value) ||
    BigInt(value) > 18446744073709551615n
  )
    throw Error("INVALID_CENTS");
  return BigInt(value);
}
function check(data) {
  const credits = cents(data.credits);
  if (data.mode === "buyer") {
    if (cents(data.openDebt) - credits !== cents(data.closeDebt)) throw Error("DEBT_MISMATCH");
  } else if (data.mode === "treasury") {
    if (
      cents(data.openReserve) + cents(data.deposits) - credits - cents(data.refunds) !==
      cents(data.closeReserve)
    )
      throw Error("RESERVE_MISMATCH");
  } else throw Error("INVALID_MODE");
}
if (process.argv[2] === "--self-test") {
  const buyer = { mode: "buyer", openDebt: "1000000", credits: "0", closeDebt: "1000000" };
  check(buyer);
  check({ ...buyer, credits: "1000000", closeDebt: "0" });
  check({ ...buyer, openDebt: "0", closeDebt: "0" });
  check({ ...buyer, credits: "20", closeDebt: "999980" });
  assert.throws(() => check({ ...buyer, closeDebt: "0" }), /DEBT/);
  assert.throws(() => check({ ...buyer, credits: "1000001", closeDebt: "0" }), /DEBT/);
  for (const invalid of ["-1", "1.1", 1, "18446744073709551616", null])
    assert.throws(() => check({ ...buyer, credits: invalid }), /INVALID/);
  const reserve = {
    mode: "treasury",
    openReserve: "1",
    deposits: "40999999",
    credits: "41000000",
    refunds: "0",
    closeReserve: "0",
  };
  check(reserve);
  assert.throws(() => check({ ...reserve, refunds: "1" }), /RESERVE/);
  assert.throws(() => check({ ...reserve, mode: "unknown" }), /MODE/);
  console.log("PASS 14 synthetic reconciliation cases");
} else {
  try {
    check(JSON.parse(readFileSync(0, "utf8").replace(/^\uFEFF/, "")));
    console.log("BALANCED");
  } catch (e) {
    console.error(
      /^(INVALID_CENTS|INVALID_MODE|DEBT_MISMATCH|RESERVE_MISMATCH)$/.test(e.message)
        ? e.message
        : "INVALID_INPUT",
    );
    process.exitCode = 1;
  }
}
