import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Lock, Eye, Plus, Trash2, RotateCcw } from "lucide-react";
import { Button, Cipher, Notice, Panel, Field } from "../components/ui";
import { usd } from "../lib/chain";

type Tier = { rate: number; min: number };
type Buyer = { name: string; volume: number };

const DEFAULT_TIERS: Tier[] = [
  { rate: 2, min: 0 },
  { rate: 4, min: 1_000_000 },
  { rate: 6, min: 4_000_000 },
];
const DEFAULT_BUYERS: Buyer[] = [
  { name: "Buyer A", volume: 500_000 },
  { name: "Buyer B", volume: 2_500_000 },
  { name: "Buyer C", volume: 5_000_000 },
];
const NAMES = ["Buyer A", "Buyer B", "Buyer C", "Buyer D", "Buyer E", "Buyer F", "Buyer G", "Buyer H"];

/** Same maths as the contract: highest reached tier wins, rebate = volume * rate. Cents are used on chain. */
function rebateFor(volume: number, tiers: Tier[]) {
  const sorted = [...tiers].sort((a, b) => a.min - b.min);
  let rate = sorted[0]?.rate ?? 0;
  for (const t of sorted) if (volume >= t.min) rate = t.rate;
  return { rate, rebate: (volume * rate) / 100 };
}

const MAX_TIERS = 8;

