import { API_URL } from "../lib/api";
import receipts from "../v2-receipts.json";
import { LEGACY as SOTTO_ADDRESS, EXPLORER } from "../lib/chain";
import { Panel } from "../components/ui";

const tx = (h: string) => `${EXPLORER}/tx/${h}`;

const run = {
  date: "18 December 2026",
  programId: "0",
  steps: [
    {
      who: "supplier",
      what: "createProgram",
      tx: "0xbb9fa59e1d056fb4deafc86fa226b079f4125b4c33da43fae5d5cc788451f822",
      note: "3 encrypted tiers: 2% / 4% / 6% at $0 / $1M / $4M",
    },
    {
      who: "buyer-a",
      what: "submitVolume",
      tx: "0xe8bbbf691e9ac8bb9345b9a4b448862e4f61095783ac26839d4ccbff2d24659a",
      note: "$500,000 sealed",
    },
    {
      who: "buyer-b",
      what: "submitVolume",
      tx: "0x7a14010206bbd3ab903d7e9a2f05529f0f8d84b6e1777612c9e65fb817e95a42",
      note: "$2,500,000 sealed",
    },
    {
      who: "buyer-c",
      what: "submitVolume",
      tx: "0xc8d5b31aba1dd05ae18dc805db9de8f55124c9ef7af1e9892ada8e0d4185c623",
      note: "$5,000,000 sealed",
    },
    {
      who: "buyer-c",
      what: "grantAuditor",
      tx: "0x477f5de45137d8948a1916d12c95ef94c9cc58850ed126751263822b3a07d011",
      note: "buyer-c opens its own rebate to the auditor; the supplier was refused",
    },
    {
      who: "supplier",
      what: "finalize",
      tx: "0x2e13e27a9cf40e4a018d003a74c33e4823783cc4a1073486f820ae29fd8a806e",
      note: "after the deadline, the total becomes publicly decryptable",
    },
    {
      who: "supplier",
      what: "revealTotal",
      tx: "0x6d232414a92abc4cbc3deddc163b462c6079340d3dbe847c574ed4da823868a6",
      note: "$410,000.00 verified on-chain",
    },
    {
      who: "supplier",
      what: "payRebate",
      tx: "0x9866b57733d635516f949ee75f18912b4e05034cf87ff22b8a290182a9ce4ead",
      note: "buyer-b paid its rebate in cUSD, encrypted end to end: buyer-b then decrypted a balance of exactly $100,000.00",
    },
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
        <h1 className="text-3xl">V2 testnet evidence</h1>
        <p className="mt-2">BNB Smart Chain · Chain 97 · 30 December 2026</p>
        <a className="underline" href={tx(receipts.transactions[0].hash)}>
          Deployment receipt
        </a>
        {" · "}
        <a className="underline" href={EXPLORER + "/address/" + receipts.contract + "#code"}>
          Verified Sotto V2 source
        </a>
        {" · "}
        <a className="underline" href={EXPLORER + "/address/" + receipts.asset + "#code"}>
          Verified mock cUSD source
        </a>
      </div>
      {[0, 1].map((id) => (
        <Panel
          key={id}
          title={id === 0 ? "#0 · Three accepted records" : "#1 · One accepted record"}
          aside={
            <a className="underline" href={"/programs/" + id}>
              Open ledger
            </a>
          }
        >
          <p>
            {id === 0
              ? "The supplier opted into disclosure. Zama’s signed result put the combined rebate at $410,000."
              : "Two buyers joined and one accepted. The finalization event withheld the public handle because fewer than three accepted."}
          </p>
          {id === 0 && (
            <p className="mt-3 text-sm">
              Wallet checks on synthetic data showed mock cUSD increases of $10,000, $100,000 and $300,000.
              The one-cent reserve left Buyer A’s full claim outstanding. A retry after payment added zero.
              Public receipts show attempts. The private amounts come from our test wallets.
            </p>
          )}
          {API_URL && (
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <a className="underline" href={API_URL + "/api/programmes/" + id + "/report.json"} target="_blank" rel="noreferrer">View live JSON report</a>
              <a className="underline" href={API_URL + "/api/programmes/" + id + "/report.csv"}>Download CSV</a>
            </div>
          )}
          <details className="mt-4">
            <summary className="cursor-pointer font-semibold">Inspect transactions</summary>
            <ol className="divide-y divide-[var(--line)]">
              {receipts.transactions
                .filter((t) => t.program === id)
                .map((t) => (
                  <li className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={t.hash}>
                    <span>
                      {t.method} · {t.role}
                    </span>
                    <a className="data underline" href={tx(t.hash)} target="_blank" rel="noreferrer">
                      {t.hash.slice(0, 10)}…{t.hash.slice(-6)}
                    </a>
                  </li>
                ))}
            </ol>
          </details>
        </Panel>
      ))}
      <div>
        <h2 className="text-2xl">Historical evidence</h2>
        <p className="mt-1 text-[var(--ink-soft)]">
          Historical deployment #4. Self-reported sales and one mock payout on BNB Smart Chain testnet with
          real Zama FHE, {run.date}. Every hash links to BscScan. These receipts predate V2. They verify
          inclusion, not private balance changes.
        </p>
      </div>
      <Panel
        title={`Programme #${run.programId} on chain`}
        aside={
          <a
            className="text-sm underline"
            href={`${EXPLORER}/address/${SOTTO_ADDRESS}`}
            target="_blank"
            rel="noreferrer"
          >
            Contract {SOTTO_ADDRESS.slice(0, 10)}…
          </a>
        }
      >
        <ol className="flex flex-col divide-y divide-[var(--line)]">
          {run.steps.map((s) => (
            <li
              key={s.tx}
              className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between"
            >
              <div>
                <span className="font-medium">{s.what}</span>{" "}
                <span className="data text-[var(--muted)]">{s.who}</span>
                <p className="text-sm text-[var(--muted)]">{s.note}</p>
              </div>
              <a className="data text-xs underline" href={tx(s.tx)} target="_blank" rel="noreferrer">
                {s.tx.slice(0, 14)}…{s.tx.slice(-6)}
              </a>
            </li>
          ))}
        </ol>
      </Panel>
      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Decrypted by each buyer">
          <ul className="flex flex-col gap-2 text-sm">
            {run.decrypted.map(([b, v]) => (
              <li key={b} className="flex justify-between">
                <span>{b}</span>
                <span className="data">{v}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-[var(--muted)]">
            The team disclosed these sample results. Buyer C also shared access with an auditor. The cUSD
            balance was decrypted by the buyer’s own wallet only.
          </p>
        </Panel>
        <Panel title="Refused by the protocol">
          <ul className="flex list-disc flex-col gap-2 pl-5 text-sm">
            {run.blocked.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel title="How to check it yourself">
        <p className="text-sm text-[var(--ink-soft)]">
          This run used 4,315,144 gas across 12 receipts. See docs/e2e-bsc-testnet.md for the complete list
          and run tools/verify-receipts.mjs to check the receipts.
        </p>
      </Panel>
    </div>
  );
}
