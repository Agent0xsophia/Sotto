import { SOTTO_ADDRESS, EXPLORER } from "../lib/chain";
import { Panel } from "../components/ui";

const tx = (h: string) => `${EXPLORER}/tx/${h}`;

const run = {
  date: "18 December 2026",
  programId: "0",
  steps: [
    { who: "supplier", what: "createProgram", tx: "0xbb9fa59e1d056fb4deafc86fa226b079f4125b4c33da43fae5d5cc788451f822", note: "3 encrypted tiers: 2% / 4% / 6% at $0 / $1M / $4M" },
    { who: "buyer-a", what: "submitVolume", tx: "0xe8bbbf691e9ac8bb9345b9a4b448862e4f61095783ac26839d4ccbff2d24659a", note: "$500,000 sealed" },
    { who: "buyer-b", what: "submitVolume", tx: "0x7a14010206bbd3ab903d7e9a2f05529f0f8d84b6e1777612c9e65fb817e95a42", note: "$2,500,000 sealed" },
    { who: "buyer-c", what: "submitVolume", tx: "0xc8d5b31aba1dd05ae18dc805db9de8f55124c9ef7af1e9892ada8e0d4185c623", note: "$5,000,000 sealed" },
    { who: "buyer-c", what: "grantAuditor", tx: "0x477f5de45137d8948a1916d12c95ef94c9cc58850ed126751263822b3a07d011", note: "buyer-c opens its own rebate to the auditor; the supplier was refused" },
    { who: "supplier", what: "finalize", tx: "0x2e13e27a9cf40e4a018d003a74c33e4823783cc4a1073486f820ae29fd8a806e", note: "after the deadline, the total becomes publicly decryptable" },
    { who: "supplier", what: "revealTotal", tx: "0x6d232414a92abc4cbc3deddc163b462c6079340d3dbe847c574ed4da823868a6", note: "$410,000.00 verified on-chain" },
    { who: "supplier", what: "payRebate", tx: "0x9866b57733d635516f949ee75f18912b4e05034cf87ff22b8a290182a9ce4ead", note: "buyer-b paid its rebate in cUSD, encrypted end to end: buyer-b then decrypted a balance of exactly $100,000.00" },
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
          <p className="mt-3 text-xs text-[var(--muted)]">Only the owner of each value could decrypt it. The supplier never saw these numbers. The cUSD balance was decrypted by the buyer's own wallet only.</p>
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
