import { useEffect, useState } from "react";
import { ShieldAlert, ShieldCheck, Play, Unlock } from "lucide-react";
import { keccak256, toHex } from "viem";
import { Button, Panel, Notice, Skeleton } from "../components/ui";
import { SOTTO_ADDRESS, CUSD_ADDRESS, sottoAbi, publicClient, shortAddr, usd } from "../lib/chain";
import { useWallet } from "../lib/wallet";
import { getSdk, decryptOne, friendlyError } from "../lib/zama";

type Outcome = { state: "idle" | "running" | "blocked" | "passed" | "error"; detail?: string };
type Check = {
  id: string;
  title: string;
  attacker: string;
  goal: string;
  expect: string;
  kind: "chain" | "crypto";
  run?: () => Promise<string>;
};

/** Any address that is not the supplier or a buyer of the programme. Used as the simulated caller. */
const INTRUDER = "0x00000000000000000000000000000000000000A9" as const;
const randomBytes32 = () => keccak256(toHex(Date.now() + Math.random()));

/** Simulates a write from `account` and returns the revert reason, or a success note if it went through. */
async function simulateFrom(account: `0x${string}`, functionName: string, args: readonly unknown[]): Promise<string> {
  try {
    await publicClient.simulateContract({ account, address: SOTTO_ADDRESS, abi: sottoAbi, functionName: functionName as never, args: args as never });
    return "SUCCESS (this write would have gone through)";
  } catch (e) {
    const msg = String((e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error).message);
    const m = msg.match(/(Sotto: [a-z ]+|reverted: [^\n]+)/i);
    return m ? m[1] : msg.slice(0, 160);
  }
}

