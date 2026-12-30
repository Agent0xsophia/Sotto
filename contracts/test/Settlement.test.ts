import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { toHex, zeroHash } from "viem";
import { network } from "hardhat";

const DOLLAR = 100n;

void describe("Sotto confidential payout", async function () {
  const connection = await network.create();
  const { fhevm, viem, networkHelpers } = connection;
  const [issuer, supplier, buyerA, buyerB, buyerC] =
    await viem.getWalletClients();
  const addr = (w: { account: { address: `0x${string}` } }) =>
    w.account.address;
  const sotto = await viem.deployContract("Sotto");
  const token = await viem.getContractAt(
    "ConfidentialUSDMock",
    await sotto.read.asset(),
  );

  async function encryptFor(
    value: bigint,
    user: `0x${string}`,
    contractAddress: `0x${string}`,
  ) {
    return fhevm.helpers.encryptUint64({
      value,
      contractAddress,
      userAddress: user,
    });
  }

  async function program(full = false, first = 2500000n) {
    await networkHelpers.time.increase(90);
    const deadline = BigInt((await networkHelpers.time.latest()) + 3600);
    const rates: `0x${string}`[] = [];
    const mins: `0x${string}`[] = [];
    const rateProofs: `0x${string}`[] = [];
    const minProofs: `0x${string}`[] = [];
    for (const [rate, min] of [
      [200n, 0n],
      [400n, 1_000_000n * DOLLAR],
      [600n, 4_000_000n * DOLLAR],
    ] as const) {
      const r = await encryptFor(rate, addr(supplier), sotto.address);
      const m = await encryptFor(min, addr(supplier), sotto.address);
      rates.push(r.externalEuint64);
      mins.push(m.externalEuint64);
      rateProofs.push(r.inputProof);
      minProofs.push(m.inputProof);
    }
    await sotto.write.createProgram(
      [addr(issuer), true, deadline, rates, mins, rateProofs, minProofs],
      {
        account: supplier.account,
      },
    );
    const id = (await sotto.read.programCount()) - 1n;
    for (const [i, b] of (full
      ? [buyerA, buyerB, buyerC]
      : [buyerA]
    ).entries()) {
      await sotto.write.addBuyer([id, addr(b)], { account: supplier.account });
      const record = toHex(id * 10n + BigInt(i + 1), { size: 32 });
      const enc = await encryptFor(
        [first, 500000n, 5000000n][i] * DOLLAR,
        addr(issuer),
        sotto.address,
      );
      await sotto.write.certify(
        [id, addr(b), record, enc.externalEuint64, enc.inputProof],
        {
          account: issuer.account,
        },
      );
      await sotto.write.acceptRecord([id, record], { account: b.account });
    }
    return id;
  }

  async function balanceOf(buyer: typeof buyerA) {
    const handle = await token.read.confidentialBalanceOf([addr(buyer)]);
    if (handle === zeroHash) return 0n;
    return fhevm.helpers.decryptUint64({
      euint64: handle,
      contractAddress: token.address,
      userAddress: addr(buyer),
    });
  }

  async function due(id: bigint, b: typeof buyerA) {
    return fhevm.helpers.decryptUint64({
      euint64: (await sotto.read.recordOf([id, addr(b)]))[1],
      contractAddress: sotto.address,
      userAddress: addr(b),
    });
  }
  const pay = (id: bigint, b: typeof buyerA) =>
    sotto.write.payRebate([id, addr(b), token.address], {
      account: supplier.account,
    });
  const fund = (id: bigint, n: bigint) =>
    sotto.write.fund([id, n], { account: supplier.account });
  void it("isolates reserves, retries shortfalls and pays only once", async () => {
    const id = await program(),
      other = await program();
    const before = await balanceOf(buyerA);
    await fund(other, 10000000n);
    await assert.rejects(pay(id, buyerA), /not payable/);
    await networkHelpers.time.increase(3700);
    await sotto.write.finalize([id]);
    await assert.rejects(pay(id, buyerA), /unfunded/);
    await fund(id, 1n);
    await pay(id, buyerA);
    assert.equal(await due(id, buyerA), 10000000n);
    assert.equal(await balanceOf(buyerA), before);
    await fund(id, 9999999n);
    await pay(id, buyerA);
    await pay(id, buyerA);
    assert.equal(await due(id, buyerA), 0n);
    assert.equal((await balanceOf(buyerA)) - before, 10000000n);
  });
  void it("rejects unauthorized funding, payout, asset replacement and direct reserve access", async () => {
    const id = await program();
    await assert.rejects(
      sotto.write.fund([id, 1n], { account: buyerB.account }),
      /only supplier/,
    );
    await assert.rejects(
      sotto.write.payRebate([id, addr(buyerA), token.address], {
        account: buyerB.account,
      }),
      /only supplier/,
    );
    await assert.rejects(
      sotto.write.payRebate([id, addr(buyerA), sotto.address], {
        account: supplier.account,
      }),
      /wrong asset/,
    );
    await assert.rejects(
      token.write.fund([id, 1n], { account: supplier.account }),
      /controller only/,
    );
  });
  void it("never lets a transfer exceed the balance: the amount that moves is clamped on ciphertext", async function () {
    const mint = await encryptFor(50n * DOLLAR, addr(buyerB), token.address);
    await token.write.mint(
      [addr(buyerB), mint.externalEuint64, mint.inputProof],
      {
        account: buyerB.account,
      },
    );
    const tooMuch = await encryptFor(
      1_000n * DOLLAR,
      addr(buyerB),
      token.address,
    );
    await token.write.confidentialTransfer(
      [addr(buyerA), tooMuch.externalEuint64, tooMuch.inputProof],
      {
        account: buyerB.account,
      },
    );
    const handle = await token.read.confidentialBalanceOf([addr(buyerB)]);
    assert.equal(
      await fhevm.helpers.decryptUint64({
        euint64: handle,
        contractAddress: token.address,
        userAddress: addr(buyerB),
      }),
      50n * DOLLAR,
    );
  });

  void it("a wallet cannot move a ciphertext it was not given", async function () {
    const id = await program();
    const [, , , rebateHandle] = await sotto.read.getBuyer([id, addr(buyerA)]);
    await assert.rejects(
      token.write.confidentialTransfer([addr(buyerB), rebateHandle], {
        account: buyerA.account,
      }),
    );
  });

  void it("reconciles public liability with three private balance changes and no outstanding debt", async () => {
    const id = await program(true);
    const buyers = [buyerA, buyerB, buyerC];
    const before = await Promise.all(buyers.map(balanceOf));
    await fund(id, 41000000n);
    await networkHelpers.time.increase(3700);
    await sotto.write.finalize([id]);
    const { clearValue, checkSignaturesArgs } =
      await fhevm.helpers.decryptPublicUint64WithSignatures({
        euint64: (await sotto.read.getProgram([id]))[7],
      });
    assert.equal(clearValue, 41000000n);
    await assert.rejects(
      sotto.write.revealTotal([
        id,
        clearValue + 1n,
        checkSignaturesArgs.decryptionProof,
      ]),
    );
    await sotto.write.revealTotal([
      id,
      clearValue,
      checkSignaturesArgs.decryptionProof,
    ]);
    let moved = 0n;
    for (const [i, b] of buyers.entries()) {
      await pay(id, b);
      const delta = (await balanceOf(b)) - before[i];
      assert.equal(delta, [10000000n, 1000000n, 30000000n][i]);
      assert.equal(await due(id, b), 0n);
      moved += delta;
    }
    assert.equal(moved, clearValue);
    assert.equal(moved, (await sotto.read.policy([id]))[3]);
  });

  void it("distinguishes a zero award from a shortfall", async () => {
    const id = await program(false, 0n);
    const before = await balanceOf(buyerA);
    assert.equal(await due(id, buyerA), 0n);
    await fund(id, 1n);
    await networkHelpers.time.increase(3700);
    await sotto.write.finalize([id]);
    await pay(id, buyerA);
    assert.equal(await due(id, buyerA), 0n);
    assert.equal(await balanceOf(buyerA), before);
  });
  void it("rejects zero funding and repeat finalization", async () => {
    const id = await program();
    await assert.rejects(fund(id, 0n), /zero funding/);
    await networkHelpers.time.increase(3700);
    await sotto.write.finalize([id]);
    await assert.rejects(sotto.write.finalize([id]), /finalized/);
  });
});
