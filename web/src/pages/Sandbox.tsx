import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button, Panel, Field, Notice, Cipher } from "../components/ui";
import { calculate, ladder, maxVolume, units } from "../lib/money";
import { usd } from "../lib/chain";

const initial = [
  { min: "0", rate: "2" },
  { min: "1000000", rate: "4" },
  { min: "4000000", rate: "6" },
];
const volumes = ["500000", "2500000", "5000000"];
const roles = ["Public", "Supplier", "Issuer", "Buyer A", "Auditor"] as const;
export default function Sandbox() {
  const [tiers, setTiers] = useState(initial);
  const [sales, setSales] = useState(volumes);
  const [role, setRole] = useState<(typeof roles)[number]>("Public");
  const [publish, setPublish] = useState(true);
  const [share, setShare] = useState(false);
  const [reserve, setReserve] = useState("410000");
  const [edit, setEdit] = useState(false);
  const [settle, setSettle] = useState(false);
  let invalid = "";
  let credits = 0n,
    total = 0n;
  const rows: { name: string; volume: bigint; due: bigint; sent: bigint }[] = [];
  try {
    const levels = ladder(tiers);
    credits = units(reserve);
    for (const [i, s] of sales.entries()) {
      const volume = units(s);
      if (volume > maxVolume) throw new Error("Each buyer is capped at $100B.");
      const due = calculate(volume, levels);
      const sent = settle && credits >= due ? due : 0n;
      credits -= sent;
      total += due;
      rows.push({ name: "Buyer " + String.fromCharCode(65 + i), volume, due, sent });
    }
  } catch (e) {
    invalid = (e as Error).message;
  }
  const released = publish && rows.length >= 3;
  function reset() {
    setTiers(initial);
    setSales(volumes);
    setReserve("410000");
    setPublish(true);
    setShare(false);
    setRole("Public");
    setSettle(false);
    setEdit(false);
  }
  return (
    <main className="container grid gap-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl">Scenario sandbox</h1>
          <p className="mt-2 max-w-2xl">
            Sample quarter · Explore a distributor rebate programme after close. This browser model uses
            sample data and makes no transactions.
          </p>
        </div>
        <Button variant="ghost" onClick={reset}>
          <RotateCcw size={15} />
          Reset example
        </Button>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="View as">
        {roles.map((r) => (
          <Button
            key={r}
            aria-pressed={role === r}
            variant={role === r ? "primary" : "ghost"}
            onClick={() => {
              setRole(r);
              setEdit(false);
            }}
          >
            {r}
          </Button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel
          title={role + " view"}
          aside={
            <span className="data">
              {sales.length} accepted {sales.length === 1 ? "record" : "records"}
            </span>
          }
        >
          {invalid ? (
            <Notice>{invalid}</Notice>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="sandbox-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      {["Distributor", "Sales", "Rebate", "Outstanding"].map((h) => (
                        <th className="py-3" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => {
                      const mine = role === "Buyer A" && i === 0;
                      return (
                        <tr className="border-t border-[var(--line)]" key={r.name}>
                          <td className="py-5">{r.name}</td>
                          <td data-label="Sales">
                            {role === "Issuer" || mine ? usd(r.volume) : <Cipher label="sealed" />}
                          </td>
                          <td data-label="Rebate">
                            {mine || (role === "Auditor" && share && i === 0) ? (
                              usd(r.due)
                            ) : (
                              <Cipher label="sealed" />
                            )}
                          </td>
                          <td data-label="Outstanding">
                            {mine ? usd(r.due - r.sent) : <Cipher label="sealed" />}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex flex-wrap justify-between gap-2 rounded-lg bg-[var(--yellow-soft)] p-4">
                <span>Public liability</span>
                <strong className="data">{released ? usd(total) : "Withheld"}</strong>
              </div>
              <p className="mt-4 text-sm">
                {released
                  ? "This example opts in and has at least three accepted records. Known amounts can still expose another contribution."
                  : "Release requires supplier opt-in and three accepted records."}
              </p>
              {role === "Supplier" && (
                <p className="mt-3 text-sm">
                  Your ladder · {tiers.map((t) => t.rate + "% from " + usd(units(t.min))).join(" · ")}
                </p>
              )}
              {role === "Buyer A" && (
                <label className="mt-3 block">
                  <input type="checkbox" checked={share} disabled={share} onChange={() => setShare(true)} />{" "}
                  Simulate permanently sharing my rebate with an auditor
                </label>
              )}
              {role === "Auditor" && (
                <p className="mt-3">
                  {share
                    ? "Buyer A shared one rebate."
                    : "No disclosure yet. Choose Buyer A to simulate consent."}
                </p>
              )}
            </>
          )}
        </Panel>
        <Panel title="Settlement rehearsal">
          <div className="grid gap-4">
            <p>Public programme credits · {invalid ? "—" : usd(units(reserve))}</p>
            <p className="text-sm">
              Each attempt pays the full outstanding amount or leaves it due. Inspect Buyer A to see the
              result.
            </p>
            <Button disabled={!!invalid || settle} onClick={() => setSettle(true)}>
              {settle ? "Attempts recorded" : "Simulate payouts"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setReserve("100");
                setRole("Buyer A");
                setSettle(true);
              }}
            >
              Try a shortfall
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                if (!invalid) {
                  setReserve(String(total / 100n) + "." + String(total % 100n).padStart(2, "0"));
                  setSettle(true);
                  setRole("Buyer A");
                }
              }}
              disabled={!!invalid}
            >
              Replay with exact funding
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setSales(sales.slice(0, 1));
                setRole("Public");
                setSettle(false);
              }}
            >
              Try one buyer
            </Button>
          </div>
        </Panel>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        <Button variant="ghost" onClick={() => setEdit(!edit)}>
          {edit ? "Hide sample inputs" : "Edit sample inputs"}
        </Button>
        <Link to="/evidence" className="underline">
          Explore historical receipts
        </Link>
        <Link to="/create" className="underline">
          Preview programme creation
        </Link>
      </div>
      {edit && (
        <div className="grid gap-5 lg:grid-cols-2" onChange={() => setSettle(false)}>
          <Panel title="Sample thresholds and rates">
            <div className="grid gap-3">
              {tiers.map((t, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                  {(["min", "rate"] as const).map((k) => (
                    <Field
                      key={k}
                      label={k === "min" ? "Minimum ($)" : "Rate (%)"}
                      value={t[k]}
                      onChange={(e) =>
                        setTiers(tiers.map((v, j) => (i === j ? { ...v, [k]: e.target.value } : v)))
                      }
                    />
                  ))}
                  <Button
                    variant="ghost"
                    aria-label={"Remove tier " + (i + 1)}
                    disabled={tiers.length === 1}
                    onClick={() => {
                      setSettle(false);
                      setTiers(tiers.filter((_, j) => j !== i));
                    }}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              ))}
              <Button
                disabled={tiers.length >= 8}
                variant="ghost"
                onClick={() => setTiers([...tiers, { min: "", rate: "" }])}
              >
                <Plus size={14} />
                Add tier
              </Button>
            </div>
          </Panel>
          <Panel title="Sample sales and funding">
            <div className="grid gap-3">
              {sales.map((v, i) => (
                <div key={i} className="flex items-end gap-2">
                  <Field
                    label={"Buyer " + String.fromCharCode(65 + i) + " ($)"}
                    value={v}
                    onChange={(e) => setSales(sales.map((s, j) => (i === j ? e.target.value : s)))}
                  />
                  <Button
                    aria-label={"Remove buyer " + (i + 1)}
                    variant="ghost"
                    disabled={sales.length === 1}
                    onClick={() => {
                      setSettle(false);
                      setSales(sales.filter((_, j) => j !== i));
                    }}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              ))}
              <Button
                variant="ghost"
                disabled={sales.length >= 8}
                onClick={() => {
                  setSettle(false);
                  setSales([...sales, "0"]);
                }}
              >
                Add buyer
              </Button>
              <Field
                label="Programme credits ($)"
                value={reserve}
                onChange={(e) => setReserve(e.target.value)}
              />
              <label>
                <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} />{" "}
                Publish qualifying total
              </label>
            </div>
          </Panel>
        </div>
      )}
    </main>
  );
}
