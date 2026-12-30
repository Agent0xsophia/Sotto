import { createPublicClient, http, parseAbiItem, type Address } from "viem";
import { bscTestnet } from "viem/chains";
import { SOTTO_ADDRESS, sottoAbi } from "./abi.ts";

export const RPC_URL = process.env.RPC_URL ?? "https://bsc-testnet-rpc.publicnode.com";
export const CONTRACT = (process.env.SOTTO_ADDRESS ??
  "0x65F06b6e5d92FeA0Ea0DfBCC69c3c7040B7A7898") as Address;
/** How far back grant events are scanned. Public RPCs do not serve the whole chain history. */
export const GRANT_WINDOW_BLOCKS = BigInt(process.env.GRANT_WINDOW_BLOCKS ?? "40000");
const LOG_STEP = 2_000n;
const TTL_MS = 15_000;

export const client = createPublicClient({
  chain: { ...bscTestnet, rpcUrls: { default: { http: [RPC_URL] } } },
  transport: http(RPC_URL, { retryCount: 2 }),
});

export const grantEvents = [
  parseAbiItem(
    "event AuditorGranted(uint256 indexed programId, address indexed buyer, address indexed auditor, uint64 validUntil)",
  ),
  parseAbiItem(
    "event AuditorRevoked(uint256 indexed programId, address indexed buyer, address indexed auditor)",
  ),
] as const;

export type Program = Awaited<ReturnType<typeof readProgram>>;

export async function programCount() {
  return Number(
    await client.readContract({ address: CONTRACT, abi: sottoAbi, functionName: "programCount" }),
  );
}

export async function readProgram(id: bigint, blockNumber?: bigint) {
  const r = (await client.readContract({
    address: CONTRACT,
    abi: sottoAbi,
    functionName: "getProgram",
    args: [id],
    blockNumber,
  })) as readonly [Address, bigint, number, boolean, boolean, bigint, bigint, `0x${string}`];
  return {
    id,
    supplier: r[0],
    deadline: r[1],
    tierCount: r[2],
    finalized: r[3],
    revealed: r[4],
    revealedTotal: r[5],
    buyerCount: r[6],
    totalHandle: r[7],
  };
}

export async function readBuyers(id: bigint, blockNumber?: bigint) {
  return (await client.readContract({
    address: CONTRACT,
    abi: sottoAbi,
    functionName: "getBuyers",
    args: [id],
    blockNumber,
  })) as Address[];
}

export async function readBuyer(id: bigint, buyer: Address, blockNumber?: bigint) {
  const r = (await client.readContract({
    address: CONTRACT,
    abi: sottoAbi,
    functionName: "getBuyer",
    args: [id, buyer],
    blockNumber,
  })) as readonly [boolean, boolean, `0x${string}`, `0x${string}`, boolean, Address];
  return {
    joined: r[0],
    computed: r[1],
    volumeHandle: r[2],
    rebateHandle: r[3],
    attempted: r[4],
    asset: r[5],
  };
}

export async function readGrantActive(id: bigint, buyer: Address, auditor: Address) {
  return client.readContract({
    address: CONTRACT,
    abi: sottoAbi,
    functionName: "isGrantActive",
    args: [id, buyer, auditor],
  }) as Promise<boolean>;
}

export type GrantRecord = {
  programId: number;
  buyer: Address;
  auditor: Address;
  validUntil: bigint;
  revoked: boolean;
};

let cache: { at: number; grants: GrantRecord[] } | null = null;

/** Auditor grants seen in recent blocks. FHE permissions are permanent, the window concerns app visibility only. */
export async function recentGrants(): Promise<GrantRecord[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.grants;
  const head = await client.getBlockNumber();
  const from0 = head > GRANT_WINDOW_BLOCKS ? head - GRANT_WINDOW_BLOCKS : 0n;
  const map = new Map<string, GrantRecord>();
  const key = (g: GrantRecord) => `${g.programId}:${g.buyer.toLowerCase()}:${g.auditor.toLowerCase()}`;
  for (let from = from0; from <= head; from += LOG_STEP) {
    const to = from + LOG_STEP - 1n > head ? head : from + LOG_STEP - 1n;
    const logs = await client.getLogs({
      address: CONTRACT,
      events: [...grantEvents],
      fromBlock: from,
      toBlock: to,
      strict: true,
    });
    for (const l of logs.sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex)) {
      const a = l.args;
      const g = {
        programId: Number(a.programId),
        buyer: a.buyer,
        auditor: a.auditor,
        validUntil: "validUntil" in a ? a.validUntil : 0n,
        revoked: l.eventName === "AuditorRevoked",
      };
      map.set(key(g), g);
    }
  }
  const grants = [...map.values()].reverse();
  cache = { at: Date.now(), grants };
  return grants;
}

export const historical = CONTRACT.toLowerCase() === SOTTO_ADDRESS.toLowerCase();
export async function listing(id: bigint, buyer: Address, auditor: Address) {
  const [, validUntil] = await client.readContract({
    address: CONTRACT,
    abi: sottoAbi,
    functionName: "auditorGrants",
    args: [id, buyer, auditor],
  });
  return {
    validUntil,
    active: await readGrantActive(id, buyer, auditor),
    permission: "persistent if previously shared",
  };
}
export async function snapshot(id: number) {
  const block = await client.getBlock();
  const p = await readProgram(BigInt(id), block.number);
  if (/^0x0+$/.test(p.supplier)) return null;
  const buyers = await readBuyers(BigInt(id), block.number);
  const rows = [];
  for (let i = 0; i < buyers.length; i += 8) {
    rows.push(
      ...(await Promise.all(
        buyers
          .slice(i, i + 8)
          .map(async (buyer) => ({ buyer, ...(await readBuyer(BigInt(id), buyer, block.number)) })),
      )),
    );
  }
  const policy = historical
    ? null
    : await client.readContract({
        address: CONTRACT,
        abi: sottoAbi,
        functionName: "policy",
        args: [BigInt(id)],
        blockNumber: block.number,
      });
  const asset = historical
    ? "0x14C4e4C1B2bc7f96931211BB7Da9728A700541B5"
    : await client.readContract({
        address: CONTRACT,
        abi: sottoAbi,
        functionName: "asset",
        blockNumber: block.number,
      });
  return {
    p,
    rows,
    now: block.timestamp,
    metadata: {
      contract: CONTRACT,
      chain: 97,
      block: String(block.number),
      asset,
      version: historical ? "legacy" : "v2",
      issuer: policy?.[0] ?? null,
      publicOptIn: policy?.[1] ?? null,
      accepted: policy ? Number(policy[2]) : rows.filter((r) => r.computed).length,
      fundedCents: policy ? String(policy[3]) : null,
    },
  };
}
