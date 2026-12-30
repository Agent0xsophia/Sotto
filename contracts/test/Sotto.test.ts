import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { zeroHash, toHex, zeroAddress } from "viem";

const DOLLAR = 100n; // volumes are cents
const TIERS = [
  { rate: 200n, min: 0n }, // 2%
  { rate: 400n, min: 1_000_000n * DOLLAR }, // 4% from $1M
  { rate: 600n, min: 4_000_000n * DOLLAR }, // 6% from $4M
];

void describe("Sotto", async function () {
  const connection = await network.create();
  const { fhevm, viem, networkHelpers } = connection;
  const [deployer, supplier, buyerA, buyerB, buyerC, auditor] =
    await viem.getWalletClients();
  const engine = await viem.deployContract("Sotto");
  const addr = (w: { account: { address: `0x${string}` } }) =>
    w.account.address;

  async function encryptedTiers(userAddress: `0x${string}`, tiers = TIERS) {
    const rates = [] as `0x${string}`[];
    const mins = [] as `0x${string}`[];
    const rateProofs = [] as `0x${string}`[];
    const minProofs = [] as `0x${string}`[];
    for (const t of tiers) {
      const r = await fhevm.helpers.encryptUint64({
        value: t.rate,
        contractAddress: engine.address,
        userAddress,
      });
      const m = await fhevm.helpers.encryptUint64({
        value: t.min,
        contractAddress: engine.address,
        userAddress,
      });
      rates.push(r.externalEuint64);
      mins.push(m.externalEuint64);
      rateProofs.push(r.inputProof);
      minProofs.push(m.inputProof);
    }
    return { rates, mins, rateProofs, minProofs };
  }

  async function createProgram(tiers = TIERS, publish = true) {
    await networkHelpers.time.increase(90);
    const deadline = BigInt((await networkHelpers.time.latest()) + 3600);
    const { rates, mins, rateProofs, minProofs } = await encryptedTiers(
      addr(supplier),
      tiers,
    );
    await engine.write.createProgram(
      [addr(deployer), publish, deadline, rates, mins, rateProofs, minProofs],
      { account: supplier.account },
    );
    const id = (await engine.read.programCount()) - 1n;
    for (const b of [buyerA, buyerB, buyerC]) {
      await engine.write.addBuyer([id, addr(b)], { account: supplier.account });
    }
    return id;
  }

  async function submit(
    programId: bigint,
    buyer: typeof buyerA,
    volume: bigint,
  ) {
    const record = toHex(
      programId * 100n + BigInt([buyerA, buyerB, buyerC].indexOf(buyer) + 1),
      {
        size: 32,
      },
    );
    if (!(await engine.read.getBuyer([programId, addr(buyer)]))[1]) {
      const enc = await fhevm.helpers.encryptUint64({
        value: volume,
        contractAddress: engine.address,
        userAddress: addr(deployer),
      });
      await engine.write.certify(
        [programId, addr(buyer), record, enc.externalEuint64, enc.inputProof],
        {
          account: deployer.account,
        },
      );
    }
    await engine.write.acceptRecord([programId, record], {
      account: buyer.account,
    });
  }

  async function decryptRebate(programId: bigint, buyer: typeof buyerA) {
    const [, , , rebateHandle] = await engine.read.getBuyer([
      programId,
      addr(buyer),
    ]);
    return fhevm.helpers.decryptUint64({
      euint64: rebateHandle,
      contractAddress: engine.address,
      userAddress: addr(buyer),
    });
  }

  void it("creates a program with encrypted tiers and registered buyers", async function () {
    const id = await createProgram();
    const p = await engine.read.getProgram([id]);
    assert.equal(p[0].toLowerCase(), addr(supplier).toLowerCase());
    assert.equal(p[2], TIERS.length);
    assert.equal(p[6], 3n);
    assert.equal(p[3], false);
  });

  void it("rejects invalid program setups", async function () {
    const deadline = BigInt((await networkHelpers.time.latest()) + 3600);
    const { rates, mins, rateProofs, minProofs } = await encryptedTiers(
      addr(supplier),
    );
    await assert.rejects(
      engine.write.createProgram(
        [
          addr(deployer),
          true,
          deadline,
          rates,
          mins,
          rateProofs.slice(0, 2),
          minProofs,
        ],
        { account: supplier.account },
      ),
    );
    await assert.rejects(
      engine.write.createProgram(
        [
          addr(deployer),
          true,
          deadline - 7200n,
          rates,
          mins,
          rateProofs,
          minProofs,
        ],
        { account: supplier.account },
      ),
    );
    await assert.rejects(
      engine.write.createProgram(
        [addr(deployer), true, deadline, [], [], [], []],
        {
          account: supplier.account,
        },
      ),
    );
  });

  void it("computes each rebate encrypted, and each buyer decrypts only its own", async function () {
    const id = await createProgram();
    await submit(id, buyerA, 500_000n * DOLLAR); // $500k at 2%  -> $10,000
    await submit(id, buyerB, 2_500_000n * DOLLAR); // $2.5M at 4%  -> $100,000
    await submit(id, buyerC, 5_000_000n * DOLLAR); // $5M   at 6%  -> $300,000

    assert.equal(await decryptRebate(id, buyerA), 10_000n * DOLLAR);
    assert.equal(await decryptRebate(id, buyerB), 100_000n * DOLLAR);
    assert.equal(await decryptRebate(id, buyerC), 300_000n * DOLLAR);

    // Buyer B may not decrypt buyer A's rebate.
    const [, , , aHandle] = await engine.read.getBuyer([id, addr(buyerA)]);
    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: aHandle,
        contractAddress: engine.address,
        userAddress: addr(buyerB),
      }),
    );
  });

  void it("reveals only the total, and nobody can read individual volumes", async function () {
    const id = await createProgram();
    await submit(id, buyerA, 500_000n * DOLLAR);
    await submit(id, buyerB, 2_500_000n * DOLLAR);
    await submit(id, buyerC, 5_000_000n * DOLLAR);

    await assert.rejects(
      engine.write.finalize([id], { account: supplier.account }),
      /not closed/,
    );
    await networkHelpers.time.increase(3700);
    await engine.write.finalize([id], { account: auditor.account });

    const p = await engine.read.getProgram([id]);
    assert.equal(p[3], true);
    const { clearValue, checkSignaturesArgs } =
      await fhevm.helpers.decryptPublicUint64WithSignatures({
        euint64: p[7],
      });
    assert.equal(clearValue, 410_000n * DOLLAR);
    assert.equal(checkSignaturesArgs.handlesList.length, 1);

    await engine.write.revealTotal(
      [id, clearValue, checkSignaturesArgs.decryptionProof],
      {
        account: auditor.account,
      },
    );
    const p2 = await engine.read.getProgram([id]);
    assert.equal(p2[4], true);
    assert.equal(p2[5], 410_000n * DOLLAR);
    await assert.rejects(
      engine.write.revealTotal(
        [id, clearValue, checkSignaturesArgs.decryptionProof],
        {
          account: auditor.account,
        },
      ),
      /not revealable/,
    );
    // Nobody is allowed to decrypt buyer A's volume handle.
    const [, , volHandle] = await engine.read.getBuyer([id, addr(buyerA)]);
    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: volHandle,
        contractAddress: engine.address,
        userAddress: addr(buyerA),
      }),
    );
  });

  void it("enforces submit rules: only registered buyers, only once, only before the deadline", async function () {
    const id = await createProgram();
    const enc = await fhevm.helpers.encryptUint64({
      value: 1n,
      contractAddress: engine.address,
      userAddress: addr(auditor),
    });
    await assert.rejects(
      engine.write.acceptRecord([id, enc.externalEuint64], {
        account: auditor.account,
      }),
      /not a buyer/,
    );
    await submit(id, buyerA, 1000n);
    await assert.rejects(submit(id, buyerA, 2000n), /already submitted/);

    await networkHelpers.time.increase(3700);
    await assert.rejects(submit(id, buyerB, 1000n), /closed/);
  });

  void it("gives zero rebate for out-of-range volumes and keeps the total consistent", async function () {
    const id = await createProgram();
    await submit(id, buyerA, 500_000n * DOLLAR); // $10,000
    await submit(id, buyerB, 10n ** 16n); // above the 1e15 guard rail -> 0
    assert.equal(await decryptRebate(id, buyerA), 10_000n * DOLLAR);
    assert.equal(await decryptRebate(id, buyerB), 0n);
  });

  void it("removes the auditor listing without pretending to erase persistent permission", async function () {
    const id = await createProgram();
    await submit(id, buyerA, 500_000n * DOLLAR);
    const now = await networkHelpers.time.latest();
    // The supplier can never open a buyer's rebate to anyone.
    await assert.rejects(
      engine.write.grantAuditor(
        [id, addr(buyerA), addr(auditor), BigInt(now + 600)],
        {
          account: supplier.account,
        },
      ),
      /only the buyer/,
    );
    // Another buyer cannot grant access to someone else's rebate either.
    await assert.rejects(
      engine.write.grantAuditor(
        [id, addr(buyerA), addr(buyerB), BigInt(now + 600)],
        {
          account: buyerB.account,
        },
      ),
      /only the buyer/,
    );
    // The auditor cannot read before the buyer grants.
    const [, , , preHandle] = await engine.read.getBuyer([id, addr(buyerA)]);
    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: preHandle,
        contractAddress: engine.address,
        userAddress: addr(auditor),
      }),
    );

    await engine.write.grantAuditor(
      [id, addr(buyerA), addr(auditor), BigInt(now + 600)],
      {
        account: buyerA.account,
      },
    );
    assert.equal(
      await engine.read.isGrantActive([id, addr(buyerA), addr(auditor)]),
      true,
    );
    const [, , , rebateHandle] = await engine.read.getBuyer([id, addr(buyerA)]);
    assert.equal(
      await fhevm.helpers.decryptUint64({
        euint64: rebateHandle,
        contractAddress: engine.address,
        userAddress: addr(auditor),
      }),
      10_000n * DOLLAR,
    );
    await assert.rejects(
      engine.write.grantAuditor([id, addr(buyerA), addr(auditor), 1n], {
        account: buyerA.account,
      }),
      /in past/,
    );
    await assert.rejects(
      engine.write.revokeAuditor([id, addr(buyerA), addr(auditor)], {
        account: supplier.account,
      }),
      /only the buyer/,
    );
    await engine.write.revokeAuditor([id, addr(buyerA), addr(auditor)], {
      account: buyerA.account,
    });
    assert.equal(
      await engine.read.isGrantActive([id, addr(buyerA), addr(auditor)]),
      false,
    );
  });

  void it("has an uninitialized program that returns zero handles", async function () {
    const p = await engine.read.getProgram([999n]);
    assert.equal(p[7], zeroHash);
    assert.equal(p[2], 0);
  });

  void it("binds the issuer, record, buyer and programme, rejecting duplicates and substitutions", async () => {
    const id = await createProgram();
    const enc = await fhevm.helpers.encryptUint64({
      value: 100n,
      contractAddress: engine.address,
      userAddress: addr(deployer),
    });
    const record = toHex(999999n, { size: 32 });
    const args = [
      id,
      addr(buyerA),
      record,
      enc.externalEuint64,
      enc.inputProof,
    ] as const;
    await assert.rejects(
      engine.write.certify(args, { account: supplier.account }),
      /only issuer/,
    );
    await engine.write.certify(args, { account: deployer.account });
    await assert.rejects(
      engine.write.acceptRecord([id, zeroHash], { account: buyerA.account }),
      /wrong record/,
    );
    await assert.rejects(
      engine.write.acceptRecord([id, record], { account: buyerB.account }),
      /wrong record/,
    );
    const next = await createProgram();
    await assert.rejects(
      engine.write.certify(
        [next, addr(buyerA), record, enc.externalEuint64, enc.inputProof],
        {
          account: deployer.account,
        },
      ),
      /duplicate record/,
    );
    await assert.rejects(
      engine.write.certify(
        [
          next,
          addr(buyerA),
          toHex(999998n, { size: 32 }),
          enc.externalEuint64,
          enc.inputProof,
        ],
        { account: deployer.account },
      ),
      /reused input/,
    );
    await assert.rejects(
      engine.write.addBuyer([id, zeroAddress], { account: supplier.account }),
      /invalid buyer/,
    );
  });

  for (const n of [0, 1, 2, 3])
    void it(
      "keeps aggregate private for " + n + " accepted records under policy",
      async () => {
        const id = await createProgram(TIERS, n < 3);
        for (const b of [buyerA, buyerB, buyerC].slice(0, n))
          await submit(id, b, 100n);
        await networkHelpers.time.increase(3700);
        await engine.write.finalize([id]);
        await assert.rejects(
          engine.write.revealTotal([id, 0n, "0x"]),
          /not revealable/,
        );
        if (n)
          await assert.rejects(
            fhevm.helpers.decryptPublicUint64WithSignatures({
              euint64: (await engine.read.getProgram([id]))[7],
            }),
          );
        await assert.rejects(
          engine.write.addBuyer([id, addr(auditor)], {
            account: supplier.account,
          }),
          /closed/,
        );
      },
    );

  void it("respects a positive first threshold, equality and truncation to cents", async () => {
    const id = await createProgram([{ min: 100n, rate: 333n }]);
    for (const [i, b] of [buyerA, buyerB, buyerC].entries()) {
      await submit(id, b, 99n + BigInt(i));
      assert.equal(await decryptRebate(id, b), [0n, 3n, 3n][i]);
    }
  });
  for (const tiers of [
    [{ min: 0n, rate: 10001n }],
    [
      { min: 1n, rate: 100n },
      { min: 0n, rate: 200n },
    ],
  ])
    void it("fails closed on invalid ladder " + tiers.length, async () => {
      const id = await createProgram(tiers);
      await submit(id, buyerA, 10000n);
      assert.equal(await decryptRebate(id, buyerA), 0n);
    });

  void it("selects the eighth tier at maximum volume", async () => {
    const id = await createProgram(
      Array.from({ length: 8 }, (_, i) => ({
        min: BigInt(i),
        rate: i === 7 ? 10000n : 0n,
      })),
    );
    await submit(id, buyerA, 10000000000000n);
    assert.equal(await decryptRebate(id, buyerA), 10000000000000n);
  });

  void it("rejects supplier self-certification and forbidden participants", async () => {
    const id = await createProgram();
    const { rates, mins, rateProofs, minProofs } = await encryptedTiers(
      addr(supplier),
    );
    const deadline = BigInt(await networkHelpers.time.latest()) + 600n;
    for (const issuer of [zeroAddress, addr(supplier)]) {
      await assert.rejects(
        engine.write.createProgram(
          [issuer, true, deadline, rates, mins, rateProofs, minProofs],
          { account: supplier.account },
        ),
        /invalid issuer/,
      );
    }
    for (const b of [supplier, deployer]) {
      await assert.rejects(
        engine.write.addBuyer([id, addr(b)], { account: supplier.account }),
        /invalid buyer/,
      );
    }
    await assert.rejects(
      engine.write.addBuyer([id, addr(buyerA)], { account: supplier.account }),
      /buyer exists/,
    );
    await assert.rejects(
      engine.write.addBuyer([id, addr(auditor)], { account: buyerA.account }),
      /only supplier/,
    );
  });
  void it("closes the acceptance window even when the issuer submitted on time", async () => {
    const id = await createProgram();
    const enc = await fhevm.helpers.encryptUint64({
      value: 100n,
      contractAddress: engine.address,
      userAddress: addr(deployer),
    });
    const record = toHex(990100n, { size: 32 });
    await engine.write.certify(
      [id, addr(buyerA), record, enc.externalEuint64, enc.inputProof],
      { account: deployer.account },
    );
    await networkHelpers.time.increase(3700);
    await assert.rejects(
      engine.write.acceptRecord([id, record], { account: buyerA.account }),
      /closed/,
    );
    assert.equal((await engine.read.policy([id]))[2], 0n);
  });
});
