import { useEffect, useState } from "react";
import { ShieldAlert, ShieldCheck, Play, Unlock } from "lucide-react";
import { keccak256, toHex } from "viem";
import { Button, Panel, Notice, Skeleton } from "../components/ui";
import { archived, SOTTO_ADDRESS, CUSD_ADDRESS, sottoAbi, publicClient, shortAddr, usd } from "../lib/chain";
import { useWallet } from "../lib/wallet";
import { getSdk, decryptOne, decryptPublic, friendlyError } from "../lib/zama";

type Outcome = { state: "idle" | "running" | "blocked" | "passed" | "error"; detail?: string };
type Check = {
  id: string;
  title: string;
  attacker: string;
  goal: string;
  expect: string;
  needs?: "wallet";
  run: () => Promise<string>;
};

type ProgramView = readonly [string, bigint, number, boolean, boolean, bigint, bigint, `0x${string}`];
type BuyerView = readonly [boolean, boolean, `0x${string}`, `0x${string}`, boolean, `0x${string}`];

/** Any address that is not the supplier or a buyer of the programme. Used as the simulated caller. */
const INTRUDER = "0x00000000000000000000000000000000000000A9" as const;
const randomBytes32 = () =>
  keccak256(toHex(BigInt(Date.now()) * 1000000n + BigInt(Math.floor(Math.random() * 1e6))));
/** A structurally valid input proof that no Zama coprocessor ever issued. */
const FAKE_PROOF = ("0x" + "11".repeat(32)) as `0x${string}`;

/** Simulates a write from `account` and returns the revert reason, or a success note if it went through. */
async function simulateFrom(
  account: `0x${string}`,
  functionName: string,
  args: readonly unknown[],
): Promise<string> {
  try {
    await publicClient.simulateContract({
      account,
      address: SOTTO_ADDRESS,
      abi: sottoAbi,
      functionName: functionName as never,
      args: args as never,
    });
    return "SUCCESS (this write would have gone through)";
  } catch (e) {
    const msg = String(
      (e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error).message,
    );
    const m = msg.match(/(Sotto: [a-z ]+|reverted: [^\n]+)/i);
    const out = m ? m[1] : msg.slice(0, 160);
    // 0x6475522d is the Zama FHE error for a decryption proof that does not match the value.
    if (out.includes("0x6475522d")) return "FHE decryption proof rejected: it does not sign this value";

    return out;
  }
}

