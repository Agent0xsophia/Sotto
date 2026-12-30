// Operator-only script. Run from contracts after compiling with the production profile.
import fs from "node:fs";
import { resolve } from "node:path";
import { createPublicClient, createWalletClient, http, isAddress, zeroHash, keccak256 } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bscTestnet } from "viem/chains";
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { bscTestnet as fhe } from "@zama-fhe/sdk/chains";
import { node } from "@zama-fhe/sdk/node";
process.on("uncaughtException", (e) => {
  console.error(
    "Stopped",
    String(e.shortMessage || e.message)
      .replace(/0x[a-f0-9]{64,}/gi, "[data]")
      .slice(0, 220),
  );
  process.exit(1);
});
const env = process.env,
  dir = env.SOTTO_WALLET_DIR;
const readJSON = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const { abi, bytecode } = readJSON(
  env.PLAY_ARTIFACT || "artifacts/contracts/SottoPlayground.sol/SottoPlayground.json",
);
const tokenAbi = readJSON("artifacts/contracts/ConfidentialUSDMock.sol/ConfidentialUSDMock.json").abi;
const people = readJSON(resolve(dir, "wallets.testnet.json")).wallets;
if (!people.some((w) => w.id === "issuer")) people.push(readJSON(resolve(dir, "sotto-issuer.testnet.json")));
const url = env.BSC_TESTNET_RPC_URL || "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
const client = createPublicClient({ chain: bscTestnet, transport: http(url) });
if ((await client.getChainId()) !== 97 || env.LIVE_PLAYGROUND !== "97") throw Error("Testnet only");
const actor = (id) => {
  const account = privateKeyToAccount(people.find((w) => w.id === id).privateKey);
  const walletClient = createWalletClient({ account, chain: bscTestnet, transport: http(url) });
  const sdk = new ZamaSDK(
    createConfig({ chains: [fhe], publicClient: client, walletClient, relayers: { [fhe.id]: node() } }),
  );
  return { walletClient, sdk, address: account.address };
};
const supplier = actor("supplier"),
  issuer = actor("issuer");
const receipt = async (hash, step) => {
  console.log(step, hash);
  const r = await client.waitForTransactionReceipt({ hash, confirmations: 2 });
  if (r.status !== "success") throw Error("Reverted " + step);
  return r;
};
let address = env.PLAY_ADDRESS;
if (!address && env.PLAY_MODE === "deploy") {
  const r = await receipt(
    await supplier.walletClient.deployContract({ abi, bytecode, args: [issuer.address] }),
    "deploy",
  );
  address = r.contractAddress;
}
if (!isAddress(address)) throw Error("Provide PLAY_ADDRESS");
console.log("Playground", address);
const read = (functionName, args = []) => client.readContract({ address, abi, functionName, args });
const write = async ({ walletClient }, functionName, args, step) =>
  receipt(await walletClient.writeContract({ address, abi, functionName, args }), step);
if ((await read("issuer")) !== issuer.address || (await read("supplier")) !== supplier.address)
  throw Error("Role mismatch");
const asset = await read("asset");
if (
  (await client.readContract({ address: asset, abi: tokenAbi, functionName: "controller" })).toLowerCase() !==
  address.toLowerCase()
)
  throw Error("Controller mismatch");
console.log("Asset", asset, "Runtime", keccak256(await client.getCode({ address })));
if (["setup", "deploy"].includes(env.PLAY_MODE)) {
  for (const [who, sales, vals, flag] of [
    [supplier, false, [200n, 400n, 1000000n], "priced"],
    [issuer, true, [250000n, 1000000n, 2500000n], "certified"],
  ]) {
    if (await read(flag)) continue;
    const e = await who.sdk.encrypt({
      values: vals.map((value) => ({ value, type: "euint64" })),
      contractAddress: address,
      userAddress: who.address,
    });
    await write(who, "seal", [sales, e.encryptedValues, e.encryptedValues.map(() => e.inputProof)], flag);
  }
}
if (!(await read("priced")) || !(await read("certified"))) throw Error("Incomplete setup");
console.log("Ready");
if (env.PLAY_MODE === "test") {
  const open = async (w, h, contractAddress = address) => {
    if (!(await w.sdk.permits.hasPermit([contractAddress])))
      await w.sdk.permits.grantPermit([contractAddress]);
    return (await w.sdk.decryption.decryptValues([{ encryptedValue: h, contractAddress }]))[h];
  };
  for (const [i, id] of ["buyer-a", "buyer-b", "buyer-c"].entries()) {
    const w = actor(id),
      expected = [5000n, 40000n, 100000n][i];
    const trial = () => read("trial", [w.address]);
    if (!(await trial())[0]) await write(w, "accept", [i + 1], id + " accept");
    const [sample, earned, sent] = await trial();
    if (sample !== i + 1 || (await open(w, earned)) !== expected) throw Error("Earned mismatch");
    if (!i) {
      try {
        await open(issuer, earned);
        throw Error("Unauthorized disclosure");
      } catch (e) {
        if (!/not entitled/i.test(String(e))) throw e;
        console.log("Issuer decrypt denied");
      }
    }
    if (sent === zeroHash) await write(w, "claim", [], id + " claim");
    const credited = (await trial())[2];
    const handle = await client.readContract({
      address: asset,
      abi: tokenAbi,
      functionName: "confidentialBalanceOf",
      args: [w.address],
    });
    if ((await open(w, credited)) !== expected || (await open(w, handle, asset)) !== expected)
      throw Error("Credit mismatch");
    try {
      await client.simulateContract({ address, abi, functionName: "claim", account: w.address });
      throw Error("Repeated claim possible");
    } catch (e) {
      if (!String(e).includes("already claimed")) throw e;
    }
    console.log(id, "PASS cents", String(expected), "duplicate blocked");
  }
}
process.exit(0);
