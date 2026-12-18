import { useQuery } from "@tanstack/react-query";
import { publicClient, SOTTO_ADDRESS, sottoAbi } from "./chain";

/** Set VITE_API_URL (e.g. https://sotto-api.vercel.app) to use the Sotto API. Empty means: read the chain directly. */
export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
export const hasApi = API_URL.length > 0;

export type BuyerReportRow = { buyer: `0x${string}`; joined: boolean; computed: boolean; volumeHandle: `0x${string}`; rebateHandle: `0x${string}`; paid: boolean; paidToken: `0x${string}` };

export async function fetchBuyerRows(id: bigint): Promise<BuyerReportRow[]> {
  const buyers = (await publicClient.readContract({ address: SOTTO_ADDRESS, abi: sottoAbi, functionName: "getBuyers", args: [id] })) as `0x${string}`[];
  return Promise.all(
    buyers.map(async (buyer) => {
      const r = (await publicClient.readContract({ address: SOTTO_ADDRESS, abi: sottoAbi, functionName: "getBuyer", args: [id, buyer] })) as readonly [boolean, boolean, `0x${string}`, `0x${string}`, boolean, `0x${string}`];
      return { buyer, joined: r[0], computed: r[1], volumeHandle: r[2], rebateHandle: r[3], paid: r[4], paidToken: r[5] };
    }),
  );
}

const esc = (v: string | number | boolean | null) => {
  const s = v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV report built in the browser when no API is configured. Individual values stay sealed. */
export async function clientCsv(id: bigint): Promise<string> {
  const p = (await publicClient.readContract({ address: SOTTO_ADDRESS, abi: sottoAbi, functionName: "getProgram", args: [id] })) as readonly [string, bigint, number, boolean, boolean, bigint, bigint, string];
  const rows = await fetchBuyerRows(id);
  const status = p[4] ? "revealed" : p[3] ? "finalized" : BigInt(Math.floor(Date.now() / 1000)) > p[1] ? "closed" : "open";
  const out: (string | number | boolean | null)[][] = [
    ["programme", "supplier", "deadline", "status", "buyer", "joined", "submitted", "volume", "rebate", "paid", "rebate_handle"],
    ...rows.map((b) => [id.toString(), p[0], p[1].toString(), status, b.buyer, b.joined, b.computed, "encrypted", "encrypted", b.paid, b.rebateHandle]),
    [id.toString(), p[0], p[1].toString(), status, "TOTAL", "", "", "", p[4] ? p[5].toString() : "sealed", ""],
  ];
  return out.map((r) => r.map(esc).join(",")).join("\n") + "\n";
}

export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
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
