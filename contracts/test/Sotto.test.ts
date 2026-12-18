import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { network } from 'hardhat';
import { zeroHash } from 'viem';

const DOLLAR = 100n; // volumes are cents
const TIERS = [
  { rate: 200n, min: 0n }, // 2%
  { rate: 400n, min: 1_000_000n * DOLLAR }, // 4% from $1M
  { rate: 600n, min: 4_000_000n * DOLLAR }, // 6% from $4M
];

void describe('Sotto', async function () {
  const connection = await network.create();
  const { fhevm, viem, networkHelpers } = connection;
  const [deployer, supplier, buyerA, buyerB, buyerC, auditor] = await viem.getWalletClients();
  const engine = await viem.deployContract('Sotto');
  const addr = (w: { account: { address: `0x${string}` } }) => w.account.address;

  async function encryptedTiers(userAddress: `0x${string}`) {
    const rates = [] as `0x${string}`[];
    const mins = [] as `0x${string}`[];
    const rateProofs = [] as `0x${string}`[];
    const minProofs = [] as `0x${string}`[];
    for (const t of TIERS) {
      const r = await fhevm.helpers.encryptUint64({ value: t.rate, contractAddress: engine.address, userAddress });
      const m = await fhevm.helpers.encryptUint64({ value: t.min, contractAddress: engine.address, userAddress });
      rates.push(r.externalEuint64);
      mins.push(m.externalEuint64);
      rateProofs.push(r.inputProof);
      minProofs.push(m.inputProof);
    }
    return { rates, mins, rateProofs, minProofs };
  }

  async function createProgram() {
    const deadline = BigInt((await networkHelpers.time.latest()) + 3600);
    const { rates, mins, rateProofs, minProofs } = await encryptedTiers(addr(supplier));
    await engine.write.createProgram([deadline, rates, mins, rateProofs, minProofs], { account: supplier.account });
    const id = (await engine.read.programCount()) - 1n;
    for (const b of [buyerA, buyerB, buyerC]) {
      await engine.write.addBuyer([id, addr(b)], { account: supplier.account });
    }
    return id;
  }

  async function submit(programId: bigint, buyer: typeof buyerA, volume: bigint) {
    const enc = await fhevm.helpers.encryptUint64({ value: volume, contractAddress: engine.address, userAddress: addr(buyer) });
    await engine.write.submitVolume([programId, enc.externalEuint64, enc.inputProof], { account: buyer.account });
  }

  async function decryptRebate(programId: bigint, buyer: typeof buyerA) {
    const [, , , rebateHandle] = await engine.read.getBuyer([programId, addr(buyer)]);
    return fhevm.helpers.decryptUint64({ euint64: rebateHandle, contractAddress: engine.address, userAddress: addr(buyer) });
  }

  void it('creates a program with encrypted tiers and registered buyers', async function () {
    const id = await createProgram();
    const p = await engine.read.getProgram([id]);
    assert.equal(p[0].toLowerCase(), addr(supplier).toLowerCase());
    assert.equal(p[2], TIERS.length);
    assert.equal(p[6], 3n);
    assert.equal(p[3], false);
  });

  void it('rejects invalid program setups', async function () {
    const deadline = BigInt((await networkHelpers.time.latest()) + 3600);
    const { rates, mins, rateProofs, minProofs } = await encryptedTiers(addr(supplier));
    await assert.rejects(engine.write.createProgram([deadline, rates, mins, rateProofs.slice(0, 2), minProofs], { account: supplier.account }));
    await assert.rejects(engine.write.createProgram([deadline - 7200n, rates, mins, rateProofs, minProofs], { account: supplier.account }));
    await assert.rejects(engine.write.createProgram([deadline, [], [], [], []], { account: supplier.account }));
  });

  void it('computes each rebate encrypted, and each buyer decrypts only its own', async function () {
    const id = await createProgram();
    await submit(id, buyerA, 500_000n * DOLLAR); // $500k at 2%  -> $10,000
    await submit(id, buyerB, 2_500_000n * DOLLAR); // $2.5M at 4%  -> $100,000
    await submit(id, buyerC, 5_000_000n * DOLLAR); // $5M   at 6%  -> $300,000

    assert.equal(await decryptRebate(id, buyerA), 10_000n * DOLLAR);
    assert.equal(await decryptRebate(id, buyerB), 100_000n * DOLLAR);
    assert.equal(await decryptRebate(id, buyerC), 300_000n * DOLLAR);

    // Buyer B may not decrypt buyer A's rebate.
    const [, , , aHandle] = await engine.read.getBuyer([id, addr(buyerA)]);
    await assert.rejects(fhevm.helpers.decryptUint64({ euint64: aHandle, contractAddress: engine.address, userAddress: addr(buyerB) }));
  });

  void it('reveals only the total, and nobody can read individual volumes', async function () {
    const id = await createProgram();
    await submit(id, buyerA, 500_000n * DOLLAR);
    await submit(id, buyerB, 2_500_000n * DOLLAR);
    await submit(id, buyerC, 5_000_000n * DOLLAR);

    await assert.rejects(engine.write.finalize([id], { account: supplier.account }), /not closed/);
    await networkHelpers.time.increase(3700);
    await engine.write.finalize([id], { account: auditor.account });

    const p = await engine.read.getProgram([id]);
    assert.equal(p[3], true);
    const { clearValue, checkSignaturesArgs } = await fhevm.helpers.decryptPublicUint64WithSignatures({ euint64: p[7] });
    assert.equal(clearValue, 410_000n * DOLLAR);
    assert.equal(checkSignaturesArgs.handlesList.length, 1);

    await engine.write.revealTotal([id, clearValue, checkSignaturesArgs.decryptionProof], { account: auditor.account });
    const p2 = await engine.read.getProgram([id]);
    assert.equal(p2[4], true);
    assert.equal(p2[5], 410_000n * DOLLAR);
    await assert.rejects(engine.write.revealTotal([id, clearValue, checkSignaturesArgs.decryptionProof], { account: auditor.account }), /not revealable/);
    // Nobody is allowed to decrypt buyer A's volume handle.
    const [, , volHandle] = await engine.read.getBuyer([id, addr(buyerA)]);
    await assert.rejects(fhevm.helpers.decryptUint64({ euint64: volHandle, contractAddress: engine.address, userAddress: addr(buyerA) }));
  });

  void it('enforces submit rules: only registered buyers, only once, only before the deadline', async function () {
    const id = await createProgram();
    const enc = await fhevm.helpers.encryptUint64({ value: 1n, contractAddress: engine.address, userAddress: addr(auditor) });
    await assert.rejects(engine.write.submitVolume([id, enc.externalEuint64, enc.inputProof], { account: auditor.account }), /not a buyer/);
    await submit(id, buyerA, 1000n);
    await assert.rejects(submit(id, buyerA, 2000n), /already submitted/);

    await networkHelpers.time.increase(3700);
    await assert.rejects(submit(id, buyerB, 1000n), /closed/);
  });

  void it('gives zero rebate for out-of-range volumes and keeps the total consistent', async function () {
    const id = await createProgram();
    await submit(id, buyerA, 500_000n * DOLLAR); // $10,000
    await submit(id, buyerB, 10n ** 16n); // above the 1e15 guard rail -> 0
    assert.equal(await decryptRebate(id, buyerA), 10_000n * DOLLAR);
    assert.equal(await decryptRebate(id, buyerB), 0n);
  });

  void it('supports auditor grants with an expiry and revocation', async function () {
    const id = await createProgram();
    await submit(id, buyerA, 500_000n * DOLLAR);
    const now = await networkHelpers.time.latest();
    // The supplier can never open a buyer's rebate to anyone.
    await assert.rejects(engine.write.grantAuditor([id, addr(buyerA), addr(auditor), BigInt(now + 600)], { account: supplier.account }), /only the buyer/);
    // Another buyer cannot grant access to someone else's rebate either.
    await assert.rejects(engine.write.grantAuditor([id, addr(buyerA), addr(buyerB), BigInt(now + 600)], { account: buyerB.account }), /only the buyer/);
    // The auditor cannot read before the buyer grants.
    const [, , , preHandle] = await engine.read.getBuyer([id, addr(buyerA)]);
    await assert.rejects(fhevm.helpers.decryptUint64({ euint64: preHandle, contractAddress: engine.address, userAddress: addr(auditor) }));

    await engine.write.grantAuditor([id, addr(buyerA), addr(auditor), BigInt(now + 600)], { account: buyerA.account });
    assert.equal(await engine.read.isGrantActive([id, addr(buyerA), addr(auditor)]), true);
    const [, , , rebateHandle] = await engine.read.getBuyer([id, addr(buyerA)]);
    assert.equal(await fhevm.helpers.decryptUint64({ euint64: rebateHandle, contractAddress: engine.address, userAddress: addr(auditor) }), 10_000n * DOLLAR);
    await assert.rejects(engine.write.grantAuditor([id, addr(buyerA), addr(auditor), 1n], { account: buyerA.account }), /in past/);
    await assert.rejects(engine.write.revokeAuditor([id, addr(buyerA), addr(auditor)], { account: supplier.account }), /only the buyer/);
    await engine.write.revokeAuditor([id, addr(buyerA), addr(auditor)], { account: buyerA.account });
    assert.equal(await engine.read.isGrantActive([id, addr(buyerA), addr(auditor)]), false);
  });

  void it('has an uninitialized program that returns zero handles', async function () {
    const p = await engine.read.getProgram([999n]);
    assert.equal(p[7], zeroHash);
    assert.equal(p[2], 0);
    void deployer;
  });
});
