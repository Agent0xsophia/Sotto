import { isAddress, zeroAddress } from "viem";
import { ladder, units } from "../lib/money";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";
import { useWallet } from "../lib/wallet";
import { write, SOTTO_ADDRESS, archived, confirmed, created, shortAddr, EXPLORER } from "../lib/chain";
import { encryptUint64s, getSdk, friendlyError } from "../lib/zama";
import { Button, Field, Panel, ErrorBox, Notice } from "../components/ui";

type Tier = { min: string; rate: string };

const toCents = units,
  toBps = units;
export default function Create() {
  const { address, walletClient, connect } = useWallet();
  const nav = useNavigate();
  const [tiers, setTiers] = useState<Tier[]>([
    { min: "0", rate: "2" },
    { min: "1000000", rate: "4" },
    { min: "4000000", rate: "6" },
  ]);
  const [issuer, setIssuer] = useState("");
  const [publish, setPublish] = useState(false);
  const [days, setDays] = useState("7");
  const [buyers, setBuyers] = useState("");
  const [step, setStep] = useState<"idle" | "encrypt" | "deploy" | "add" | "done">("idle");
  const [error, setError] = useState<string>();
  const [createdId, setCreatedId] = useState<bigint>();

  const update = (i: number, k: keyof Tier, v: string) =>
    setTiers((t) => t.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const validate = (): string | undefined => {
    if (!address || !walletClient) return "Connect a wallet first.";
    if (tiers.length === 0 || tiers.length > 8) return "Between 1 and 8 tiers.";
    try {
      ladder(tiers);
    } catch (e) {
      return (e as Error).message;
    }
    if (!isAddress(issuer) || issuer === zeroAddress || issuer.toLowerCase() === address.toLowerCase())
      return "Choose an independent issuer wallet.";
    if (!/^\d+(?:\.\d+)?$/.test(days) || Number(days) < 0.003 || Number(days) > 3650)
      return "Use 0.003 to 3650 days.";
    const list = parseBuyers(buyers);
    if (
      list === null ||
      list.length > 128 ||
      list.some((b) => [issuer, address].some((a) => a.toLowerCase() === b.toLowerCase()))
    )
      return "Buyer addresses look malformed. One address per line or comma separated.";
    return undefined;
  };

  const submit = async () => {
    setError(undefined);
    const v = validate();
    if (v) return setError(v);
    try {
      const sdk = getSdk(walletClient!);
      const deadline = BigInt(Math.floor(Date.now() / 1000) + Math.round(parseFloat(days) * 86400));
      setStep("encrypt");
      const values = [...tiers.map((t) => toBps(t.rate)), ...tiers.map((t) => toCents(t.min))];
      const enc = await encryptUint64s(sdk, values, SOTTO_ADDRESS, address!);
      const n = tiers.length;
      setStep("deploy");
      const hash = await write(walletClient!, {
        functionName: "createProgram",
        args: [
          issuer,
          publish,
          deadline,
          enc.handles.slice(0, n) as `0x${string}`[],
          enc.handles.slice(n) as `0x${string}`[],
          Array(n).fill(enc.proof),
          Array(n).fill(enc.proof),
        ],
      });
      const id = await created(hash, address!);
      setCreatedId(id);
      const list = parseBuyers(buyers) ?? [];
      setStep("add");
      for (const b of list) {
        const h = await write(walletClient!, { functionName: "addBuyer", args: [id, b] });
        await confirmed(h);
      }
      setStep("done");
      nav(`/programs/${id}`);
    } catch (e) {
      setError(friendlyError(e));
      setStep("idle");
    }
  };

  const busy = step !== "idle" && step !== "done";
  const stepLabel = {
    idle: "",
    encrypt: "Encrypting tiers in your browser…",
    deploy: "Waiting for the programme to confirm…",
    add: "Adding buyers…",
    done: "Done",
  }[step];

  return (
    <div className="container grid max-w-[1000px] gap-6 py-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Panel title="New rebate programme">
        <div className="flex flex-col gap-6">
          {archived && (
            <Notice>
              Preview only. The historical deployment is read-only. Try the sandbox without a wallet.
            </Notice>
          )}
          <Field
            label="Trusted sales issuer"
            hint="This wallet certifies downstream sales and sees source records."
            value={issuer}
            onChange={(e) => setIssuer(e.target.value.trim())}
            disabled={busy}
          />
          <label>
            <input
              type="checkbox"
              checked={publish}
              onChange={(e) => setPublish(e.target.checked)}
              disabled={busy}
            />{" "}
            Publish the total after close with at least three accepted records. Known contributions may reveal
            others.
          </label>
          <div>
            <p className="mb-2 text-sm text-[var(--ink-soft)]">
              Tiers. A buyer earns the highest tier it reaches.
            </p>
            <div className="flex flex-col gap-2">
              {tiers.map((t, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                  <Field
                    label="From volume ($)"
                    inputMode="decimal"
                    value={t.min}
                    onChange={(e) => update(i, "min", e.target.value)}
                    disabled={busy}
                  />
                  <Field
                    label="Rate (%)"
                    inputMode="decimal"
                    value={t.rate}
                    onChange={(e) => update(i, "rate", e.target.value)}
                    disabled={busy}
                  />
                  <button
                    className="h-10 rounded-[var(--radius-sm)] px-2 text-[var(--muted)] hover:text-[var(--danger)] disabled:opacity-40"
                    disabled={busy || tiers.length === 1}
                    onClick={() => setTiers((x) => x.filter((_, j) => j !== i))}
                    aria-label={`Remove tier ${i + 1}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
            <Button
              variant="ghost"
              className="mt-2 h-9"
              disabled={busy || tiers.length >= 8}
              onClick={() => setTiers((t) => [...t, { min: "", rate: "" }])}
            >
              <Plus size={16} aria-hidden /> Add tier
            </Button>
          </div>
          <Field
            label="Deadline (days from now)"
            inputMode="decimal"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            disabled={busy}
          />
          <label className="flex flex-col gap-1.5 text-sm text-[var(--ink-soft)]">
            <span>Buyer addresses (optional now, you can add them later)</span>
            <textarea
              className="min-h-[88px] rounded-[var(--radius-sm)] border border-[var(--line-strong)] bg-[var(--paper)] p-3 font-[var(--font-data)] text-sm"
              value={buyers}
              onChange={(e) => setBuyers(e.target.value)}
              placeholder="0x…"
              disabled={busy}
            />
          </label>
          {error && <ErrorBox message={error} />}
          {busy && <Notice>{stepLabel}</Notice>}
          {!address ? (
            <Button onClick={() => void connect()}>Connect wallet</Button>
          ) : (
            <Button
              disabled={archived || createdId !== undefined}
              onClick={() => void submit()}
              loading={busy}
            >
              Encrypt tiers and create programme
            </Button>
          )}
          {createdId !== undefined && (
            <p className="text-sm">
              <a className="underline" href={"/programs/" + createdId}>
                Open programme #{createdId.toString()} to finish registering buyers.
              </a>
            </p>
          )}
        </div>
      </Panel>
      <aside className="flex flex-col gap-4 text-sm text-[var(--ink-soft)]">
        <Panel title="What happens">
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li>Your browser encrypts each rate and threshold. The plain values never leave it.</li>
            <li>The encrypted values and their proofs go to the Sotto contract on BNB testnet.</li>
            <li>
              The issuer seals each sales record. Each buyer accepts its own record before the deadline.
            </li>
          </ol>
        </Panel>
        <Panel title="Honest limits">
          <ul className="flex list-disc flex-col gap-2 pl-5">
            <li>Volumes are capped at 1e13 cents ($100B) so encrypted arithmetic cannot overflow.</li>
            <li>You will be asked to sign a decryption permit once per browser, per contract.</li>
            <li>
              Contract: <span className="data">{shortAddr(SOTTO_ADDRESS)}</span> on{" "}
              <a
                className="underline"
                href={`${EXPLORER}/address/${SOTTO_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
              >
                BscScan
              </a>
              .
            </li>
          </ul>
        </Panel>
      </aside>
    </div>
  );
}

function parseBuyers(s: string): `0x${string}`[] | null {
  const parts = s
    .split(/[\s,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (
    new Set(parts.map((p) => p.toLowerCase())).size !== parts.length ||
    parts.some((p) => !isAddress(p) || p === zeroAddress)
  )
    return null;
  return parts as `0x${string}`[];
}