export default function AttackLab() {
  const { walletClient, address } = useWallet();
  const [loading, setLoading] = useState(true);
  const [program, setProgram] = useState<{ id: bigint; supplier: `0x${string}`; revealed: boolean; revealedTotal: bigint; finalized: boolean; deadline: bigint }>();
  const [buyer, setBuyer] = useState<{ addr: `0x${string}`; computed: boolean; rebateHandle: `0x${string}`; paid: boolean }>();
  const [out, setOut] = useState<Record<string, Outcome>>({});
  const [leak, setLeak] = useState<Outcome>({ state: "idle" });

  useEffect(() => {
    void (async () => {
      try {
        const n = (await publicClient.readContract({ address: SOTTO_ADDRESS, abi: sottoAbi, functionName: "programCount" })) as bigint;
        // Pick the newest revealed programme; otherwise the newest one.
        let best: { id: bigint; p: readonly [string, bigint, number, boolean, boolean, bigint, bigint, `0x${string}`] } | undefined;
        for (let i = n; i > 0n && i > n - 6n; i--) {
          const p = (await publicClient.readContract({ address: SOTTO_ADDRESS, abi: sottoAbi, functionName: "getProgram", args: [i] })) as readonly [string, bigint, number, boolean, boolean, bigint, bigint, `0x${string}`];
          if (!best || (p[4] && !best.p[4])) best = { id: i, p };
          if (p[4]) break;
        }
        if (best) {
          setProgram({ id: best.id, supplier: best.p[0] as `0x${string}`, deadline: best.p[1], finalized: best.p[3], revealed: best.p[4], revealedTotal: best.p[5] });
          const buyers = (await publicClient.readContract({ address: SOTTO_ADDRESS, abi: sottoAbi, functionName: "getBuyers", args: [best.id] })) as `0x${string}`[];
          for (const b of buyers) {
            const r = (await publicClient.readContract({ address: SOTTO_ADDRESS, abi: sottoAbi, functionName: "getBuyer", args: [best.id, b] })) as readonly [boolean, boolean, `0x${string}`, `0x${string}`, boolean, `0x${string}`];
            if (r[1]) {
              setBuyer({ addr: b, computed: true, rebateHandle: r[3], paid: r[4] });
              break;
            }
          }
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const now = BigInt(Math.floor(Date.now() / 1000));
  const closed = !!program && now > program.deadline;

  const checks: Check[] = [];
  if (program && buyer) {
    checks.push({
      id: "tamper",
      title: "Inflate a published total",
      attacker: "Anyone, without a wallet key (simulated call)",
      goal: program.revealed
        ? `Take the real published total (${usd(program.revealedTotal)}) and resubmit it as ${usd(program.revealedTotal + 100n)}, reusing the genuine decryption proof.`
        : "Wait for a revealed programme, then inflate its total with a genuine proof.",
      expect: "The signature from the Zama key management service covers the exact value. A different number fails verification.",
      kind: "chain",
      run: () =>
        simulateFrom(INTRUDER, "revealTotal", [
          program.id,
          program.revealedTotal + 100n,
          "0x" + "11".repeat(1),
        ]),
    });
    checks.push({
      id: "forge",
      title: "Submit a forged encrypted volume",
      attacker: "Any wallet",
      goal: "Call submitVolume with a random handle and a random proof instead of a real Zama encryption.",
      expect: "The contract asks the coprocessor to verify the input proof. A made-up handle has no valid proof.",
      kind: "chain",
      run: () => simulateFrom(INTRUDER, "submitVolume", [program.id, randomBytes32(), "0x1234"]),
    });
    if (closed || program.finalized) {
      checks.push({
        id: "late",
        title: "Submit a volume after the deadline",
        attacker: "Any buyer",
        goal: "Push one more encrypted volume into a programme whose deadline has passed.",
        expect: "The window is closed on chain; the contract refuses.",
        kind: "chain",
        run: () => simulateFrom(INTRUDER, "submitVolume", [program.id, randomBytes32(), "0x"]),
      });
    }
    checks.push({
      id: "grant",
      title: "Supplier opens a buyer’s rebate to an auditor",
      attacker: "The supplier itself",
      goal: "The supplier tries to grant an auditor access to a buyer’s rebate. That would break the privacy promise.",
      expect: "Only the buyer can open its own rebate.",
      kind: "chain",
      run: () => simulateFrom(program.supplier, "grantAuditor", [program.id, buyer.addr, INTRUDER, now + 86400n]),
    });
    checks.push({
      id: "payout",
      title: "Pay a rebate from a wallet that is not the supplier",
      attacker: "Any wallet",
      goal: "Try to trigger the cUSD payout for a buyer without owning the programme.",
      expect: "Only the supplier of the programme can pay.",
      kind: "chain",
      run: () => simulateFrom(INTRUDER, "payRebate", [program.id, buyer.addr, CUSD_ADDRESS]),
    });
    if (program.revealed) {
      checks.push({
        id: "reveal",
        title: "Reveal an already revealed total",
        attacker: "Anyone",
        goal: "Resubmit the reveal to overwrite the published total.",
        expect: "The total is revealed once. Later calls are refused.",
        kind: "chain",
        run: () => simulateFrom(INTRUDER, "revealTotal", [program.id, 0n, "0x"]),
      });
    }
  }

  const run = (c: Check) =>
    void (async () => {
      setOut((o) => ({ ...o, [c.id]: { state: "running" } }));
      try {
        const r = await c.run!();
        setOut((o) => ({ ...o, [c.id]: { state: r.startsWith("SUCCESS") ? "passed" : "blocked", detail: r } }));
      } catch (e) {
        setOut((o) => ({ ...o, [c.id]: { state: "error", detail: friendlyError(e) } }));
      }
    })();

  const trySteal = () =>
    void (async () => {
      setLeak({ state: "running" });
      try {
        if (!walletClient || !address) throw new Error("Connect any wallet first.");
        if (!buyer) throw new Error("No computed buyer to attack.");
        const v = await decryptOne(getSdk(walletClient), buyer.rebateHandle, SOTTO_ADDRESS);
        setLeak({ state: "passed", detail: `The relayer returned ${usd(v)}. This should never happen.` });
      } catch (e) {
        setLeak({ state: "blocked", detail: friendlyError(e) });
      }
    })();

  const tone = (s: Outcome["state"]) => (s === "blocked" ? "var(--ok)" : s === "passed" ? "var(--danger)" : s === "error" ? "var(--ink-soft)" : "var(--muted)");

  return (
    <div className="container grid max-w-[1100px] gap-6 py-10">
      <div>
        <h1 className="text-3xl">Attack lab</h1>
        <p className="mt-1 max-w-2xl text-[var(--ink-soft)]">
          Eight ways someone would try to cheat Sotto, run live against the deployed contract. Writes are simulated from
          a stranger’s address with an on-chain dry run, so nothing is sent and no gas is spent. The last check uses your
          wallet’s decryption rights and asks the Zama relayer for another buyer’s number.
        </p>
      </div>
      <Panel title="Target">
        {loading ? (
          <Skeleton rows={2} />
        ) : program ? (
          <dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
            <div><dt className="text-[var(--muted)]">Programme</dt><dd className="data">#{program.id.toString()}</dd></div>
            <div><dt className="text-[var(--muted)]">Supplier</dt><dd className="data">{shortAddr(program.supplier)}</dd></div>
            <div><dt className="text-[var(--muted)]">Status</dt><dd>{program.revealed ? `revealed, ${usd(program.revealedTotal)}` : program.finalized ? "closed, total sealed" : closed ? "past deadline" : "open"}</dd></div>
            <div><dt className="text-[var(--muted)]">Buyer under attack</dt><dd className="data">{buyer ? shortAddr(buyer.addr) : "none submitted yet"}</dd></div>
          </dl>
        ) : (
          <Notice>No programme exists on this deployment yet.</Notice>
        )}
      </Panel>
      <div className="grid gap-4">
        {checks.map((c) => {
          const o = out[c.id] ?? { state: "idle" as const };
          return (
            <Panel key={c.id} title={c.title}>
              <div className="grid gap-3 text-sm md:grid-cols-[1fr_auto] md:items-end">
                <div className="grid gap-1">
                  <p className="text-xs text-[var(--muted)]">Attacker: {c.attacker}</p>
                  <p>{c.goal}</p>
                  <p className="text-[var(--ink-soft)]"><span className="font-medium">Expected:</span> {c.expect}</p>
                </div>
                <Button variant="ghost" className="h-9 w-fit" loading={o.state === "running"} onClick={() => run(c)}>
                  <Play size={14} aria-hidden /> Run
                </Button>
              </div>
              {o.detail && (
                <p className="mt-3 flex items-start gap-2 border-t border-[var(--line)] pt-3 text-sm" style={{ color: tone(o.state) }}>
                  {o.state === "passed" ? <ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> : <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden />}
                  <span>{o.state === "passed" ? "Not blocked: " : o.state === "blocked" ? "Blocked: " : "Error: "}<span className="data">{o.detail}</span></span>
                </p>
              )}
            </Panel>
          );
        })}
      </div>
      <Panel title="Decrypt another buyer’s rebate with your wallet">
        <div className="grid gap-3 text-sm md:grid-cols-[1fr_auto] md:items-end">
          <div className="grid gap-1">
            <p className="text-xs text-[var(--muted)]">Attacker: your connected wallet</p>
            <p>
              The rebate for <span className="data">{buyer ? shortAddr(buyer.addr) : "a buyer"}</span> is stored on chain as a
              ciphertext handle, <span className="data">{buyer ? `${buyer.rebateHandle.slice(0, 10)}…` : "0x…"}</span>. It is public to read.
              Sotto asks the Zama relayer to decrypt it with your wallet’s signature. The chain only allows the buyer who owns it
              (and an auditor the buyer opened it to).
            </p>
            <p className="text-[var(--ink-soft)]"><span className="font-medium">Expected:</span> the relayer refuses: “not entitled”.</p>
          </div>
          <Button variant="ghost" className="h-9 w-fit" loading={leak.state === "running"} disabled={!buyer} onClick={trySteal}>
            <Unlock size={14} aria-hidden /> Try to decrypt
          </Button>
        </div>
        {leak.detail && (
          <p className="mt-3 flex items-start gap-2 border-t border-[var(--line)] pt-3 text-sm" style={{ color: tone(leak.state) }}>
            {leak.state === "passed" ? <ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> : <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden />}
            <span>{leak.state === "passed" ? "Leak: " : leak.state === "blocked" ? "Blocked: " : "Error: "}<span className="data">{leak.detail}</span></span>
          </p>
        )}
      </Panel>
      <p className="text-xs text-[var(--muted)]">
        Contract {shortAddr(SOTTO_ADDRESS)} · payout token {shortAddr(CUSD_ADDRESS)} (cUSD, 2 decimals). Simulations use eth_call, which
        returns the revert reason the transaction would produce. Some checks need a closed or revealed programme, so they
        appear once one exists.
      </p>
    </div>
  );
}