export default function AttackLab() {
  const { walletClient, address } = useWallet();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [program, setProgram] = useState<{
    id: bigint;
    supplier: `0x${string}`;
    revealed: boolean;
    revealedTotal: bigint;
    finalized: boolean;
    deadline: bigint;
    handle: `0x${string}`;
  }>();
  const [joined, setJoined] = useState<
    { addr: `0x${string}`; computed: boolean; rebateHandle: `0x${string}` }[]
  >([]);
  const [out, setOut] = useState<Record<string, Outcome>>({});
  const [leak, setLeak] = useState<Outcome>({ state: "idle" });
  const [targetInput, setTargetInput] = useState("");
  const [targetId, setTargetId] = useState<bigint | undefined>(() => {
    const q = new URLSearchParams(location.search).get("programme");
    return q && /^\d+$/.test(q) ? BigInt(q) : undefined;
  });

  useEffect(() => {
    let current = true;
    void (async () => {
      setProgram(undefined);
      setJoined([]);
      setFailed(false);
      setLoading(true);
      setOut({});
      setLeak({ state: "idle" });
      try {
        const n = (await publicClient.readContract({
          address: SOTTO_ADDRESS,
          abi: sottoAbi,
          functionName: "programCount",
        })) as bigint;
        if (!current) return;
        if (targetId !== undefined) {
          if (targetId >= n) {
            setProgram(undefined);
            setJoined([]);
            return;
          }
          const p = (await publicClient.readContract({
            address: SOTTO_ADDRESS,
            abi: sottoAbi,
            functionName: "getProgram",
            args: [targetId],
          })) as ProgramView;
          if (!current) return;
          setProgram({
            id: targetId,
            supplier: p[0] as `0x${string}`,
            deadline: p[1],
            finalized: p[3],
            revealed: p[4],
            revealedTotal: p[5],
            handle: p[7],
          });
          const buyers = (await publicClient.readContract({
            address: SOTTO_ADDRESS,
            abi: sottoAbi,
            functionName: "getBuyers",
            args: [targetId],
          })) as `0x${string}`[];
          const rows = await Promise.all(
            buyers.map(async (b) => {
              const r = (await publicClient.readContract({
                address: SOTTO_ADDRESS,
                abi: sottoAbi,
                functionName: "getBuyer",
                args: [targetId, b],
              })) as BuyerView;
              return { addr: b, computed: r[1], rebateHandle: r[3] };
            }),
          );
          if (current) setJoined(rows);
          return;
        }
        // Target: a closed but unrevealed programme if one exists (it can still be attacked at the reveal step),
        // otherwise the newest revealed one.
        let pick: { id: bigint; p: ProgramView } | undefined;
        let fallback: { id: bigint; p: ProgramView } | undefined;
        for (let i = n - 1n; i >= 0n && i >= n - 8n; i--) {
          const p = (await publicClient.readContract({
            address: SOTTO_ADDRESS,
            abi: sottoAbi,
            functionName: "getProgram",
            args: [i],
          })) as ProgramView;
          if (archived && p[3] && !p[4]) {
            pick = { id: i, p };
            break;
          }
          if (!fallback || (p[4] && !fallback.p[4])) fallback = { id: i, p };
        }
        const best = pick ?? fallback;
        if (best && current) {
          setProgram({
            id: best.id,
            supplier: best.p[0] as `0x${string}`,
            deadline: best.p[1],
            finalized: best.p[3],
            revealed: best.p[4],
            revealedTotal: best.p[5],
            handle: best.p[7],
          });
          const buyers = (await publicClient.readContract({
            address: SOTTO_ADDRESS,
            abi: sottoAbi,
            functionName: "getBuyers",
            args: [best.id],
          })) as `0x${string}`[];
          const rows = await Promise.all(
            buyers.map(async (b) => {
              const r = (await publicClient.readContract({
                address: SOTTO_ADDRESS,
                abi: sottoAbi,
                functionName: "getBuyer",
                args: [best.id, b],
              })) as BuyerView;
              return { addr: b, computed: r[1], rebateHandle: r[3] };
            }),
          );
          if (current) setJoined(rows);
        }
      } catch {
        if (!current) return;
        setProgram(undefined);
        setJoined([]);
        setFailed(true);
      } finally {
        if (current) setLoading(false);
      }
    })();
    return () => {
      current = false;
    };
  }, [targetId]);

  const [now] = useState(() => BigInt(Math.floor(Date.now() / 1000)));
  const closed = !!program && now > program.deadline;
  const computed = joined.find((b) => b.computed);
  const open = joined.find((b) => !b.computed);

  const checks: Check[] = [];
  if (program && computed) {
    if (archived && program.finalized && !program.revealed) {
      checks.push({
        id: "tamper",
        title: "Inflate the published total with a genuine proof",
        attacker: "Anyone",
        goal: `Ask the Zama key management service for the real total of programme #${program.id}, then submit it again as ${usd(program.revealedTotal + 100n)} (100 cents more) together with that genuine decryption proof.`,
        expect: "The proof signs the exact total. A different number fails the signature check on chain.",
        needs: "wallet",
        run: async () => {
          if (!walletClient) throw new Error("Connect any wallet first.");
          const { total, proof } = await decryptPublic(getSdk(walletClient), program.handle);
          return simulateFrom(INTRUDER, "revealTotal", [program.id, total + 100n, proof]);
        },
      });
    }
    if (archived && open && !closed) {
      checks.push({
        id: "forge",
        title: "Submit a forged encrypted volume",
        attacker: `A registered buyer who has not submitted yet (${shortAddr(open.addr)})`,
        goal: "Call submitVolume with a random ciphertext handle and a made-up input proof instead of a real Zama encryption.",
        expect:
          "The contract asks the Zama coprocessor to verify the input proof. A made-up handle has no valid proof, so the call reverts.",
        run: () => simulateFrom(open.addr, "submitVolume", [program.id, randomBytes32(), FAKE_PROOF]),
      });
    }
    if ((closed || program.finalized) && (open || !archived)) {
      const lateBuyer = open ?? computed;
      checks.push({
        id: "late",
        title: "Submit a volume after the deadline",
        attacker: `A registered buyer (${shortAddr(lateBuyer.addr)})`,
        goal: "Push one more encrypted volume into the programme after its deadline.",
        expect:
          "The window closes on chain at the deadline; the contract refuses before it ever looks at the proof.",
        run: () =>
          archived
            ? simulateFrom(lateBuyer.addr, "submitVolume", [program.id, randomBytes32(), FAKE_PROOF])
            : simulateFrom(lateBuyer.addr, "acceptRecord", [program.id, randomBytes32()]),
      });
    }
    checks.push({
      id: "grant",
      title: "Supplier opens a buyer’s rebate to an auditor",
      attacker: "The supplier itself",
      goal: `The supplier tries to grant an auditor access to ${shortAddr(computed.addr)}’s rebate. That would break the privacy promise.`,
      expect: "Only the buyer can open its own rebate.",
      run: () =>
        simulateFrom(program.supplier, "grantAuditor", [program.id, computed.addr, INTRUDER, now + 86400n]),
    });
    checks.push({
      id: "payout",
      title: "Pay a rebate from a wallet that is not the supplier",
      attacker: "Any wallet",
      goal: "Try to trigger the cUSD payout for a buyer without owning the programme.",
      expect: "Only the supplier of the programme can pay.",
      run: () => simulateFrom(INTRUDER, "payRebate", [program.id, computed.addr, CUSD_ADDRESS]),
    });
    if (program.revealed) {
      checks.push({
        id: "reveal",
        title: "Overwrite an already revealed total",
        attacker: "Anyone",
        goal: `Resubmit the reveal for programme #${program.id}, which already shows ${usd(program.revealedTotal)}.`,
        expect: "The total is revealed once. Later calls are refused.",
        run: () => simulateFrom(INTRUDER, "revealTotal", [program.id, 0n, "0x"]),
      });
    }
  }

  const run = (c: Check) =>
    void (async () => {
      setOut((o) => ({ ...o, [c.id]: { state: "running" } }));
      try {
        const r = await c.run();
        const match: Record<string, RegExp> = {
          tamper: /does not sign this value/,
          grant: /Sotto: only the buyer/,
          payout: /Sotto: only supplier/,
          late: /Sotto: closed/,
          reveal: /Sotto: not revealable/,
          forge: /invalid input proof/i,
        };
        if (!r.startsWith("SUCCESS") && !match[c.id]?.test(r)) throw new Error("Inconclusive. " + r);
        setOut((o) => ({
          ...o,
          [c.id]: { state: r.startsWith("SUCCESS") ? "passed" : "blocked", detail: r },
        }));
      } catch (e) {
        setOut((o) => ({ ...o, [c.id]: { state: "error", detail: friendlyError(e) } }));
      }
    })();

  const trySteal = () =>
    void (async () => {
      setLeak({ state: "running" });
      try {
        if (!walletClient || !address) throw new Error("Connect any wallet first.");
        if (!computed) throw new Error("No computed buyer to attack.");
        if (computed.addr.toLowerCase() === address.toLowerCase())
          throw new Error("Use a different wallet for this check.");
        await decryptOne(getSdk(walletClient), computed.rebateHandle, SOTTO_ADDRESS);
        setLeak({ state: "passed", detail: "Decryption succeeded. Check for a prior permanent permission." });
      } catch (e) {
        setLeak({ state: /not entitled/i.test(String(e)) ? "blocked" : "error", detail: friendlyError(e) });
      }
    })();

  const tone = (s: Outcome["state"]) =>
    s === "blocked"
      ? "var(--ok)"
      : s === "passed"
        ? "var(--danger)"
        : s === "error"
          ? "var(--ink-soft)"
          : "var(--muted)";

  return (
    <div className="container grid max-w-[1100px] gap-6 py-10">
      <div>
        <h1 className="text-3xl">Attack lab</h1>
        <p className="mt-1 max-w-2xl text-[var(--ink-soft)]">
          Read-only policy checks depend on programme state. Only the expected refusal counts as blocked. Each
          write is simulated from a test address with an on-chain dry run (eth_call), so nothing is sent and
          no gas is spent, and the contract’s own revert reason is shown. The last check asks the Zama relayer
          for another buyer’s number using your wallet’s signature.
        </p>
      </div>
      <Panel
        title="Target"
        aside={
          <form
            className="flex items-center gap-2 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              const v = targetInput.trim();
              if (/^\d+$/.test(v)) setTargetId(BigInt(v));
              else setTargetId(undefined);
            }}
          >
            <label className="flex items-center gap-2 text-[var(--muted)]">
              Programme
              <input
                className="data h-8 w-16 rounded-md border border-[var(--line-strong)] bg-transparent px-2 text-[var(--ink)]"
                inputMode="numeric"
                placeholder="auto"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
              />
            </label>
            <Button variant="ghost" className="h-8 px-3 text-xs">
              Load
            </Button>
          </form>
        }
      >
        {loading ? (
          <Skeleton rows={2} />
        ) : program ? (
          <dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[var(--muted)]">Programme</dt>
              <dd className="data">#{program.id.toString()}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Supplier</dt>
              <dd className="data">{shortAddr(program.supplier)}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Status</dt>
              <dd>
                {program.revealed
                  ? `revealed, ${usd(program.revealedTotal)}`
                  : program.finalized
                    ? "closed, total sealed"
                    : closed
                      ? "past deadline"
                      : "open"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Buyer under attack</dt>
              <dd className="data">{computed ? shortAddr(computed.addr) : "none submitted yet"}</dd>
            </div>
          </dl>
        ) : (
          <Notice>
            {failed
              ? "Chain read failed. Retry shortly."
              : "No eligible programme found. Choose a programme number."}
          </Notice>
        )}
        <p className="mt-3 text-xs text-[var(--muted)]">
          Some checks need a closed, unrevealed programme (tamper) or an open one with a buyer who has not
          submitted yet (forge), so they appear only when such a programme exists among the newest eight.
        </p>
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
                  <p className="text-[var(--ink-soft)]">
                    <span className="font-medium">Expected:</span> {c.expect}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  className="h-9 w-fit"
                  loading={o.state === "running"}
                  disabled={c.needs === "wallet" && !walletClient}
                  onClick={() => run(c)}
                >
                  <Play size={14} aria-hidden /> Run
                </Button>
              </div>
              {c.needs === "wallet" && !walletClient && (
                <p className="mt-2 text-xs text-[var(--muted)]">Connect any wallet to run this check.</p>
              )}
              {o.detail && (
                <p
                  className="mt-3 flex items-start gap-2 border-t border-[var(--line)] pt-3 text-sm"
                  style={{ color: tone(o.state) }}
                >
                  {o.state === "passed" ? (
                    <ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
                  ) : (
                    <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden />
                  )}
                  <span>
                    {o.state === "passed" ? "Not blocked: " : o.state === "blocked" ? "Blocked: " : "Error: "}
                    <span className="data">{o.detail}</span>
                  </span>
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
              The rebate for <span className="data">{computed ? shortAddr(computed.addr) : "a buyer"}</span>{" "}
              is stored on chain as a ciphertext handle,{" "}
              <span className="data">{computed ? `${computed.rebateHandle.slice(0, 10)}…` : "0x…"}</span>. It
              is public to read. Sotto asks the Zama relayer to decrypt it with your wallet’s signature. The
              chain only allows the buyer who owns it (and an auditor the buyer opened it to).
            </p>
            <p className="text-[var(--ink-soft)]">
              <span className="font-medium">Expected:</span> the relayer refuses: “not entitled”.
            </p>
          </div>
          <Button
            variant="ghost"
            className="h-9 w-fit"
            loading={leak.state === "running"}
            disabled={!computed}
            onClick={trySteal}
          >
            <Unlock size={14} aria-hidden /> Try to decrypt
          </Button>
        </div>
        {leak.detail && (
          <p
            className="mt-3 flex items-start gap-2 border-t border-[var(--line)] pt-3 text-sm"
            style={{ color: tone(leak.state) }}
          >
            {leak.state === "passed" ? (
              <ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
            ) : (
              <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden />
            )}
            <span>
              {leak.state === "passed"
                ? "Access granted: "
                : leak.state === "blocked"
                  ? "Blocked: "
                  : "Error: "}
              <span className="data">{leak.detail}</span>
            </span>
          </p>
        )}
      </Panel>
      <p className="text-xs text-[var(--muted)]">
        Contract {shortAddr(SOTTO_ADDRESS)} · testnet mock credits. Simulations use eth_call, which returns
        the revert reason the transaction would produce.
      </p>
    </div>
  );
}
