import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Lock, Unlock, Check, Download, Banknote } from "lucide-react";
import { useWallet } from "../lib/wallet";
import { write, SOTTO_ADDRESS, CUSD_ADDRESS, cusdAbi, sottoAbi, publicClient, usd, token, shortAddr, EXPLORER } from "../lib/chain";
import { getSdk, encryptUint64s, decryptOne, decryptPublic, decryptBalance, friendlyError } from "../lib/zama";
import { useProgram, useBuyers, programState, timeLeft } from "../lib/programs";
import { API_URL, clientCsv, downloadText, hasApi } from "../lib/api";
import { Button, Panel, ErrorBox, Skeleton, Cipher, Status, Notice, Field } from "../components/ui";

const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

export default function ProgramDetail() {
  const { id: idStr } = useParams();
  const id = BigInt(idStr ?? "0");
  const { address, walletClient, connect } = useWallet();
  const prog = useProgram(id);
  const buyers = useBuyers(id);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<string>();

  const isSupplier = same(address, prog.data?.supplier);
  const isBuyer = useMemo(() => !!buyers.data?.some((b) => same(b, address)), [buyers.data, address]);

  if (prog.isPending) return <div className="container max-w-[1000px] py-10"><Panel><Skeleton rows={5} /></Panel></div>;
  if (prog.isError || !prog.data) return <div className="container max-w-[1000px] py-10"><ErrorBox message="Could not load this programme." retry={() => void prog.refetch()} /></div>;

  const p = prog.data;
  const st = programState(p);
  const closed = BigInt(Math.floor(Date.now() / 1000)) > p.deadline;

  const run = async (key: string, fn: () => Promise<void>) => {
    setError(undefined);
    setBusy(key);
    try {
      if (!walletClient || !address) throw new Error("Connect a wallet first.");
      await fn();
      await Promise.all([prog.refetch(), buyers.refetch()]);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(undefined);
    }
  };

  const send = async (functionName: "addBuyer" | "grantAuditor" | "revokeAuditor" | "finalize" | "revealTotal" | "submitVolume", args: readonly unknown[]) => {
    const hash = await write(walletClient!, { functionName: functionName, args: args });
    await publicClient.waitForTransactionReceipt({ hash });
    await Promise.all([prog.refetch(), buyers.refetch()]);
  };

  return (
    <div className="container grid max-w-[1100px] gap-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">Programme #{id.toString()}</h1>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Supplier <span className="data">{shortAddr(p.supplier)}</span> · {p.tierCount} encrypted tiers, {p.buyerCount.toString()} buyers
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <Status tone={st.tone}>{st.label}</Status>
          <span className="data text-[var(--muted)]">{closed ? "closed" : `${timeLeft(p.deadline)} left`}</span>
        </div>
      </div>

      {error && <ErrorBox message={error} />}

      {/* Ledger: the signature object */}
      <Panel
        title="Encrypted ledger"
        aside={
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-[var(--muted)] sm:inline">volumes stay sealed for everyone, including the supplier</span>
            <Button
              variant="ghost"
              className="h-8 px-3 text-xs"
              loading={busy === "export"}
              onClick={() => {
                setError(undefined);
                setBusy("export");
                void (async () => {
                  try {
                    const text = hasApi ? await (await fetch(`${API_URL}/api/programmes/${id}/report.csv`)).text() : await clientCsv(id);
                    downloadText(`sotto-programme-${id}.csv`, text);
                  } catch (e) {
                    setError(friendlyError(e));
                  } finally {
                    setBusy(undefined);
                  }
                })();
              }}
            >
              <Download size={14} aria-hidden /> Export report
            </Button>
          </div>
        }
      >
        {buyers.isPending ? <Skeleton rows={3} /> : buyers.data!.length === 0 ? <p className="text-sm text-[var(--muted)]">No buyers added yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line-strong)] text-[var(--muted)]">
                  <th className="py-2 pr-4 font-normal">Buyer</th>
                  <th className="py-2 pr-4 font-normal">Submitted</th>
                  <th className="py-2 pr-4 font-normal">Volume</th>
                  <th className="py-2 pr-4 font-normal">Rebate</th>
                  <th className="py-2 font-normal">Payout</th>
                </tr>
              </thead>
              <tbody>
                {buyers.data!.map((b) => (
                  <BuyerRow key={b} programId={id} buyer={b} mine={same(b, address)} supplier={!!isSupplier} run={run} busy={busy} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4 flex items-center justify-between border-t border-[var(--line)] pt-4">
          <span className="font-medium">Programme total</span>
          <TotalCell programId={id} finalized={p.finalized} revealed={p.revealed} total={p.revealedTotal} run={run} busy={busy} />
        </div>
      </Panel>

      <div className="grid gap-6 md:grid-cols-2">
        {isSupplier ? (
          <Panel title="Supplier controls">
            <SupplierControls id={id} closed={closed} finalized={p.finalized} run={run} busy={busy} send={send} />
            <TokenWallet />
          </Panel>
        ) : (
          <Panel title="About this programme">
            <p className="text-sm text-[var(--ink-soft)]">
              Tier rates and thresholds are encrypted on-chain. The contract picks the highest tier each buyer reaches and
              computes the rebate without anyone seeing the volume. After the deadline the total is revealed publicly.
            </p>
          </Panel>
        )}
        {isBuyer ? (
          <Panel title="Your buyer panel">
            <BuyerControls id={id} buyer={address!} open={!closed} run={run} busy={busy} send={send} />
            <TokenWallet />
          </Panel>
        ) : !address ? (
          <Panel title="Sign in">
            <p className="mb-3 text-sm">Connect the wallet that owns or joined this programme to act on it.</p>
            <Button onClick={() => void connect()}>Connect wallet</Button>
          </Panel>
        ) : (
          <Panel title="Your role">
            <p className="text-sm text-[var(--muted)]">This wallet is neither the supplier nor a buyer of this programme. You can still read the public status.</p>
          </Panel>
        )}
      </div>
    </div>
  );
}

type RowState = { joined: boolean; computed: boolean; volumeHandle: `0x${string}`; rebateHandle: `0x${string}`; paid: boolean; paidToken: `0x${string}` };
function BuyerRow({ programId, buyer, mine, supplier, run, busy }: { programId: bigint; buyer: `0x${string}`; mine: boolean; supplier: boolean; run: (k: string, fn: () => Promise<void>) => Promise<void>; busy?: string }) {
  const { walletClient } = useWallet();
  const [rebate, setRebate] = useState<bigint>();
  const [state, setState] = useState<RowState>();
  const load = () => {
    void publicClient.readContract({ address: SOTTO_ADDRESS, abi: sottoAbi, functionName: "getBuyer", args: [programId, buyer] }).then((r) => setState({ joined: r[0], computed: r[1], volumeHandle: r[2], rebateHandle: r[3], paid: r[4], paidToken: r[5] }));
  };
  useMemo(load, [programId, buyer]);
  if (!state) return <tr><td colSpan={5}><Skeleton rows={1} /></td></tr>;
  const canDecrypt = mine; // own rebate only; the auditor path lives on the Auditor page
  return (
    <tr className="border-b border-[var(--line)]">
      <td className="data py-3 pr-4">{shortAddr(buyer)}{mine && <span className="ml-2 text-xs text-[var(--muted)]">you</span>}</td>
      <td className="py-3 pr-4">{state.computed ? <Check size={16} className="text-[var(--ok)]" aria-label="Submitted" /> : <span className="text-[var(--muted)]">waiting</span>}</td>
      <td className="py-3 pr-4"><Cipher label="volume" /></td>
      <td className="py-3">
        {rebate !== undefined ? <Cipher value={rebate} /> : state.computed ? (
          canDecrypt ? (
            <Button variant="ghost" className="h-8 px-3 text-xs" loading={busy === `dec-${buyer}`} onClick={() => void run(`dec-${buyer}`, async () => setRebate(await decryptOne(getSdk(walletClient!), state.rebateHandle, SOTTO_ADDRESS)))}>
              <Unlock size={14} aria-hidden /> Decrypt mine
            </Button>
          ) : <Cipher label="rebate" />
        ) : <span className="text-[var(--muted)]">not yet</span>}
      </td>
      <td className="py-3">
        {state.paid ? (
          <span className="inline-flex items-center gap-1 text-[var(--ok)]"><Check size={16} aria-hidden /> paid</span>
        ) : state.computed && supplier ? (
          <Button
            variant="ghost"
            className="h-8 px-3 text-xs"
            loading={busy === `pay-${buyer}`}
            onClick={() => void run(`pay-${buyer}`, async () => {
              const hash = await write(walletClient!, { functionName: "payRebate", args: [programId, buyer, CUSD_ADDRESS] });
              await publicClient.waitForTransactionReceipt({ hash });
              load();
            })}
          >
            <Banknote size={14} aria-hidden /> Pay rebate
          </Button>
        ) : (
          <span className="text-[var(--muted)]">not yet</span>
        )}
      </td>
    </tr>
  );
}

function TotalCell({ programId, finalized, revealed, total, run, busy }: { programId: bigint; finalized: boolean; revealed: boolean; total: bigint; run: (k: string, fn: () => Promise<void>) => Promise<void>; busy?: string }) {
  const { walletClient, address, connect } = useWallet();
  if (revealed) return <span className="data text-lg">{usd(total)}</span>;
  if (!finalized) return <Cipher label="sealed until the deadline" />;
  return (
    <Button
      className="h-9"
      loading={busy === "reveal"}
      onClick={() =>
        void run("reveal", async () => {
          if (!walletClient || !address) {
            await connect();
            return;
          }
          const prog = await publicClient.readContract({ address: SOTTO_ADDRESS, abi: sottoAbi, functionName: "getProgram", args: [programId] });
          const { total: t, proof } = await decryptPublic(getSdk(walletClient), prog[7]);
          const hash = await write(walletClient, { functionName: "revealTotal", args: [programId, t, proof] });
          await publicClient.waitForTransactionReceipt({ hash });
        })
      }
    >
      <Lock size={14} aria-hidden /> Reveal total
    </Button>
  );
}

function SupplierControls({ id, closed, finalized, run, busy, send }: { id: bigint; closed: boolean; finalized: boolean; run: (k: string, fn: () => Promise<void>) => Promise<void>; busy?: string; send: (f: "addBuyer" | "finalize", a: readonly unknown[]) => Promise<void> }) {
  const { walletClient, address } = useWallet();
  const [buyerAddr, setBuyerAddr] = useState("");
  const valid = /^0x[0-9a-fA-F]{40}$/.test(buyerAddr.trim());
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex items-end gap-2">
        <Field label="Add a buyer by address" value={buyerAddr} onChange={(e) => setBuyerAddr(e.target.value)} placeholder="0x…" className="data" />
        <Button variant="ghost" disabled={!valid} loading={busy === "add"} onClick={() => void run("add", async () => { await send("addBuyer", [id, buyerAddr.trim() as `0x${string}`]); setBuyerAddr(""); })}>
          Add
        </Button>
      </div>
      {!finalized && (
        <div className="flex items-center justify-between border-t border-[var(--line)] pt-4">
          <span className={closed ? "" : "text-[var(--muted)]"}>{closed ? "The deadline has passed. Close the programme and publish the total." : "Closing is possible after the deadline."}</span>
          <Button disabled={!closed} loading={busy === "finalize"} onClick={() => void run("finalize", () => send("finalize", [id]))}>
            Close and seal total
          </Button>
        </div>
      )}
      {finalized && <Notice>Programme closed. Anyone can now reveal the total from the ledger above.</Notice>}
      <p className="text-xs text-[var(--muted)]">Connected as {shortAddr(address ?? "")} via <span className="data">Sotto</span>.</p>
      {walletClient ? null : null}
    </div>
  );
}

function BuyerControls({ id, buyer, open, run, busy, send }: { id: bigint; buyer: `0x${string}`; open: boolean; run: (k: string, fn: () => Promise<void>) => Promise<void>; busy?: string; send: (f: "submitVolume", a: readonly unknown[]) => Promise<void> }) {
  const { walletClient } = useWallet();
  const [volume, setVolume] = useState("");
  const [auditorAddr, setAuditorAddr] = useState("");
  const [auditorDays, setAuditorDays] = useState("30");
  const [state, setState] = useState<{ joined: boolean; computed: boolean }>();
  useMemo(() => {
    void publicClient.readContract({ address: SOTTO_ADDRESS, abi: sottoAbi, functionName: "getBuyer", args: [id, buyer] }).then((r) => setState({ joined: r[0], computed: r[1] }));
  }, [id, buyer]);
  const vol = parseFloat(volume);
  const ok = isFinite(vol) && vol > 0 && vol <= 1e11;
  const auditorValid = /^0x[0-9a-fA-F]{40}$/.test(auditorAddr.trim());
  return (
    <div className="flex flex-col gap-4 text-sm">
      {state?.computed ? (
        <Notice tone="ok">Your volume is sealed and your rebate is computed. Use “Decrypt mine” in the ledger, and check your cUSD balance below.</Notice>
      ) : !open ? (
        <Notice>Submissions are closed.</Notice>
      ) : (
        <div className="flex items-end gap-2">
          <Field label="Your purchase volume ($)" inputMode="decimal" value={volume} onChange={(e) => setVolume(e.target.value)} placeholder="2500000" hint="Encrypted in your browser. Max $100B." />
          <Button
            disabled={!ok}
            loading={busy === "submit"}
            onClick={() => void run("submit", async () => {
              const enc = await encryptUint64s(getSdk(walletClient!), [BigInt(Math.round(vol * 100))], SOTTO_ADDRESS, buyer);
              await send("submitVolume", [id, enc.handles[0], enc.proof]);
              setState({ joined: true, computed: true });
            })}
          >
            Seal and submit
          </Button>
        </div>
      )}
      <div className="border-t border-[var(--line)] pt-4">
        <p className="mb-2">Let an auditor read your rebate for a while.</p>
        <div className="flex items-end gap-2">
          <Field label="Auditor address" value={auditorAddr} onChange={(e) => setAuditorAddr(e.target.value)} placeholder="0x…" className="data" />
          <Field label="Days" inputMode="numeric" value={auditorDays} onChange={(e) => setAuditorDays(e.target.value)} className="!w-24" />
          <Button variant="ghost" disabled={!auditorValid || !(parseFloat(auditorDays) > 0)} loading={busy === "grant"} onClick={() => void run("grant", () => sendGrant(walletClient!, id, buyer, auditorAddr.trim() as `0x${string}`, auditorDays))}>
            Grant
          </Button>
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">The window is recorded on-chain; the Sotto app refuses to show the value after it ends.</p>
      </div>
    </div>
  );
}

async function sendGrant(walletClient: NonNullable<ReturnType<typeof useWallet>["walletClient"]>, id: bigint, buyer: `0x${string}`, auditor: `0x${string}`, days: string) {
  const until = BigInt(Math.floor(Date.now() / 1000) + Math.round(parseFloat(days) * 86400));
  const hash = await write(walletClient, { functionName: "grantAuditor", args: [id, buyer, auditor, until] });
  await publicClient.waitForTransactionReceipt({ hash });
  void EXPLORER;
}

/** Confidential token balance: decrypted only in this browser, for this wallet. */
function TokenWallet() {
  const { walletClient, address } = useWallet();
  const [balance, setBalance] = useState<bigint>();
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [payer, setPayer] = useState<string>();
  return (
    <div className="mt-4 border-t border-[var(--line)] pt-4 text-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="font-medium">cUSD balance</span>
          <p className="text-xs text-[var(--muted)]">Testnet confidential token. The chain stores the balance encrypted; only your wallet can open it.</p>
        </div>
        {balance !== undefined ? (
          <span className="data text-lg">{token(balance)}</span>
        ) : (
          <Button
            variant="ghost"
            className="h-8 px-3 text-xs"
            loading={busy}
            disabled={!walletClient || !address}
            onClick={() => {
              setErr(undefined);
              setBusy(true);
              void (async () => {
                try {
                  setBalance(await decryptBalance(getSdk(walletClient!), address!, CUSD_ADDRESS));
                  setPayer((await publicClient.readContract({ address: CUSD_ADDRESS, abi: cusdAbi, functionName: "lastPayer", args: [address!] })) as string);
                } catch (e) {
                  setErr(friendlyError(e));
                } finally {
                  setBusy(false);
                }
              })();
            }}
          >
            <Unlock size={14} aria-hidden /> Decrypt my balance
          </Button>
        )}
      </div>
      {payer && payer !== "0x0000000000000000000000000000000000000000" && (
        <p className="mt-2 text-xs text-[var(--muted)]">Last payment received from <span className="data">{shortAddr(payer)}</span></p>
      )}
      {err && <p className="mt-2 text-xs text-[var(--danger)]">{err}</p>}
    </div>
  );
}
