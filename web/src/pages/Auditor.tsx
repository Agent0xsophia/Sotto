import { useState } from "react";
import { Unlock } from "lucide-react";
import { useWallet } from "../lib/wallet";
import { SOTTO_ADDRESS, sottoAbi, publicClient, usd, shortAddr } from "../lib/chain";
import { getSdk, decryptOne, friendlyError } from "../lib/zama";
import { useGrantActive } from "../lib/programs";
import { Button, Panel, ErrorBox, Notice, Field } from "../components/ui";

export default function Auditor() {
  const { address, walletClient, connect } = useWallet();
  const [programId, setProgramId] = useState("");
  const [buyer, setBuyer] = useState("");
  const [rebate, setRebate] = useState<{ key: string; value: bigint }>();
  const key = [address, programId, buyer].join("-");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pidValid = /^\d{1,9}$/.test(programId.trim());
  const buyerValid = /^0x[0-9a-fA-F]{40}$/.test(buyer.trim());
  const grant = useGrantActive(
    pidValid ? BigInt(programId.trim()) : undefined,
    buyerValid ? (buyer.trim() as `0x${string}`) : undefined,
    address,
  );

  const open = async () => {
    setError(undefined);
    setRebate(undefined);
    setBusy(true);
    try {
      const latest = await grant.refetch();
      if (!walletClient || !address || latest.isError || !latest.data) throw new Error("No active listing.");
      const id = BigInt(programId.trim());
      const r = await publicClient.readContract({
        address: SOTTO_ADDRESS,
        abi: sottoAbi,
        functionName: "getBuyer",
        args: [id, buyer.trim() as `0x${string}`],
      });
      if (!r[1]) throw new Error("That buyer has not submitted a volume in this programme yet.");
      const value = await decryptOne(getSdk(walletClient), r[3], SOTTO_ADDRESS);
      const after = await grant.refetch();
      if (!after.isError && after.data) setRebate({ key, value });
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container grid max-w-[900px] gap-6 py-10">
      <div>
        <h1 className="text-3xl">Auditor</h1>
        <p className="mt-1 text-[var(--ink-soft)]">
          Read one buyer’s rebate, if that buyer has granted your wallet access and the window is still open.
        </p>
      </div>
      <Panel>
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Programme number"
              inputMode="numeric"
              value={programId}
              onChange={(e) => {
                setRebate(undefined);
                setProgramId(e.target.value);
              }}
              placeholder="1"
            />
            <Field
              label="Buyer address"
              value={buyer}
              onChange={(e) => {
                setRebate(undefined);
                setBuyer(e.target.value);
              }}
              placeholder="0x…"
              className="data"
            />
          </div>
          {pidValid &&
            buyerValid &&
            address &&
            (grant.isPending ? (
              <p className="text-sm text-[var(--muted)]">Checking the grant…</p>
            ) : (
              <Notice tone={grant.data ? "ok" : "info"}>
                {grant.data
                  ? "Grant active. You can open this rebate."
                  : "No active grant for your wallet on this buyer."}
              </Notice>
            ))}
          {error && <ErrorBox message={error} />}
          {grant.data && !grant.isError && rebate?.key === key && (
            <Notice tone="ok">
              Buyer {shortAddr(buyer.trim())} rebate:{" "}
              <span className="data font-medium">{usd(rebate.value)}</span>
            </Notice>
          )}
          {address ? (
            <Button
              disabled={!pidValid || !buyerValid || !grant.data || grant.isError}
              loading={busy}
              onClick={() => void open()}
            >
              <Unlock size={16} aria-hidden /> Open rebate
            </Button>
          ) : (
            <Button onClick={() => void connect()}>Connect wallet</Button>
          )}
        </div>
      </Panel>
      <p className="text-sm text-[var(--muted)]">
        The app listing can expire. The original permission for this rebate is permanent.
      </p>
    </div>
  );
}