export default function Sandbox() {
  const [tiers, setTiers] = useState<Tier[]>(DEFAULT_TIERS);
  const [buyers, setBuyers] = useState<Buyer[]>(DEFAULT_BUYERS);
  const [view, setView] = useState<"sotto" | "leak">("sotto");

  const rows = useMemo(() => buyers.map((b) => ({ ...b, ...rebateFor(b.volume, tiers) })), [buyers, tiers]);
  const total = rows.reduce((s, r) => s + r.rebate, 0);
  const sorted = [...tiers].sort((a, b) => a.min - b.min);
  const tiersValid = sorted.length > 0 && sorted.every((t, i) => t.rate >= 0 && t.rate <= 100 && (i === 0 ? t.min === 0 : t.min > sorted[i - 1].min));

  const setTier = (i: number, patch: Partial<Tier>) => setTiers(tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const setVol = (i: number, v: number) => setBuyers(buyers.map((b, j) => (j === i ? { ...b, volume: v } : b)));

  return (
    <div className="container grid max-w-[1100px] gap-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">Scenario Sandbox</h1>
          <p className="mt-1 max-w-2xl text-[var(--ink-soft)]">
            Try a rebate ladder and a set of buyers. The maths is the same as the contract, run here in the browser, so nothing goes on chain.
            Flip between what a public rebate portal would expose and what Sotto exposes.
          </p>
        </div>
        <Button variant="ghost" onClick={() => { setTiers(DEFAULT_TIERS); setBuyers(DEFAULT_BUYERS); }}>
          <RotateCcw size={16} aria-hidden /> Reset example
        </Button>
      </div>

      <div className="inline-flex w-fit rounded-full border border-[var(--line-strong)] bg-[var(--paper)] p-1 text-sm" role="tablist" aria-label="View">
        {([["sotto", "What Sotto exposes"], ["leak", "What a normal portal exposes"]] as const).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={view === k}
            onClick={() => setView(k)}
            className={`rounded-full px-4 py-1.5 transition-colors duration-[var(--dur-micro)] active:opacity-70 ${view === k ? "bg-[var(--yellow)] font-medium text-[var(--ink)]" : "text-[var(--ink-soft)] hover:text-[var(--ink)]"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Panel title="Tier ladder">
          {!tiersValid && <Notice>Each tier needs a minimum above the tier below it, starting at $0, and a rate between 0 and 100%.</Notice>}
          <div className="mt-3 flex flex-col gap-3">
            {tiers.map((t, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                <Field label={i === 0 ? "From $" : `From $`} inputMode="decimal" value={String(t.min)} disabled={i === 0} onChange={(e) => setTier(i, { min: Number(e.target.value) || 0 })} />
                <Field label="Rate %" inputMode="decimal" value={String(t.rate)} onChange={(e) => setTier(i, { rate: Number(e.target.value) || 0 })} />
                <button
                  aria-label={`Remove tier ${i + 1}`}
                  disabled={tiers.length === 1}
                  onClick={() => setTiers(tiers.filter((_, j) => j !== i))}
                  className="mb-1 rounded-[var(--radius-sm)] p-2 text-[var(--muted)] hover:text-[var(--danger)] active:opacity-60 disabled:opacity-30"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            <Button variant="ghost" disabled={tiers.length >= MAX_TIERS} onClick={() => setTiers([...tiers, { rate: 8, min: (sorted.at(-1)?.min ?? 0) + 1_000_000 }])}>
              <Plus size={16} aria-hidden /> Add tier
            </Button>
            <p className="text-xs text-[var(--muted)]">The contract accepts up to {MAX_TIERS} tiers. Values above are dollars; on chain they are encrypted cents.</p>
          </div>
        </Panel>

        <Panel title="Buyers">
          <div className="flex flex-col gap-3">
            {buyers.map((b, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                <Field label={b.name} inputMode="decimal" value={String(b.volume)} onChange={(e) => setVol(i, Number(e.target.value) || 0)} />
                <div className="pb-2">
                  {view === "sotto" ? <Cipher label="volume" /> : <span className="data">{usd(BigInt(Math.round(b.volume * 100)))}</span>}
                </div>
                <button aria-label={`Remove ${b.name}`} disabled={buyers.length === 1} onClick={() => setBuyers(buyers.filter((_, j) => j !== i))} className="mb-1 rounded-[var(--radius-sm)] p-2 text-[var(--muted)] hover:text-[var(--danger)] active:opacity-60 disabled:opacity-30">
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            <Button variant="ghost" disabled={buyers.length >= NAMES.length} onClick={() => setBuyers([...buyers, { name: NAMES[buyers.length] ?? `Buyer ${buyers.length + 1}`, volume: 1_000_000 }])}>
              <Plus size={16} aria-hidden /> Add buyer
            </Button>
          </div>
        </Panel>
      </div>

      <Panel title="Result">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--line-strong)] text-[var(--muted)]">
                <th className="py-2 pr-4 font-normal">Buyer</th>
                <th className="py-2 pr-4 font-normal">Volume</th>
                <th className="py-2 pr-4 font-normal">Tier rate</th>
                <th className="py-2 pr-4 font-normal">Rebate</th>
                <th className="py-2 font-normal">Seen by the supplier</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name} className="border-b border-[var(--line)]">
                  <td className="py-3 pr-4 font-medium">{r.name}</td>
                  <td className="py-3 pr-4">{view === "sotto" ? <Cipher label="volume" /> : <span className="data">{usd(BigInt(Math.round(r.volume * 100)))}</span>}</td>
                  <td className="py-3 pr-4">{view === "sotto" ? <Cipher label="rate" /> : <span className="data">{r.rate}%</span>}</td>
                  <td className="py-3 pr-4">{view === "sotto" ? <Cipher label="rebate" /> : <span className="data">{usd(BigInt(Math.round(r.rebate * 100)))}</span>}</td>
                  <td className="py-3">{view === "sotto" ? <span className="text-[var(--muted)]">nothing individual</span> : <span className="data text-[var(--danger)]">the full number</span>}</td>
                </tr>
              ))}
              <tr>
                <td className="py-3 pr-4 font-medium" colSpan={3}>Programme total, revealed after the deadline</td>
                <td className="py-3 pr-4"><span className="data text-lg">{tiersValid ? usd(BigInt(Math.round(total * 100))) : "fix the ladder"}</span></td>
                <td className="py-3">{view === "sotto" ? <Eye size={16} className="text-[var(--ok)]" aria-label="visible" /> : <Lock size={16} className="text-[var(--muted)]" aria-label="already public anyway" />}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-[var(--muted)]">
          This is a model, not a chain call. The real flow encrypts the same numbers with Zama FHE in your browser. When you are ready,{" "}
          <Link to="/create" className="underline">create a real programme</Link>.
        </p>
      </Panel>
    </div>
  );
}
