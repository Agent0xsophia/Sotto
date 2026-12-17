// Sends small tBNB transfers on BSC testnet (chain 97) between our generated test wallets.
// Usage: node send.mjs            -> show balances only
//        node send.mjs --go        -> execute the transfers listed in PLAN
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { JsonRpcProvider, Wallet, parseEther, formatEther } from "ethers";

const here = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(here, "..", "..", "secrets", "wallets.testnet.json"), "utf8"));
const W = Object.fromEntries(data.wallets.map((w) => [w.id, w]));

const provider = new JsonRpcProvider("https://bsc-testnet-rpc.publicnode.com", 97);
const GO = process.argv.includes("--go");

// from buyer-a (has 0.05) -> buyer-c and supplier, so every wallet can pay gas.
const PLAN = [
  { from: "buyer-a", to: "buyer-c", amount: "0.01" },
  { from: "buyer-a", to: "supplier", amount: "0.01" },
];

async function showBalances(title) {
  console.log("\n== " + title);
  for (const [id, w] of Object.entries(W)) {
    const b = await provider.getBalance(w.address);
    console.log(id.padEnd(10), formatEther(b).padStart(10), "tBNB", w.address);
  }
}

await showBalances("Before");

if (!GO) {
  console.log("\nDry run. Add --go to execute the plan:");
  for (const p of PLAN) console.log(`  ${p.from} -> ${p.to} ${p.amount} tBNB`);
  process.exit(0);
}

const fee = await provider.getFeeData();
const gasPrice = fee.gasPrice ?? 1_000_000_000n;
console.log("\ngasPrice:", gasPrice.toString());

for (const p of PLAN) {
  const from = new Wallet(W[p.from].privateKey, provider);
  const tx = await from.sendTransaction({ to: W[p.to].address, value: parseEther(p.amount), gasPrice });
  console.log(`sent ${p.amount} tBNB ${p.from} -> ${p.to}  tx: ${tx.hash}`);
  const rc = await tx.wait(1);
  console.log(`  confirmed in block ${rc.blockNumber}, status ${rc.status}`);
}

await showBalances("After");
