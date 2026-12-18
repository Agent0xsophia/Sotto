import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { network } from 'hardhat';

const DOLLAR = 100n;

void describe('Sotto confidential payout', async function () {
  const connection = await network.create();
  const { fhevm, viem, networkHelpers } = connection;
  const [, supplier, buyerA, buyerB] = await viem.getWalletClients();
  const addr = (w: { account: { address: `0x${string}` } }) => w.account.address;
  const sotto = await viem.deployContract('Sotto');
  const token = await viem.deployContract('ConfidentialUSDMock');

  async function encryptFor(value: bigint, user: `0x${string}`, contractAddress: `0x${string}`) {
    return fhevm.helpers.encryptUint64({ value, contractAddress, userAddress: user });
  }

  async function program() {
    const deadline = BigInt((await networkHelpers.time.latest()) + 3600);
    const rates: `0x${string}`[] = [];
    const mins: `0x${string}`[] = [];
    const rateProofs: `0x${string}`[] = [];
    const minProofs: `0x${string}`[] = [];
    for (const [rate, min] of [[200n, 0n], [400n, 1_000_000n * DOLLAR]] as const) {
      const r = await encryptFor(rate, addr(supplier), sotto.address);
      const m = await encryptFor(min, addr(supplier), sotto.address);
      rates.push(r.externalEuint64);
      mins.push(m.externalEuint64);
      rateProofs.push(r.inputProof);
      minProofs.push(m.inputProof);
    }
    await sotto.write.createProgram([deadline, rates, mins, rateProofs, minProofs], { account: supplier.account });
    const id = (await sotto.read.programCount()) - 1n;
    for (const b of [buyerA, buyerB]) await sotto.write.addBuyer([id, addr(b)], { account: supplier.account });
    const enc = await encryptFor(2_500_000n * DOLLAR, addr(buyerA), sotto.address);
    await sotto.write.submitVolume([id, enc.externalEuint64, enc.inputProof], { account: buyerA.account });
    return id;
  }

  async function balanceOf(buyer: typeof buyerA) {
    const handle = await token.read.confidentialBalanceOf([addr(buyer)]);
    return fhevm.helpers.decryptUint64({ euint64: handle, contractAddress: token.address, userAddress: addr(buyer) });
  }

  void it('pays a rebate as an encrypted transfer, and the buyer sees only its own balance', async function () {
    const id = await program();
    const mint = await encryptFor(500_000n * DOLLAR, addr(supplier), token.address);
    await token.write.mint([sotto.address, mint.externalEuint64, mint.inputProof], { account: supplier.account });

    await sotto.write.payRebate([id, addr(buyerA), token.address], { account: supplier.account });
    const [, , , , paid, paidToken] = await sotto.read.getBuyer([id, addr(buyerA)]);
    assert.equal(paid, true);
    assert.equal(paidToken.toLowerCase(), token.address.toLowerCase());
    assert.equal(await balanceOf(buyerA), 100_000n * DOLLAR); // $2.5M at 4%
    assert.equal(await token.read.confidentialBalanceOf([addr(buyerB)]), '0x0000000000000000000000000000000000000000000000000000000000000000');
    await assert.rejects(sotto.write.payRebate([id, addr(buyerA), token.address], { account: supplier.account }), /already paid/);
  });

  void it('only the supplier of the programme can trigger a rebate payout', async function () {
    const id = await program();
    const mint = await encryptFor(500_000n * DOLLAR, addr(supplier), token.address);
    await token.write.mint([sotto.address, mint.externalEuint64, mint.inputProof], { account: supplier.account });
    await assert.rejects(sotto.write.payRebate([id, addr(buyerA), token.address], { account: buyerA.account }), /only supplier/);
    await assert.rejects(sotto.write.payRebate([id, addr(buyerA), token.address], { account: buyerB.account }), /only supplier/);
    const [, , , , paid] = await sotto.read.getBuyer([id, addr(buyerA)]);
    assert.equal(paid, false);
  });
  void it('never lets a transfer exceed the balance: the amount that moves is clamped on ciphertext', async function () {
    const mint = await encryptFor(50n * DOLLAR, addr(buyerB), token.address);
    await token.write.mint([addr(buyerB), mint.externalEuint64, mint.inputProof], { account: buyerB.account });
    const tooMuch = await encryptFor(1_000n * DOLLAR, addr(buyerB), token.address);
    await token.write.confidentialTransfer([addr(buyerA), tooMuch.externalEuint64, tooMuch.inputProof], { account: buyerB.account });
    const handle = await token.read.confidentialBalanceOf([addr(buyerB)]);
    assert.equal(await fhevm.helpers.decryptUint64({ euint64: handle, contractAddress: token.address, userAddress: addr(buyerB) }), 50n * DOLLAR);
  });

  void it('a wallet cannot move a ciphertext it was not given', async function () {
    const id = await program();
    const [, , , rebateHandle] = await sotto.read.getBuyer([id, addr(buyerA)]);
    await assert.rejects(token.write.confidentialTransfer([addr(buyerB), rebateHandle], { account: buyerA.account }));
  });
});
