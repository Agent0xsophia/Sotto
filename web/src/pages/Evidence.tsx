import { SOTTO_ADDRESS, EXPLORER } from "../lib/chain";
import { Panel } from "../components/ui";

const tx = (h: string) => `${EXPLORER}/tx/${h}`;

const run = {
  date: "18 December 2026",
  programId: "0",
  steps: [
    { who: "supplier", what: "createProgram", tx: "0x4353c83f7283f0d2afbc2317f91ce3233f0fd91f67e2b6c0b373cb23e6c88acc", note: "3 encrypted tiers: 2% / 4% / 6% at $0 / $1M / $4M" },
    { who: "buyer-a", what: "submitVolume", tx: "0x7ad4d28e7fccfda1d849421772c8865122c205a81d28234f26f4590bb7dccc62", note: "$500,000 sealed" },
    { who: "buyer-b", what: "submitVolume", tx: "0xa642b95177d848f876412a5e6622b9eb74021934d1e6ade6188fbe8df9ae5358", note: "$2,500,000 sealed" },
    { who: "buyer-c", what: "submitVolume", tx: "0x29acfcffe0eaa4f58d219a8d55613bad6a6cac396baefc61c11e8ab0c6e18905", note: "$5,000,000 sealed" },
    { who: "buyer-c", what: "grantAuditor", tx: "0x0f6ba0f5f6ef9ed85cd3e92cd5a79ec6da34045cfaf00520d853267b1861bbc5", note: "buyer-c opens its own rebate to the auditor; the supplier was refused" },
    { who: "supplier", what: "finalize", tx: "0xfafa65beaae022014cafac9827b6590bef9c36d22105cced730bc9f0831f7efb", note: "after the deadline, the total becomes publicly decryptable" },
    { who: "supplier", what: "revealTotal", tx: "0x7959b33397f0ea6567c7478b6941a32aa5d64060781ed80f7ecec2375bdd4634", note: "$410,000.00 verified on-chain" },
  ],
  decrypted: [
    ["buyer-a", "$10,000.00"],
    ["buyer-b", "$100,000.00"],
    ["buyer-c", "$300,000.00"],
  ],
  blocked: [
    "buyer-a trying to decrypt buyer-b's rebate: refused (not entitled)",
    "a buyer trying to decrypt its own raw volume: refused (not entitled)",
    "the supplier trying to grant an auditor access to a buyer's rebate: refused (only the buyer)",
  ],
};

export default function Evidence() {
  return (
    <div className="container grid max-w-[900px] gap-6 py-10">
      <div>
        <h1 className="text-3xl">Evidence</h1>
        <p className="mt-1 text-[var(--ink-soft)]">
          A real end-to-end run on BNB Smart Chain testnet with real Zama FHE, {run.date}. Every hash links to BscScan. Nothing here is simulated.
        </p>
      </div>
      <Panel title={`Programme #${run.programId} on chain`} aside={<a className="text-sm underline" href={`${EXPLORER}/address/${SOTTO_ADDRESS}`} target="_blank" rel="noreferrer">Contract {SOTTO_ADDRESS.slice(0, 10)}…</a>}>
        <ol className="flex flex-col divide-y divide-[var(--line)]">
          {run.steps.map((s) => (
            <li key={s.tx} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between">
              <div>
                <span className="font-medium">{s.what}</span> <span className="data text-[var(--muted)]">{s.who}</span>
                <p className="text-sm text-[var(--muted)]">{s.note}</p>
              </div>
              <a className="data text-xs underline" href={tx(s.tx)} target="_blank" rel="noreferrer">{s.tx.slice(0, 14)}…{s.tx.slice(-6)}</a>
            </li>
          ))}
        </ol>
      </Panel>
      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Decrypted by each buyer">
          <ul className="flex flex-col gap-2 text-sm">
            {run.decrypted.map(([b, v]) => <li key={b} className="flex justify-between"><span>{b}</span><span className="data">{v}</span></li>)}
          </ul>
          <p className="mt-3 text-xs text-[var(--muted)]">Only the owner of each value could decrypt it. The supplier never saw these numbers.</p>
        </Panel>
        <Panel title="Refused by the protocol">
          <ul className="flex list-disc flex-col gap-2 pl-5 text-sm">
            {run.blocked.map((b) => <li key={b}>{b}</li>)}
          </ul>
        </Panel>
      </div>
      <Panel title="How to check it yourself">
        <p className="text-sm text-[var(--ink-soft)]">
          Open programme #0 in the Programs page: it is the public, readable end state of this run. The script that produced it lives in the repository at <span className="data">contracts/scripts/e2e-testnet.mjs</span>.
        </p>
      </Panel>
    </div>
  );
}
