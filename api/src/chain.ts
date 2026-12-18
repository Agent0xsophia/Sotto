import { createPublicClient, http, parseAbiItem, type Address } from "viem";
import { bscTestnet } from "viem/chains";
import { SOTTO_ADDRESS, sottoAbi } from "./abi.ts";

export const RPC_URL = process.env.RPC_URL ?? "https://bsc-testnet-rpc.publicnode.com";
export const CONTRACT = (process.env.SOTTO_ADDRESS ?? SOTTO_ADDRESS) as Address;
/** How far back grant events are scanned. Public RPCs do not serve the whole chain history. */
const GRANT_WINDOW_BLOCKS = BigInt(process.env.GRANT_WINDOW_BLOCKS ?? "40000");
const LOG_STEP = 2_000n;
const TTL_MS = 15_000;

export const client = createPublicClient({
  chain: { ...bscTestnet, rpcUrls: { default: { http: [RPC_URL] } } },
  transport: http(RPC_URL, { retryCount: 2 }),
});

export const grantEvents = [
  parseAbiItem("event AuditorGranted(uint256 indexed programId, address indexed buyer, address indexed auditor, uint64 validUntil)"),
  parseAbiItem("event AuditorRevoked(uint256 indexed programId, address indexed buyer, address indexed auditor)"),
] as const;

export type Program = Awaited<ReturnType<typeof readProgram>>;

export async function programCount() {
  return Number(await client.readContract({ address: CONTRACT, abi: sottoAbi, functionName: "programCount" }));
}

export async function readProgram(id: bigint) {
  const r = (await client.readContract({ address: CONTRACT, abi: sottoAbi, functionName: "getProgram", args: [id] })) as readonly [
    Address,
    bigint,
    number,
    boolean,
    boolean,
    bigint,
    bigint,
    `0x${string}`,
  ];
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

export async function readBuyers(id: bigint) {
  return (await client.readContract({ address: CONTRACT, abi: sottoAbi, functionName: "getBuyers", args: [id] })) as Address[];
}

export async function readBuyer(id: bigint, buyer: Address) {
  const r = (await client.readContract({ address: CONTRACT, abi: sottoAbi, functionName: "getBuyer", args: [id, buyer] })) as readonly [boolean, boolean, `0x${string}`, `0x${string}`, boolean, Address];
  return { joined: r[0], computed: r[1], volumeHandle: r[2], rebateHandle: r[3], paid: r[4], paidToken: r[5] };
}

export async function readGrantActive(id: bigint, buyer: Address, auditor: Address) {
  return client.readContract({ address: CONTRACT, abi: sottoAbi, functionName: "isGrantActive", args: [id, buyer, auditor] }) as Promise<boolean>;
}

export type GrantRecord = { programId: number; buyer: Address; auditor: Address; validUntil: bigint; revoked: boolean };

let cache: { at: number; grants: GrantRecord[] } | null = null;

/** Auditor grants seen in recent blocks. FHE permissions are permanent, the window is enforced by this API. */
export async function recentGrants(): Promise<GrantRecord[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.grants;
  const head = await client.getBlockNumber();
  const from0 = head > GRANT_WINDOW_BLOCKS ? head - GRANT_WINDOW_BLOCKS : 0n;
  const map = new Map<string, GrantRecord>();
  const key = (g: GrantRecord) => `${g.programId}:${g.buyer.toLowerCase()}:${g.auditor.toLowerCase()}`;
  for (let from = from0; from <= head; from += LOG_STEP) {
    const to = from + LOG_STEP - 1n > head ? head : from + LOG_STEP - 1n;
    const granted = await client.getLogs({ address: CONTRACT, event: grantEvents[0], fromBlock: from, toBlock: to });
    for (const l of granted) {
      const a = l.args as { programId: bigint; buyer: Address; auditor: Address; validUntil: bigint };
      const g = { programId: Number(a.programId), buyer: a.buyer, auditor: a.auditor, validUntil: a.validUntil, revoked: false };
      map.set(key(g), g);
    }
    const revoked = await client.getLogs({ address: CONTRACT, event: grantEvents[1], fromBlock: from, toBlock: to });
    for (const l of revoked) {
      const a = l.args as { programId: bigint; buyer: Address; auditor: Address };
      const g = { programId: Number(a.programId), buyer: a.buyer, auditor: a.auditor, validUntil: 0n, revoked: true };
      map.set(key(g), g);
    }
  }
  const grants = [...map.values()].reverse();
  cache = { at: Date.now(), grants };
  return grants;
}
