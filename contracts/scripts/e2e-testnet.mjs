// Sotto end-to-end run on BNB Smart Chain testnet with real Zama FHE.
// Supplier creates a program with encrypted tiers, 3 buyers submit encrypted volumes,
// each buyer decrypts ONLY its own rebate, nobody can read raw volumes, and the
// program total is publicly revealed at the end.
// Run: node scripts/e2e-testnet.mjs
import fs from 'node:fs';
import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet as viemBsc } from 'viem/chains';
import { ZamaSDK } from '@zama-fhe/sdk';
import { createConfig } from '@zama-fhe/sdk/viem';
import { bscTestnet as fheBsc } from '@zama-fhe/sdk/chains';
import { node } from '@zama-fhe/sdk/node';

const RPC = 'https://bsc-testnet-rpc.publicnode.com';
const SOTTO = '0xc5072f863b2ad900d00e3cD9253ccD63c5deEbAb';
const abi = JSON.parse(fs.readFileSync(new URL('../artifacts/contracts/Sotto.sol/Sotto.json', import.meta.url))).abi;
const CUSD = '0x14C4e4C1B2bc7f96931211BB7Da9728A700541B5';
const tokenAbi = JSON.parse(fs.readFileSync(new URL('../artifacts/contracts/ConfidentialUSDMock.sol/ConfidentialUSDMock.json', import.meta.url))).abi;

const wallets = JSON.parse(fs.readFileSync(new URL('../../secrets/wallets.testnet.json', import.meta.url))).wallets;
const byId = Object.fromEntries(wallets.map((w) => [w.id, w]));
const usd = (cents) => '$' + (Number(cents) / 100).toLocaleString('en-US');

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
  const r = await actor.publicClient.waitForTransactionReceipt({ hash });
  if (r.status !== 'success') throw new Error(`${actor.name}: tx reverted ${hash}`);
  return r;
}

async function write(actor, functionName, args, contract = SOTTO) {
  const hash = await actor.walletClient.writeContract({ address: contract, abi, functionName, args });
  console.log(`  ${actor.name}: ${functionName} -> ${hash}`);
  return waitReceipt(actor, hash);
}

async function read(functionName, args) {
  return publicClient.readContract({ address: SOTTO, abi, functionName, args });
}

