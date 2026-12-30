/** Pure report building, unit tested without a chain. */

export type BuyerRow = {
  attempted?: boolean;
  buyer: `0x${string}`;
  joined: boolean;
  computed: boolean;
  volumeHandle: string;
  rebateHandle: string;
};

export type Report = {
  metadata: Record<string, string | number | boolean | null>;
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
    attempted: boolean;
    volume: "encrypted";
    rebate: "encrypted";
    rebateHandle: string;
  }[];
  generatedAt: string;
  note: string;
};

export const centsToUsd = (cents: bigint) =>
  "$" + (cents / 100n).toLocaleString("en-US") + "." + (cents % 100n).toString().padStart(2, "0");

export function status(
  p: { finalized: boolean; revealed: boolean; deadline: bigint },
  now = BigInt(Math.floor(Date.now() / 1000)),
): Report["status"] {
  if (p.revealed) return "revealed";
  if (p.finalized) return "finalized";
  return now > p.deadline ? "closed" : "open";
}

export function buildReport(
  programId: number,
  p: {
    supplier: `0x${string}`;
    deadline: bigint;
    tierCount: number;
    finalized: boolean;
    revealed: boolean;
    revealedTotal: bigint;
  },
  buyers: BuyerRow[],
  now = BigInt(Math.floor(Date.now() / 1000)),
  metadata: Report["metadata"] = {},
): Report {
  return {
    metadata,
    programId,
    supplier: p.supplier,
    deadline: Number(p.deadline),
    tierCount: p.tierCount,
    status: status(p, now),
    revealedTotal: p.revealed ? p.revealedTotal.toString() : null,
    revealedTotalUsd: p.revealed ? centsToUsd(p.revealedTotal) : null,
    buyerCount: buyers.length,
    buyers: buyers.map((b) => ({
      buyer: b.buyer,
      joined: b.joined,
      submitted: b.computed,
      attempted: !!b.attempted,
      volume: "encrypted",
      rebate: "encrypted",
      rebateHandle: b.rebateHandle,
    })),
    generatedAt: new Date().toISOString(),
    note: "USD cents. Total is liability. Settled amounts remain private. Attempts do not confirm transfers. Historical small totals may identify individuals.",
  };
}

const esc = (v: string | number | boolean | null) => {
  const s = v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function reportCsv(r: Report): string {
  const meta = [
    r.metadata.chain,
    r.metadata.block,
    r.metadata.contract,
    r.metadata.asset,
    r.metadata.fundedCents,
  ].map((v) => v ?? "");
  const head = [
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
  ];
  const rows = r.buyers.map((b) => [
    r.programId,
    r.supplier,
    r.deadline,
    r.status,
    b.buyer,
    b.submitted,
    b.attempted,
    b.rebateHandle,
    "encrypted",
    "private",
    ...meta,
  ]);
  rows.push([
    r.programId,
    r.supplier,
    r.deadline,
    r.status,
    "TOTAL",
    "",
    "",
    "",
    r.revealedTotal ?? "sealed",
    "private",
    ...meta,
  ]);
  return [head, ...rows].map((row) => row.map(esc).join(",")).join("\n") + "\n";
}
