import { useState } from "react";
import { trialHistory, pendingTrial, type History } from "../lib/trial";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { parseAbi, zeroHash, type Hash, getAddress } from "viem";
import { ArrowRight, Check, LockKeyhole, ExternalLink } from "lucide-react";
import { useWallet } from "../lib/wallet";
import { publicClient, confirmed, shortAddr, usd, EXPLORER } from "../lib/chain";
import { Button, ErrorBox } from "../components/ui";
import { WalletButton } from "../components/TopBar";
import { getSdk, decryptOne, decryptBalance, friendlyError } from "../lib/zama";

const demo = getAddress("0x8b4cf140c12a4d6bb83c7800c240752ef01fe6c2");
const asset = "0xf99f6ABb5c38e12C7b3763E4bB2ddb9d402c9950" as const;
const abi = parseAbi([
  "function accept(uint8 sample)",
  "function claim()",
  "function trial(address buyer) view returns (uint8, bytes32, bytes32)",
  "function asset() view returns (address)",
  "function priced() view returns (bool)",
  "function certified() view returns (bool)",
]);
const samples = ["$2,500", "$10,000", "$25,000"];
const stages = ["Accept sales", "Open rebate", "Claim credits", "Check balance"];
export default function Playground() {
  const { address, walletClient } = useWallet();
  const [pick, setPick] = useState(() => {
    const i = Number(new URLSearchParams(window.location.search).get("sample"));
    return [1, 2, 3].includes(i) ? i : 1;
  });
  const [opened, setOpened] = useState<{ earned: bigint; sent?: bigint; balance?: bigint }>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const cache = trialHistory(demo, address);
  const [history, setHistory] = useState(cache.read);
  const transactions = { Acceptance: history.Acceptance, Claim: history.Claim };
  function remember(next: History) {
    setHistory(cache.save(next));
  }
  const setup = useQuery({
    queryKey: ["playground", demo],
    staleTime: Infinity,
    queryFn: async () => {
      const [token, priced, certified] = await Promise.all([
        publicClient.readContract({ address: demo, abi, functionName: "asset" }),
        publicClient.readContract({ address: demo, abi, functionName: "priced" }),
        publicClient.readContract({ address: demo, abi, functionName: "certified" }),
      ]);
      if (token !== asset || !priced || !certified) throw Error("Setup unavailable");
      return true;
    },
  });
  const trial = useQuery({
    queryKey: ["trial", demo, address],
    enabled: !!address,
    staleTime: 0,
    refetchInterval: 15000,
    queryFn: async () =>
      publicClient.readContract({ address: demo, abi, functionName: "trial", args: [address!] }),
  });
  const [sample, earned, sent] = trial.data ?? [0, zeroHash, zeroHash];
  const claimed = sent !== zeroHash;
  const pending = pendingTrial(history, !!sample, claimed);
  const selected = sample || pick;
  const step = !sample ? 0 : claimed ? 3 : opened ? 2 : 1;
  const complete = opened?.sent !== undefined;
  const unavailable = trial.isError || setup.isError;
  async function confirmTx(tx: Hash, saved: History = history) {
    setBusy("Waiting for BSC confirmation…");
    try {
      await confirmed(tx);
    } catch (e) {
      if (/reverted/i.test(String(e))) remember({ ...saved, pending: undefined });
      throw e;
    }
    remember({ ...saved, pending: undefined });
    await trial.refetch();
  }
  async function advance() {
    if (!address || !walletClient || busy) return;
    let requesting = false;
    setBusy("Check your wallet…");
    setError("");
    try {
      if (pending) return await confirmTx(pending);
      const { data: fresh, error: readError } = await trial.refetch();
      if (readError || !fresh) throw Error("Cannot refresh this trial. Please retry.");
      if (fresh[0] !== sample || fresh[1] !== earned || fresh[2] !== sent) return;
      if (step === 0 || step === 2) {
        requesting = true;
        const tx =
          step === 0
            ? await walletClient.writeContract({
                account: address,
                chain: publicClient.chain,
                address: demo,
                abi,
                functionName: "accept",
                args: [selected],
              })
            : await walletClient.writeContract({
                account: address,
                chain: publicClient.chain,
                address: demo,
                abi,
                functionName: "claim",
              });
        requesting = false;
        const next = { ...transactions, [step === 0 ? "Acceptance" : "Claim"]: tx, pending: tx };
        remember(next);
        await confirmTx(tx, next);
      } else {
        requesting = true;
        setBusy("Approve the Zama permit if asked…");
        const sdk = getSdk(walletClient);
        const amount = await decryptOne(sdk, earned, demo);
        if (claimed) {
          const credited = await decryptOne(sdk, sent, demo);
          const balance = await decryptBalance(sdk, address, asset);
          setOpened({ earned: amount, sent: credited, balance });
        } else setOpened({ earned: amount });
      }
    } catch (e) {
      const message = friendlyError(e);
      const cancelled =
        requesting &&
        (message === "Request rejected in the wallet." || (e as { code?: number } | null)?.code === 4001);
      setError(
        !cancelled
          ? message
          : step === 2
            ? "Claim cancelled. Your rebate is still available. Retry when ready."
            : step === 0
              ? "Acceptance cancelled. You can still choose a record."
              : "Decryption cancelled. Retry to request a new permit.",
      );
    } finally {
      setBusy("");
    }
  }
  return (
    <main className="container max-w-[960px] py-5 sm:py-9">
      <p className="mb-2 flex items-center gap-2 text-sm text-[var(--muted)]">
        <span className="size-2 rounded-full bg-[var(--ok)]" /> BSC testnet · Zama FHE
      </p>
      <h1 className="text-4xl">Try a live rebate</h1>
      <p className="mt-3 max-w-2xl text-[var(--ink-soft)]">
        You’re the buyer. A demo supplier sealed the rates and a separate issuer certified three sample sales
        totals. Use one wallet to calculate and collect your rebate.
      </p>
      <details className="mt-3 text-sm text-[var(--ink-soft)]">
        <summary className="cursor-pointer py-3 font-medium">
          {address ? "Resume a trial or fix a wallet issue" : "On a phone or returning to a trial?"}
        </summary>
        <ol className="list-decimal pl-5 space-y-2 pb-3">
          <li>
            Open this page in your wallet's browser. Select BSC testnet (97) and keep some tBNB for gas. Never
            enter a recovery phrase here.
          </li>
          <li>
            Reconnect the same account to resume. Sotto reads your progress from BSC. Decrypt again to view
            hidden amounts.
          </li>
          <li>
            If you left while a transaction was pending, check your wallet activity before retrying. Receipt
            links stay in this tab. A decryption signature costs no gas.
          </li>
        </ol>
        <Link className="underline block py-3" to="/sandbox">
          Try without gas
        </Link>
      </details>
      <ol className="my-6 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        {stages.map((label, i) => (
          <li
            key={label}
            aria-current={step === i && !complete ? "step" : undefined}
            className={
              "flex items-center gap-2 border-t-2 pt-3 " +
              (step === i && !complete ? "border-[var(--yellow)] font-semibold" : "border-[var(--line)]")
            }
          >
            {step > i || complete ? (
              <Check size={16} className="text-[var(--ok)]" />
            ) : (
              <span className="data">{i + 1}.</span>
            )}
            {label}
          </li>
        ))}
      </ol>
      <section className="grid overflow-hidden rounded-[var(--radius-lg)] border border-[var(--line)] bg-[var(--paper)] md:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0 p-5 sm:p-7">
          <h2 className="text-xl">{sample ? "Accepted sales record" : "Choose a sample sale"}</h2>
          <div className="mt-4 grid gap-2">
            {samples.map((s, i) => (
              <button
                type="button"
                key={s}
                disabled={!!sample || !!busy || !!pending}
                aria-pressed={selected === i + 1}
                onClick={() => {
                  setPick(i + 1);
                  window.history.replaceState(window.history.state, "", "?sample=" + (i + 1));
                }}
                className={
                  "flex items-center justify-between rounded-md border px-4 py-3 text-left " +
                  (selected === i + 1
                    ? "border-[var(--ink)] bg-[var(--yellow-soft)]"
                    : "border-[var(--line)] text-[var(--muted)]")
                }
              >
                <span>Record 0{i + 1}</span>
                <span className="data">{s}</span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-sm text-[var(--muted)]">
            One example per address. Your address and selection are public. These figures are synthetic, so
            others can infer the result. Never submit real sales here.
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-4 bg-[var(--dark)] p-5 text-white sm:p-7">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span>My rebate</span>
            {address && <span className="data">{shortAddr(address)}</span>}
          </div>
          <div className="flex items-center gap-2 text-3xl font-semibold text-[var(--yellow)]">
            {opened ? (
              usd(opened.earned)
            ) : (
              <>
                <LockKeyhole size={24} />
                {sample ? "Encrypted" : "Awaiting sale"}
              </>
            )}
          </div>
          {complete && (
            <div className="grid gap-2 text-sm">
              <p>Transferred · {usd(opened.sent!)} mock cUSD</p>
              <p>Wallet balance · {usd(opened.balance!)} mock cUSD</p>
              <strong>
                {opened.sent === opened.earned ? "Rebate matched" : "Transfer shortfall. Check the receipt."}
              </strong>
            </div>
          )}
          <p aria-live="polite" className="text-sm text-[var(--on-dark-mute)]">
            {busy ||
              (unavailable
                ? "Unable to read BSC testnet."
                : pending
                  ? "A transaction is pending. Check confirmation to resume without signing again."
                  : complete
                    ? "Your wallet decrypted the transfer and balance."
                    : !address
                      ? "Connect to BSC testnet. You’ll need a little tBNB for two transactions."
                      : !trial.data || !setup.data
                        ? "Reading your trial…"
                        : [
                            "Accept this record to calculate your encrypted rebate. This choice is final.",
                            "Sign a Zama decryption permit to see your amount. No gas required.",
                            "Review claim() in your wallet. Only testnet gas is needed. No token approval is required.",
                            "Claim recorded. Decrypt the transfer and balance to check what arrived.",
                          ][step])}
          </p>
          <div className="mt-auto grid gap-3 text-[var(--ink)]">
            {error && <ErrorBox message={error} />}
            {unavailable ? (
              <Button
                onClick={() => {
                  void setup.refetch();
                  if (address) void trial.refetch();
                }}
              >
                Refresh testnet
              </Button>
            ) : !address ? (
              <WalletButton />
            ) : (
              <Button
                loading={!!busy}
                disabled={!trial.data || !setup.data}
                onClick={() => (complete ? setOpened(undefined) : void advance())}
              >
                {complete
                  ? "Hide amounts"
                  : pending
                    ? "Check confirmation"
                    : ["Accept & calculate", "Decrypt rebate", "Claim mock cUSD", "Verify payment"][step]}
                {!busy && !complete && <ArrowRight size={16} />}
              </Button>
            )}
          </div>
          {Object.entries(transactions)
            .filter(([, hash]) => !!hash)
            .map(([label, hash]) => (
              <a
                key={label}
                className="text-sm underline"
                target="_blank"
                rel="noreferrer"
                href={EXPLORER + "/tx/" + hash}
              >
                {label} transaction ↗
              </a>
            ))}
        </div>
      </section>
      <div className="mt-5 flex flex-wrap justify-between gap-4 text-sm text-[var(--muted)]">
        <p className="max-w-lg">
          These mock credits have no cash value. Business programmes keep separate balances, deadlines and
          permissions.{" "}
          <Link className="underline" to="/create">
            Create a programme
          </Link>
        </p>
        <div className="flex flex-wrap items-start gap-4">
          {[
            [demo, "Verified source"],
            [asset, "Test token"],
          ].map(([a, label]) => (
            <a
              key={a}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 underline"
              href={EXPLORER + "/address/" + a + "#code"}
            >
              {label}
              <ExternalLink size={13} />
            </a>
          ))}
          <Link className="underline" to="/sandbox">
            No gas? Try sandbox
          </Link>
        </div>
      </div>
    </main>
  );
}
