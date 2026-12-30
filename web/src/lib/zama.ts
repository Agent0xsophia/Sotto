import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { web } from "@zama-fhe/sdk/web";
import type { WalletClient } from "viem";
import { FHE_CHAIN, publicClient, cusdAbi } from "./chain";

const cache = new WeakMap<WalletClient, ZamaSDK>();

/** One Zama SDK per connected wallet (browser relayer, no API key on testnet). */
export function getSdk(walletClient: WalletClient): ZamaSDK {
  let sdk = cache.get(walletClient);
  if (!sdk) {
    sdk = new ZamaSDK(
      createConfig({
        chains: [FHE_CHAIN],
        publicClient,
        walletClient,
        relayers: { [FHE_CHAIN.id]: web() },
      }),
    );
    cache.set(walletClient, sdk);
  }
  return sdk;
}

export type EncryptResult = { handles: `0x${string}`[]; proof: `0x${string}` };

export async function encryptUint64s(
  sdk: ZamaSDK,
  values: bigint[],
  contract: `0x${string}`,
  user: `0x${string}`,
): Promise<EncryptResult> {
  const res = await sdk.encrypt({
    values: values.map((value) => ({ value, type: "euint64" as const })),
    contractAddress: contract,
    userAddress: user,
  });
  return { handles: [...res.encryptedValues] as `0x${string}`[], proof: res.inputProof as `0x${string}` };
}

/** Asks the wallet once for a decryption permit covering this contract, then decrypts. */
export async function decryptOne(
  sdk: ZamaSDK,
  handle: `0x${string}`,
  contract: `0x${string}`,
): Promise<bigint> {
  if (/^0x0+$/.test(handle)) return 0n;
  if (!(await sdk.permits.hasPermit([contract]))) await sdk.permits.grantPermit([contract]);
  const vals = await sdk.decryption.decryptValues([{ encryptedValue: handle, contractAddress: contract }]);
  if (vals[handle] == null) throw new Error("No decryption result. Retry.");
  return BigInt(vals[handle]);
}

export async function decryptPublic(
  sdk: ZamaSDK,
  handle: `0x${string}`,
): Promise<{ total: bigint; proof: `0x${string}` }> {
  const res = await sdk.decryption.decryptPublicValues([handle]);
  if (res.clearValues[handle] == null) throw new Error("No verified total returned.");
  return { total: BigInt(res.clearValues[handle]), proof: res.decryptionProof as `0x${string}` };
}

/** Decrypts a confidential token balance (only the owner is allowed by the token). */
export async function decryptBalance(
  sdk: ZamaSDK,
  account: `0x${string}`,
  tokenAddress: `0x${string}`,
): Promise<bigint> {
  const handle = (await publicClient.readContract({
    address: tokenAddress,
    abi: cusdAbi,
    functionName: "confidentialBalanceOf",
    args: [account],
  })) as `0x${string}`;
  return decryptOne(sdk, handle, tokenAddress);
}
export function friendlyError(e: unknown): string {
  const msg = String((e as Error)?.message ?? e);
  if (/not entitled/i.test(msg))
    return "This encrypted value belongs to someone else. Only its owner can decrypt it.";
  if (/user rejected|denied/i.test(msg)) return "Request rejected in the wallet.";
  if (/insufficient funds/i.test(msg)) return "Not enough tBNB for gas in this wallet.";
  if (
    /deadline|closed|not closed|finalized|already submitted|not a buyer|only supplier|buyer exists/i.test(msg)
  ) {
    const m = msg.match(/(Sotto: [a-z ]+)/i);
    return m ? m[1] : msg;
  }
  return msg.length > 160 ? msg.slice(0, 160) + "…" : msg;
}
