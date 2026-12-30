import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const record = readFileSync(new URL("../docs/e2e-bsc-testnet.md", import.meta.url), "utf8");
const hashes = [...record.matchAll(/0x[a-fA-F0-9]{64}/g)].map((m) => m[0]);
assert.equal(new Set(hashes).size, 12);
const results = await fetch(
  process.env.BSC_TESTNET_RPC_URL || "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
  {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(
      hashes.map((hash, id) => ({
        id: id + 1,
        jsonrpc: "2.0",
        method: "eth_getTransactionReceipt",
        params: [hash],
      })),
    ),
    signal: AbortSignal.timeout(30000),
  },
).then((r) => r.json());
let gas = 0n;
for (const [index, hash] of hashes.entries()) {
  const receipt = results.find((r) => r.id === index + 1)?.result;
  assert.equal(receipt?.transactionHash, hash);
  assert.equal(receipt.status, "0x1");
  assert.equal(
    receipt.to.toLowerCase(),
    (index === 10
      ? "0x14C4e4C1B2bc7f96931211BB7Da9728A700541B5"
      : "0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb"
    ).toLowerCase(),
  );
  gas += BigInt(receipt.gasUsed);
}
console.log("Historical deployment #4", hashes.length, "successful receipts", String(gas), "gas");
