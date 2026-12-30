import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { createPublicClient, http, decodeFunctionData, parseEventLogs, zeroHash, keccak256 } from "viem";
import { bscTestnet } from "viem/chains";
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const { contract, asset, deployer, transactions } = read("../../web/src/v2-receipts.json");
const client = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL || "https://bsc-testnet-rpc.publicnode.com"),
});
assert.equal(await client.getChainId(), 97);
const artifact = (name) => read("../artifacts/contracts/" + name + ".sol/" + name + ".json");
const { abi, bytecode } = artifact("Sotto");
const dir = "../artifacts/build-info/";
const build = readdirSync(new URL(dir, import.meta.url))
  .filter((f) => f.endsWith(".output.json"))
  .map((f) => read(dir + f).output.contracts)
  .find((c) => "0x" + c["project/contracts/Sotto.sol"]?.Sotto.evm.bytecode.object === bytecode);
assert.ok(build, "Compile Sotto first");
for (const [name, address, other, fn] of [
  ["Sotto", contract, asset, "asset"],
  ["ConfidentialUSDMock", asset, contract, "controller"],
]) {
  const code = await client.getCode({ address });
  const compiled = build["project/contracts/" + name + ".sol"][name].evm.deployedBytecode;
  let expected = Buffer.from(compiled.object, "hex");
  assert.equal(Object.keys(compiled.immutableReferences).length, 1);
  for (const { start, length } of Object.values(compiled.immutableReferences)[0]) {
    Buffer.from(other.slice(2).padStart(length * 2, "0"), "hex").copy(expected, start);
  }
  assert.equal(code === "0x" + expected.toString("hex"), true, name + " runtime mismatch");
  assert.equal(await client.readContract({ abi: artifact(name).abi, address, functionName: fn }), other);
  console.log(name, address, keccak256(code));
}
const sequence = (program) =>
  transactions
    .filter((t) => t.program === program)
    .map((t) => t.method)
    .join(" ");
assert.equal(sequence(null), "deploy");
assert.equal(
  sequence(0),
  "createProgram addBuyer addBuyer addBuyer certify acceptRecord certify acceptRecord certify acceptRecord grantAuditor finalize revealTotal fund payRebate fund payRebate payRebate payRebate payRebate",
);
assert.equal(sequence(1), "createProgram addBuyer addBuyer certify acceptRecord finalize");
const buyers = transactions.filter((t) => t.program === 0 && t.method === "acceptRecord").map((t) => t.from);
const payments = transactions.filter((t) => t.method === "payRebate");
const funding = transactions.filter((t) => t.method === "fund");
let gas = 0n;
assert.equal(new Set(transactions.map((t) => t.hash)).size, transactions.length);
for (let i = 0; i < transactions.length; i += 3) {
  await Promise.all(
    transactions.slice(i, i + 3).map(async ({ hash, method, program, from }) => {
      const [r, t] = await Promise.all([
        client.getTransactionReceipt({ hash }),
        client.getTransaction({ hash }),
      ]);
      assert.equal(r.status, "success");
      assert.equal(t.from.toLowerCase(), from.toLowerCase());
      gas += r.gasUsed;
      if (method === "deploy") {
        assert.equal(r.contractAddress.toLowerCase(), contract.toLowerCase());
        assert.equal(t.from.toLowerCase(), deployer.toLowerCase());
        assert.ok(t.input === bytecode, "Deployment input mismatch");
        assert.equal(parseEventLogs({ abi, logs: r.logs, eventName: "AssetCreated" })[0].args.asset, asset);
      } else {
        assert.equal(t.to.toLowerCase(), contract.toLowerCase());
        const { functionName, args } = decodeFunctionData({ abi, data: t.input });
        assert.equal(functionName, method);
        assert.equal(
          method === "createProgram"
            ? parseEventLogs({ abi, logs: r.logs, eventName: "ProgramCreated" })[0].args.programId
            : args[0],
          BigInt(program),
        );
        if (method === "finalize")
          assert.equal(
            parseEventLogs({ abi, logs: r.logs, eventName: "Finalized" })[0].args.totalHandle === zeroHash,
            program === 1,
          );
        if (method === "fund") assert.equal(args[1], hash === funding[0].hash ? 1n : 40999999n);
        if (method === "payRebate") {
          assert.equal(args[2], asset);
          assert.equal(
            args[1].toLowerCase(),
            buyers[[0, 0, 1, 2, 0][payments.findIndex((t) => t.hash === hash)]].toLowerCase(),
          );
        }
        if (method === "revealTotal") assert.equal(args[1], 41000000n);
      }
      console.log(String(r.blockNumber), method, String(r.gasUsed));
    }),
  );
}
console.log("Verified", transactions.length, "transactions, gas", String(gas));
