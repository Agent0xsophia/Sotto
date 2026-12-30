// Sotto end-to-end run on BNB Smart Chain testnet with real Zama FHE.
// Supplier creates a program with encrypted tiers, issuer certifies volumes, buyers accept,
// each buyer decrypts ONLY its own rebate, nobody can read raw volumes, and the
// program total is publicly revealed at the end.
// Run: node scripts/e2e-testnet.mjs
import fs from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const walletDir = process.env.SOTTO_WALLET_DIR || fileURLToPath(new URL("../../secrets/", import.meta.url));
process.on("uncaughtException", (e) => {
  console.error(
    "Stopped:",
    String(e.shortMessage || e.message)
      .replace(/0x[0-9a-f]{64,}/gi, "[data]")
      .slice(0, 350),
  );
  process.exit(1);
});
import { randomBytes } from "node:crypto";
import { parseEventLogs, zeroHash, isAddress, createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bscTestnet as viemBsc } from "viem/chains";
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { bscTestnet as fheBsc } from "@zama-fhe/sdk/chains";
import { node } from "@zama-fhe/sdk/node";

const RPC = process.env.BSC_TESTNET_RPC_URL || "https://bsc-testnet-rpc.publicnode.com";
const SOTTO = process.env.SOTTO_ADDRESS;
if (!SOTTO || !isAddress(SOTTO) || process.env.RUN_SOTTO_V2 !== "yes")
  throw new Error("Provide a V2 SOTTO_ADDRESS and RUN_SOTTO_V2=yes to send testnet transactions.");
const abi = JSON.parse(
  fs.readFileSync(new URL("../artifacts/contracts/Sotto.sol/Sotto.json", import.meta.url)),
).abi;

const tokenAbi = JSON.parse(
  fs.readFileSync(
    new URL("../artifacts/contracts/ConfidentialUSDMock.sol/ConfidentialUSDMock.json", import.meta.url),
  ),
).abi;

const wallets = JSON.parse(fs.readFileSync(resolve(walletDir, "wallets.testnet.json"))).wallets;
if (!wallets.some((w) => w.id === "issuer"))
  wallets.push(JSON.parse(fs.readFileSync(resolve(walletDir, "sotto-issuer.testnet.json"))));
const byId = Object.fromEntries(wallets.map((w) => [w.id, w]));
const usd = (cents) => "$" + (Number(cents) / 100).toLocaleString("en-US");

function makeActor(w) {
  const account = privateKeyToAccount(w.privateKey);
  const publicClient = createPublicClient({ chain: viemBsc, transport: http(RPC) });
  const walletClient = createWalletClient({ chain: viemBsc, account, transport: http(RPC) });
  const sdk = new ZamaSDK(
    createConfig({ chains: [fheBsc], publicClient, walletClient, relayers: { [fheBsc.id]: node() } }),
  );
  return { name: w.id, address: account.address, publicClient, walletClient, sdk };
}

async function encrypt(actor, values, contract) {
  const res = await actor.sdk.encrypt({ values, contractAddress: contract, userAddress: actor.address });
  return res; // { encryptedValues, inputProof }
}

async function waitReceipt(actor, hash) {
  const r = await actor.publicClient.waitForTransactionReceipt({ hash, confirmations: 2 });
  if (r.status !== "success") throw new Error(`${actor.name}: tx reverted ${hash}`);
  return r;
}

async function write(actor, functionName, args, contract = SOTTO) {
  console.log("sending", functionName, actor.name);
  const hash = await actor.walletClient.writeContract({ address: contract, abi, functionName, args });
  console.log(`  ${actor.name}: ${functionName} -> ${hash}`);
  return waitReceipt(actor, hash);
}

async function read(functionName, args) {
  return publicClient.readContract({ address: SOTTO, abi, functionName, args });
}

