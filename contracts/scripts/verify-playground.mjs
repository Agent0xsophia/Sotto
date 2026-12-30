import fs from "node:fs";
import assert from "node:assert/strict";
import { createPublicClient, http, keccak256, decodeFunctionData } from "viem";
const demo = "0x8b4cf140c12a4d6bb83c7800c240752ef01fe6c2",
  asset = "0xf99f6ABb5c38e12C7b3763E4bB2ddb9d402c9950";
const client = createPublicClient({
  transport: http(process.env.BSC_TESTNET_RPC_URL || "https://data-seed-prebsc-1-s1.bnbchain.org:8545"),
});
assert.equal(await client.getChainId(), 97);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
const rows = read("../../docs/playground-transactions.json");
const dir = "../artifacts/build-info/";
const build = fs
  .readdirSync(new URL(dir, import.meta.url))
  .filter((f) => f.endsWith(".output.json"))
  .map((f) => read(dir + f).output)
  .find((b) => b.contracts["project/contracts/SottoPlayground.sol"]);
assert.ok(build, "Compile with the production profile first");
const roles = { controller: demo, supplier: rows[0].from, issuer: rows[2].from, asset };
for (const [name, address] of [
  ["SottoPlayground", demo],
  ["ConfidentialUSDMock", asset],
]) {
  const k = "project/contracts/" + name + ".sol";
  const compiled = build.contracts[k][name].evm.deployedBytecode;
  const ref = build.sources[k].ast.nodes
    .find((n) => n.name === name && n.nodeType === "ContractDefinition")
    .nodes.filter((n) => n.mutability === "immutable");
  const buf = Buffer.from(compiled.object, "hex");
  for (const { name: field, id } of ref) {
    for (const { length, start } of compiled.immutableReferences[id]) {
      Buffer.from(roles[field].slice(2).padStart(length * 2, "0"), "hex").copy(buf, start);
    }
  }
  const code = await client.getCode({ address });
  assert.ok(code === "0x" + buf.toString("hex"), name + " runtime mismatch");
  console.log(name, keccak256(code));
}
const contract = build.contracts["project/contracts/SottoPlayground.sol"].SottoPlayground;
assert.equal(rows.length, 9);
for (const [i, row] of rows.entries()) {
  const [tx, r] = await Promise.all([
    client.getTransaction({ hash: row.hash }),
    client.getTransactionReceipt({ hash: row.hash }),
  ]);
  assert.equal(r.status, "success");
  assert.equal(Number(r.blockNumber), Number(row.block));
  assert.equal(tx.from.toLowerCase(), row.from.toLowerCase());
  if (!i) {
    assert.equal(r.contractAddress.toLowerCase(), demo);
    assert.ok(
      tx.input ===
        "0x" + contract.evm.bytecode.object + roles.issuer.slice(2).toLowerCase().padStart(64, "0"),
    );
  } else {
    assert.equal(tx.to.toLowerCase(), demo);
    const { functionName, args } = decodeFunctionData({ abi: contract.abi, data: tx.input });
    assert.equal(functionName, i < 3 ? "seal" : i % 2 ? "accept" : "claim");
    if (i < 3) assert.equal(args[0], i === 2);
    else if (i % 2) assert.equal(args[0], (i - 1) / 2);
    else assert.equal(row.from, rows[i - 1].from);
  }
}
console.log("PASS", rows.length, "receipts");
