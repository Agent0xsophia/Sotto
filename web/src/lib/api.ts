import { useQuery } from "@tanstack/react-query";
import { publicClient, SOTTO_ADDRESS, sottoAbi, archived, CUSD_ADDRESS } from "./chain";

/** Set VITE_API_URL (e.g. https://sotto-api.vercel.app) to use the Sotto API. Empty means: read the chain directly. */
export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
export const hasApi = API_URL.length > 0;

export type BuyerReportRow = {
  buyer: `0x${string}`;
  joined: boolean;
  computed: boolean;
  volumeHandle: `0x${string}`;
  rebateHandle: `0x${string}`;
  paid: boolean;
  paidToken: `0x${string}`;
};

export async function fetchBuyerRows(id: bigint, blockNumber: bigint): Promise<BuyerReportRow[]> {
  const buyers = (await publicClient.readContract({
    address: SOTTO_ADDRESS,
    abi: sottoAbi,
    blockNumber,
    functionName: "getBuyers",
    args: [id],
  })) as `0x${string}`[];
  const rows: BuyerReportRow[] = [];
  for (let i = 0; i < buyers.length; i += 8)
    rows.push(
      ...(await Promise.all(
        buyers.slice(i, i + 8).map(async (buyer) => {
          const r = (await publicClient.readContract({
            address: SOTTO_ADDRESS,
            abi: sottoAbi,
            blockNumber,
            functionName: "getBuyer",
            args: [id, buyer],
          })) as readonly [boolean, boolean, `0x${string}`, `0x${string}`, boolean, `0x${string}`];
          return {
            buyer,
            joined: r[0],
            computed: r[1],
            volumeHandle: r[2],
            rebateHandle: r[3],
            paid: r[4],
            paidToken: r[5],
          };
        }),
      )),
    );
  return rows;
}

const esc = (v: string | number | boolean | null) => {
  const s = v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV report built in the browser when no API is configured. Individual values stay sealed. */
export async function clientCsv(id: bigint): Promise<string> {
  const block = await publicClient.getBlock();
  const blockNumber = block.number;
  const asset = archived
    ? CUSD_ADDRESS
    : await publicClient.readContract({
        address: SOTTO_ADDRESS,
        abi: sottoAbi,
        blockNumber,
        functionName: "asset",
      });
  const funding = archived
    ? ""
    : String(
        (
          await publicClient.readContract({
            address: SOTTO_ADDRESS,
            abi: sottoAbi,
            blockNumber,
            functionName: "policy",
            args: [id],
          })
        )[3],
      );
  const meta = ["97", String(blockNumber), SOTTO_ADDRESS, asset, funding];
  const p = (await publicClient.readContract({
    address: SOTTO_ADDRESS,
    abi: sottoAbi,
    blockNumber,
    functionName: "getProgram",
    args: [id],
  })) as readonly [string, bigint, number, boolean, boolean, bigint, bigint, string];
  const rows = await fetchBuyerRows(id, blockNumber);
  const status = p[4] ? "revealed" : p[3] ? "finalized" : block.timestamp > p[1] ? "closed" : "open";
  const out: (string | number | boolean | null)[][] = [
    [
      "programme",
      "supplier",
      "deadline",
      "status",
      "buyer",
      "submitted",
      "attempt_recorded",
      "rebate_handle",
      "liability_usd_cents",
      "settled_usd_cents",
      "chain",
      "block",
      "contract",
      "mock_token",
      "credits_usd_cents",
    ],
    ...rows.map((b) => [
      String(id),
      p[0],
      String(p[1]),
      status,
      b.buyer,
      b.computed,
      b.paid,
      b.rebateHandle,
      "encrypted",
      "private",
      ...meta,
    ]),
    [
      String(id),
      p[0],
      String(p[1]),
      status,
      "TOTAL",
      "",
      "",
      "",
      p[4] ? String(p[5]) : "sealed",
      "private",
      ...meta,
    ],
  ];
  return out.map((r) => r.map(esc).join(",")).join("\n") + "\n";
}

export function downloadText(name: string, text: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useApiHealth() {
  return useQuery({
    queryKey: ["api-health"],
    enabled: hasApi,
    staleTime: 60_000,
    queryFn: async () => {
      const r = await fetch(`${API_URL}/api/health`);
      if (!r.ok) throw new Error(`API ${r.status}`);
      return (await r.json()) as { ok: boolean; chain: string; contract: string };
    },
  });
}