const publicClient = createPublicClient({ chain: viemBsc, transport: http(RPC) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const supplier = makeActor(byId["supplier"] ?? wallets[0]);
const buyers = wallets.filter((w) => /^buyer/.test(w.id)).map(makeActor);
const auditor = makeActor(byId.auditor);
const issuer = makeActor(byId.issuer);
if ((await publicClient.getChainId()) !== 97) throw Error("Wrong chain");
const CUSD = await read("asset", []);
console.log("Chain 97", SOTTO, CUSD);
if (!process.env.EXPECTED_ASSET || CUSD.toLowerCase() !== process.env.EXPECTED_ASSET.toLowerCase())
  throw Error("Asset mismatch");
if (buyers.length !== 3 || new Set([supplier, issuer, auditor, ...buyers].map((a) => a.address)).size !== 6)
  throw new Error("Six distinct test roles required");

// ---- 1. Supplier creates a program with ENCRYPTED tiers: 2% / 4% / 6% at $0 / $1M / $4M

const rates = [200n, 400n, 600n]; // basis points
const mins = [0n, 100_000_000n, 400_000_000n]; // cents
const tiers = await encrypt(
  supplier,
  [
    ...rates.map((value) => ({ value, type: "euint64" })),
    ...mins.map((value) => ({ value, type: "euint64" })),
  ],
  SOTTO,
);
const deadline = (await publicClient.getBlock()).timestamp + BigInt(process.env.SOTTO_DURATION || 900);
console.log("Deadline", String(deadline));
const enc = tiers.encryptedValues;
const proofs = enc.map(() => tiers.inputProof);
console.log("1. supplier creates program (encrypted tiers)");
const receipt = await write(supplier, "createProgram", [
  issuer.address,
  true,
  deadline,
  enc.slice(0, 3),
  enc.slice(3),
  proofs.slice(0, 3),
  proofs.slice(3),
]);
const events = parseEventLogs({ abi, logs: receipt.logs, eventName: "ProgramCreated" }).filter(
  (e) =>
    e.address.toLowerCase() === SOTTO.toLowerCase() &&
    e.args.supplier.toLowerCase() === supplier.address.toLowerCase(),
);
if (events.length !== 1) throw new Error("Unexpected creation receipt");
const { programId } = events[0].args;
console.log("   programId", programId.toString());

async function waitClose() {
  while ((await publicClient.getBlock()).timestamp <= deadline) await sleep(4000);
}
async function expectRefusal(actor, functionName, args, reason) {
  try {
    await publicClient.simulateContract({ address: SOTTO, abi, functionName, args, account: actor.address });
  } catch (e) {
    if (!String(e).includes(reason)) throw e;
    console.log("Confirmed refusal", reason);
    return;
  }
  throw Error("Expected " + reason);
}
if (process.env.SOTTO_SCENARIO === "threshold") {
  const [a, b] = buyers;
  for (const buyer of [a, b]) await write(supplier, "addBuyer", [programId, buyer.address]);
  const e = await encrypt(issuer, [{ value: 50000000n, type: "euint64" }], SOTTO);
  const record = "0x" + randomBytes(32).toString("hex");
  const cert = [record, e.encryptedValues[0], e.inputProof];
  await write(issuer, "certify", [programId, a.address, ...cert]);
  await expectRefusal(issuer, "certify", [programId, b.address, ...cert], "duplicate record");
  await write(a, "acceptRecord", [programId, record]);
  await waitClose();
  const close = await write(supplier, "finalize", [programId]);
  const logs = parseEventLogs({ abi, logs: close.logs, eventName: "Finalized" }).filter(
    (x) => x.address.toLowerCase() === SOTTO.toLowerCase() && x.args.programId === programId,
  );
  if (logs.length !== 1 || logs[0].args.totalHandle !== zeroHash) throw Error("Threshold failed");
  await expectRefusal(supplier, "revealTotal", [programId, 0n, "0x"], "not revealable");
  console.log("Threshold PASS", String(programId));
  process.exit(0);
}
// ---- 2. Register buyers
console.log("2. register buyers");
for (const b of buyers) await write(supplier, "addBuyer", [programId, b.address]);

// ---- 3. Issuer submits ENCRYPTED volumes: $500k / $2.5M / $5M
const volumes = [50_000_000n, 250_000_000n, 500_000_000n];
console.log("3. issuer certifies volumes");
for (let i = 0; i < buyers.length; i++) {
  const b = buyers[i];
  const e = await encrypt(issuer, [{ value: volumes[i], type: "euint64" }], SOTTO);
  const record = "0x" + randomBytes(32).toString("hex");
  await write(issuer, "certify", [programId, b.address, record, e.encryptedValues[0], e.inputProof]);
  await write(b, "acceptRecord", [programId, record]);
}

// ---- 4. Each buyer decrypts ONLY their own rebate (expected $10,000 / $100,000 / $300,000)
console.log("4. buyers decrypt own rebate (permit + user decryption)");
const expected = [1_000_000n, 10_000_000n, 30_000_000n];
const handles = [];
for (let i = 0; i < buyers.length; i++) {
  const b = buyers[i];
  const [, , , rebateHandle] = await read("getBuyer", [programId, b.address]);
  handles.push(rebateHandle);
  await b.sdk.permits.grantPermit([SOTTO]);
  const vals = await b.sdk.decryption.decryptValues([
    { encryptedValue: rebateHandle, contractAddress: SOTTO },
  ]);
  const got = vals[rebateHandle];
  console.log(
    `   ${b.name}: rebate ${usd(got)} (expected ${usd(expected[i])}) ${got === expected[i] ? "OK" : "MISMATCH"}`,
  );
  if (got !== expected[i]) throw new Error("rebate mismatch");
}

// ---- 5. Privacy: buyer-a cannot decrypt buyer-b's rebate; nobody can decrypt a raw volume
console.log("5. privacy checks");
let leaked = false;
try {
  await buyers[0].sdk.permits.grantPermit([SOTTO]);
  await buyers[0].sdk.decryption.decryptValues([{ encryptedValue: handles[1], contractAddress: SOTTO }]);
  leaked = true;
} catch (e) {
  if (!/not entitled/i.test(String(e))) throw e;
  console.log("   buyer-a reading buyer-b rebate: BLOCKED (" + String(e.message || e).slice(0, 80) + ")");
}
const [, , volumeHandle] = await read("getBuyer", [programId, buyers[1].address]);
let volLeaked = false;
try {
  await buyers[1].sdk.permits.grantPermit([SOTTO]);
  await buyers[1].sdk.decryption.decryptValues([{ encryptedValue: volumeHandle, contractAddress: SOTTO }]);
  volLeaked = true;
} catch (e) {
  if (!/not entitled/i.test(String(e))) throw e;
  console.log("   raw volume read: BLOCKED (" + String(e.message || e).slice(0, 80) + ")");
}
if (leaked || volLeaked) throw new Error("PRIVACY FAILURE: cross-buyer decrypt worked");

// ---- 6. Check buyer-controlled disclosure and auditor decryption
console.log("6. auditor view (granted by buyer-c)");
// The supplier is refused: only the buyer can open its own rebate.
let supplierBlocked = false;
try {
  await buyers[2].publicClient.simulateContract({
    address: SOTTO,
    abi,
    functionName: "grantAuditor",
    args: [programId, buyers[2].address, auditor.address, deadline + 86400n],
    account: supplier.address,
  });
} catch (e) {
  supplierBlocked = /only the buyer/.test(String(e.message || e));
  console.log("   supplier grant attempt: BLOCKED" + (supplierBlocked ? " (only the buyer)" : ""));
}
if (!supplierBlocked) throw new Error("supplier was able to grant access to a buyer rebate");
await write(buyers[2], "grantAuditor", [programId, buyers[2].address, auditor.address, deadline + 86400n]);
const active = await read("isGrantActive", [programId, buyers[2].address, auditor.address]);
if (!active) throw new Error("listing missing");
await auditor.sdk.permits.grantPermit([SOTTO]);
const av = await auditor.sdk.decryption.decryptValues([
  { encryptedValue: handles[2], contractAddress: SOTTO },
]);
if (av[handles[2]] !== expected[2]) throw new Error("auditor mismatch");
console.log(`   auditor sees buyer-c rebate ${usd(av[handles[2]])}`);

// ---- 7. After the deadline: finalize, public-decrypt the total, reveal on-chain
console.log("7. waiting for deadline...");
await waitClose();
await write(supplier, "finalize", [programId]);
const prog = await read("getProgram", [programId]);
const totalHandle = prog[7];
const pub = await supplier.sdk.decryption.decryptPublicValues([totalHandle]);
const total = pub.clearValues[totalHandle];
console.log("   public total", usd(total), "(expected $410,000)");
await write(supplier, "revealTotal", [programId, total, pub.decryptionProof]);
const final = await read("getProgram", [programId]);
console.log("   on-chain revealedTotal", usd(final[5]));
if (total !== 41_000_000n || final[5] !== 41_000_000n) throw new Error("total mismatch");

async function open(b, address, h) {
  if (h === zeroHash) return 0n;
  if (!(await b.sdk.permits.hasPermit([address]))) await b.sdk.permits.grantPermit([address]);
  const values = await b.sdk.decryption.decryptValues([{ encryptedValue: h, contractAddress: address }]);
  if (values[h] == null) throw new Error("Missing decryption");
  return BigInt(values[h]);
}
async function balance(b) {
  return open(
    b,
    CUSD,
    await publicClient.readContract({
      address: CUSD,
      abi: tokenAbi,
      functionName: "confidentialBalanceOf",
      args: [b.address],
    }),
  );
}
await write(supplier, "fund", [programId, 1n]);
const starting = await balance(buyers[0]);
await write(supplier, "payRebate", [programId, buyers[0].address, CUSD]);
const [, pending] = await read("recordOf", [programId, buyers[0].address]);
if ((await balance(buyers[0])) !== starting || (await open(buyers[0], SOTTO, pending)) !== expected[0])
  throw Error("Shortfall mismatch");
console.log("Shortfall verified: unchanged balance and full amount outstanding");
await write(supplier, "fund", [programId, total - 1n]);
let moved = 0n;
for (const [i, b] of buyers.entries()) {
  const before = await balance(b);
  await write(supplier, "payRebate", [programId, b.address, CUSD]);
  const delta = (await balance(b)) - before;
  const [, due] = await read("recordOf", [programId, b.address]);
  if (delta !== expected[i] || due === zeroHash || (await open(b, SOTTO, due)) !== 0n)
    throw new Error("Reconciliation failed");
  console.log(b.name, "mock cUSD delta", usd(delta));
  moved += delta;
}
const paidBefore = await balance(buyers[0]);
await write(supplier, "payRebate", [programId, buyers[0].address, CUSD]);
if ((await balance(buyers[0])) !== paidBefore) throw Error("Retry balance mismatch");
console.log("Retry verified: no double credit");
if (moved !== total) throw new Error("Liability mismatch");
console.log("Sotto V2 BSC testnet PASS", String(programId));
// The Node relayer may leave worker threads alive after the last assertion.
process.exit(0);
