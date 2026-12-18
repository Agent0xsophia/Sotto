/** Pure report building, unit tested without a chain. */

export type BuyerRow = { buyer: `0x${string}`; joined: boolean; computed: boolean; volumeHandle: string; rebateHandle: string };

export type Report = {
  programId: number;
  supplier: `0x${string}`;
  deadline: number;
  tierCount: number;
  status: "open" | "closed" | "finalized" | "revealed";
  revealedTotal: string | null;
  revealedTotalUsd: string | null;
  buyerCount: number;
  buyers: {
    buyer: `0x${string}`;
    joined: boolean;
    submitted: boolean;
    volume: "encrypted";
    rebate: "encrypted";
    rebateHandle: string;
  }[];
  generatedAt: string;
  note: string;
};

export const centsToUsd = (cents: bigint) => (Number(cents) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export function status(p: { finalized: boolean; revealed: boolean; deadline: bigint }, now = BigInt(Math.floor(Date.now() / 1000))): Report["status"] {
  if (p.revealed) return "revealed";
  if (p.finalized) return "finalized";
  return now > p.deadline ? "closed" : "open";
}

export function buildReport(
  programId: number,
  p: { supplier: `0x${string}`; deadline: bigint; tierCount: number; finalized: boolean; revealed: boolean; revealedTotal: bigint },
  buyers: BuyerRow[],
  now = BigInt(Math.floor(Date.now() / 1000)),
): Report {
  return {
    programId,
    supplier: p.supplier,
    deadline: Number(p.deadline),
    tierCount: p.tierCount,
    status: status(p, now),
    revealedTotal: p.revealed ? p.revealedTotal.toString() : null,
    revealedTotalUsd: p.revealed ? centsToUsd(p.revealedTotal) : null,
    buyerCount: buyers.length,
    buyers: buyers.map((b) => ({ buyer: b.buyer, joined: b.joined, submitted: b.computed, volume: "encrypted", rebate: "encrypted", rebateHandle: b.rebateHandle })),
    generatedAt: new Date().toISOString(),
    note: "Individual volumes and rebates stay encrypted. Only the programme total is revealed, and only after the deadline.",
  };
}

const esc = (v: string | number | boolean | null) => {
  const s = v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function reportCsv(r: Report): string {
  const head = ["programme", "supplier", "deadline", "status", "buyer", "joined", "submitted", "volume", "rebate", "rebate_handle"];
  const rows = r.buyers.map((b) => [r.programId, r.supplier, r.deadline, r.status, b.buyer, b.joined, b.submitted, b.volume, b.rebate, b.rebateHandle]);
  rows.push([r.programId, r.supplier, r.deadline, r.status, "TOTAL", "", "", "", r.revealedTotal ?? "sealed", ""]);
  return [head, ...rows].map((row) => row.map(esc).join(",")).join("\n") + "\n";
}
