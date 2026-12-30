import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { zeroHash, type Address, type Hex } from "viem";
void describe("One-wallet testnet rehearsal", async () => {
  const { viem, fhevm } = await network.create();
  const [supplier, issuer, a, b, c] = await viem.getWalletClients();
  const pg = await viem.deployContract("SottoPlayground", [issuer.account.address]);
  const token = await viem.getContractAt("ConfidentialUSDMock", await pg.read.asset());
  const enc = async (sales: boolean, values: bigint[]) => {
    const account = (sales ? issuer : supplier).account;
    const vals = await Promise.all(
      values.map((value) =>
        fhevm.helpers.encryptUint64({ value, contractAddress: pg.address, userAddress: account.address }),
      ),
    );
    return [
      sales,
      vals.map((x) => x.externalEuint64) as [Hex, Hex, Hex],
      vals.map((x) => x.inputProof) as [Hex, Hex, Hex],
    ] as const;
  };
  const open = (euint64: Hex, userAddress: Address, contractAddress: Address = pg.address) =>
    fhevm.helpers.decryptUint64({ euint64, contractAddress, userAddress });
  it("requires distinct setup roles and sealed inputs", async () => {
    await assert.rejects(
      viem.deployContract("SottoPlayground", [supplier.account.address]),
      /independent issuer/,
    );
    await assert.rejects(pg.write.accept([1], { account: a.account }), /not ready/);
    const rates = await enc(false, [200n, 400n, 1000000n]);
    const amounts = await enc(true, [250000n, 1000000n, 2500000n]);
    await assert.rejects(pg.write.seal(rates, { account: issuer.account }), /supplier only/);
    await assert.rejects(pg.write.seal(amounts, { account: supplier.account }), /issuer only/);
    await pg.write.seal(rates, { account: supplier.account });
    await pg.write.seal(amounts, { account: issuer.account });
    await assert.rejects(pg.write.seal(rates, { account: supplier.account }), /sealed/);
    await assert.rejects(pg.write.seal(amounts, { account: issuer.account }), /sealed/);
  });
  it("refuses out-of-range samples and premature claims", async () => {
    for (const i of [0, 4])
      await assert.rejects(pg.write.accept([i], { account: a.account }), /invalid sample/);
    await assert.rejects(pg.write.claim({ account: a.account }), /accept first/);
  });
  for (const [i, w] of [a, b, c].entries()) {
    it("calculates and reconciles sample " + (i + 1) + " exactly once", async () => {
      const account = w.account,
        addr = account.address,
        expected = [5000n, 40000n, 100000n][i];
      await pg.write.accept([i + 1], { account });
      const [sample, h, sent] = await pg.read.trial([addr]);
      assert.equal(sample, i + 1);
      assert.equal(sent, zeroHash);
      assert.equal(await open(h, addr), expected);
      await assert.rejects(open(h, issuer.account.address));
      await assert.rejects(pg.write.accept([1], { account }), /already accepted/);
      await pg.write.claim({ account });
      const credited = (await pg.read.trial([addr]))[2];
      assert.equal(await open(credited, addr), expected);
      assert.equal(await open(await token.read.confidentialBalanceOf([addr]), addr, token.address), expected);
      await assert.rejects(pg.write.claim({ account }), /already claimed/);
    });
  }
});