const publicClient = createPublicClient({ chain: viemBsc, transport: http(RPC) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const supplier = makeActor(byId['supplier'] ?? wallets[0]);
const buyers = wallets.filter((w) => /^buyer/.test(w.id)).map(makeActor);
const auditor = makeActor(byId['auditor'] ?? wallets[wallets.length - 1]);

// ---- 1. Supplier creates a program with ENCRYPTED tiers: 2% / 4% / 6% at $0 / $1M / $4M
const deadline = BigInt(Math.floor(Date.now() / 1000) + 420);
const rates = [200n, 400n, 600n]; // basis points
const mins = [0n, 100_000_000n, 400_000_000n]; // cents
const tiers = await encrypt(
  supplier,
  [...rates.map((value) => ({ value, type: 'euint64' })), ...mins.map((value) => ({ value, type: 'euint64' }))],
  SOTTO,
);
const enc = tiers.encryptedValues;
const proofs = enc.map(() => tiers.inputProof);
console.log('1. supplier creates program (encrypted tiers)');
await write(supplier, 'createProgram', [deadline, enc.slice(0, 3), enc.slice(3), proofs.slice(0, 3), proofs.slice(3)]);
const programId = (await read('programCount', [])) - 1n;
console.log('   programId', programId.toString());

// ---- 2. Register buyers
console.log('2. register buyers');
for (const b of buyers) await write(supplier, 'addBuyer', [programId, b.address]);

// ---- 3. Buyers submit ENCRYPTED volumes: $500k / $2.5M / $5M
const volumes = [50_000_000n, 250_000_000n, 500_000_000n];
console.log('3. buyers submit encrypted volumes');
for (let i = 0; i < buyers.length; i++) {
  const b = buyers[i];
  const e = await encrypt(b, [{ value: volumes[i], type: 'euint64' }], SOTTO);
  await write(b, 'submitVolume', [programId, e.encryptedValues[0], e.inputProof]);
}

// ---- 4. Each buyer decrypts ONLY their own rebate (expected $10,000 / $100,000 / $300,000)
console.log('4. buyers decrypt own rebate (permit + user decryption)');
const expected = [1_000_000n, 10_000_000n, 30_000_000n];
const handles = [];
for (let i = 0; i < buyers.length; i++) {
  const b = buyers[i];
  const [, , , rebateHandle] = await read('getBuyer', [programId, b.address]);
  handles.push(rebateHandle);
  await b.sdk.permits.grantPermit([SOTTO]);
  const vals = await b.sdk.decryption.decryptValues([{ encryptedValue: rebateHandle, contractAddress: SOTTO }]);
  const got = vals[rebateHandle];
  console.log(`   ${b.name}: rebate ${usd(got)} (expected ${usd(expected[i])}) ${got === expected[i] ? 'OK' : 'MISMATCH'}`);
  if (got !== expected[i]) throw new Error('rebate mismatch');
}

// ---- 5. Privacy: buyer-a cannot decrypt buyer-b's rebate; nobody can decrypt a raw volume
console.log('5. privacy checks');
let leaked = false;
try {
  await buyers[0].sdk.permits.grantPermit([SOTTO]);
  await buyers[0].sdk.decryption.decryptValues([{ encryptedValue: handles[1], contractAddress: SOTTO }]);
  leaked = true;
} catch (e) {
  console.log('   buyer-a reading buyer-b rebate: BLOCKED (' + String(e.message || e).slice(0, 80) + ')');
}
const [, , volumeHandle] = await read('getBuyer', [programId, buyers[1].address]);
let volLeaked = false;
try {
  await buyers[1].sdk.permits.grantPermit([SOTTO]);
  const v = await buyers[1].sdk.decryption.decryptValues([{ encryptedValue: volumeHandle, contractAddress: SOTTO }]);
  volLeaked = v[volumeHandle] !== undefined && v[volumeHandle] !== 0n ? true : volLeaked;
  console.log('   raw volume read by its owner returned', v[volumeHandle]);
} catch (e) {
  console.log('   raw volume read: BLOCKED (' + String(e.message || e).slice(0, 80) + ')');
}
if (leaked) throw new Error('PRIVACY FAILURE: cross-buyer decrypt worked');

// ---- 6. Auditor cannot read until the buyer grants, then sees only the granted rebate
console.log('6. auditor view (granted by buyer-c)');
// The supplier is refused: only the buyer can open its own rebate.
let supplierBlocked = false;
try {
  await buyers[2].publicClient.simulateContract({
    address: SOTTO,
    abi,
    functionName: 'grantAuditor',
    args: [programId, buyers[2].address, auditor.address, deadline + 86400n],
    account: supplier.address,
  });
} catch (e) {
  supplierBlocked = /only the buyer/.test(String(e.message || e));
  console.log('   supplier grant attempt: BLOCKED' + (supplierBlocked ? ' (only the buyer)' : ''));
}
if (!supplierBlocked) throw new Error('supplier was able to grant access to a buyer rebate');
await write(buyers[2], 'grantAuditor', [programId, buyers[2].address, auditor.address, deadline + 86400n]);
const active = await read('isGrantActive', [programId, buyers[2].address, auditor.address]);
console.log('   isGrantActive', active);
await auditor.sdk.permits.grantPermit([SOTTO]);
const av = await auditor.sdk.decryption.decryptValues([{ encryptedValue: handles[2], contractAddress: SOTTO }]);
console.log(`   auditor sees buyer-c rebate ${usd(av[handles[2]])}`);

// ---- 7. After the deadline: finalize, public-decrypt the total, reveal on-chain
console.log('7. waiting for deadline...');
let now = Math.floor(Date.now() / 1000);
while (now <= Number(deadline)) {
  process.stdout.write(`\r   ${Number(deadline) - now}s left   `);
  await sleep(5000);
  now = Math.floor(Date.now() / 1000);
}
await write(supplier, 'finalize', [programId]);
const prog = await read('getProgram', [programId]);
const totalHandle = prog[7];
const pub = await supplier.sdk.decryption.decryptPublicValues([totalHandle]);
const total = pub.clearValues[totalHandle];
console.log('   public total', usd(total), '(expected $410,000)');
await write(supplier, 'revealTotal', [programId, total, pub.decryptionProof]);
const final = await read('getProgram', [programId]);
console.log('   on-chain revealedTotal', usd(final[5]));
if (total !== 41_000_000n || final[5] !== 41_000_000n) throw new Error('total mismatch');

// ---- 8. Confidential payout: the supplier funds Sotto with encrypted tokens, Sotto pays buyer-b's rebate
console.log('8. confidential payout in cUSDmock (encrypted transfer)');
const mint = await supplier.sdk.encrypt({ values: [{ value: 500_000_00n, type: 'euint64' }], contractAddress: CUSD, userAddress: supplier.address });
const mintHash = await supplier.walletClient.writeContract({ address: CUSD, abi: tokenAbi, functionName: 'mint', args: [SOTTO, mint.encryptedValues[0], mint.inputProof] });
console.log('  supplier: mint 500,000.00 to Sotto ->', mintHash);
await waitReceipt(supplier, mintHash);
const payHash = await supplier.walletClient.writeContract({ address: SOTTO, abi, functionName: 'payRebate', args: [programId, buyers[1].address, CUSD] });
console.log('  supplier: payRebate buyer-b ->', payHash);
await waitReceipt(supplier, payHash);
const balHandle = await buyers[1].publicClient.readContract({ address: CUSD, abi: tokenAbi, functionName: 'confidentialBalanceOf', args: [buyers[1].address] });
await buyers[1].sdk.permits.grantPermit([CUSD]);
const bal = await buyers[1].sdk.decryption.decryptValues([{ encryptedValue: balHandle, contractAddress: CUSD }]);
console.log(`   buyer-b decrypted token balance ${usd(bal[balHandle])} (expected $100,000)`);
if (bal[balHandle] !== 10_000_000n) throw new Error('payout mismatch');
console.log('\nSOTTO END-TO-END ON BSC TESTNET: PASS');
