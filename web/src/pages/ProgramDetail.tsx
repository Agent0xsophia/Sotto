import { statement } from "../lib/statement";
import first from "../lib/v2-0.json";
import second from "../lib/v2-1.json";
import legacy from "../lib/historical.json";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isAddress, zeroHash, zeroAddress, type Address, type Hash } from "viem";
import { useWallet } from "../lib/wallet";
import {
  archived,
  write,
  confirmed,
  SOTTO_ADDRESS,
  CUSD_ADDRESS,
  sottoAbi,
  publicClient,
  usd,
  shortAddr,
  EXPLORER,
} from "../lib/chain";
import {
  getSdk,
  encryptUint64s,
  decryptOne,
  decryptPublic,
  decryptBalance,
  friendlyError,
} from "../lib/zama";
import { useProgram, useBuyers, useBuyer, programState } from "../lib/programs";
import { units, maxVolume } from "../lib/money";
import { clientCsv, downloadText } from "../lib/api";
import { Button, Panel, ErrorBox, Skeleton, Notice, Field } from "../components/ui";

const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
const valid = (v: string) => isAddress(v) && v !== zeroAddress;
type Send = (name: string, args: readonly unknown[]) => Promise<void>;

export default function ProgramDetail() {
  const raw = useParams().id ?? "";
  if (!/^\d{1,9}$/.test(raw))
    return (
      <p className="container py-10">
        Invalid programme number. <Link to="/programs">View programmes</Link>
      </p>
    );
  return <Ledger id={BigInt(raw)} />;
}

function Ledger({ id }: { id: bigint }) {
  const { address, walletClient } = useWallet();
  const cache = useQueryClient();
  const program = useProgram(id),
    buyers = useBuyers(id);
  const policy = useQuery({
    queryKey: ["policy", String(id)],
    enabled: !archived,
    refetchInterval: 12000,
    queryFn: async () => {
      const [data, asset, block] = await Promise.all([
        publicClient.readContract({
          address: SOTTO_ADDRESS,
          abi: sottoAbi,
          functionName: "policy",
          args: [id],
        }),
        publicClient.readContract({
          address: SOTTO_ADDRESS,
          abi: sottoAbi,
          functionName: "asset",
        }),
        publicClient.getBlock(),
      ]);
      return {
        issuer: data[0],
        publish: data[1],
        count: data[2],
        funded: data[3],
        asset,
        now: block.timestamp,
      };
    },
  });
  const [invite, setInvite] = useState("");
  const [funding, setFunding] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hash, setHash] = useState<Hash>();
  async function run(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    setHash(undefined);
    try {
      await fn();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  const send: Send = async (name, args) => {
    if (!walletClient) throw new Error("Connect wallet first.");
    const tx = await write(walletClient, { functionName: name, args });
    await confirmed(tx);
    setHash(tx);
    await cache.invalidateQueries();
  };
  const p = program.data,
    rules = policy.data;
  const snapshot = archived ? (id === 0n ? legacy : null) : id === 0n ? first : id === 1n ? second : null;
  if (
    snapshot &&
    same(snapshot.metadata.contract, SOTTO_ADDRESS) &&
    (!p || !buyers.data || program.isError || buyers.isError || (!archived && (!rules || policy.isError)))
  )
    return (
      <main className="container grid gap-5 py-10">
        <h1 className="text-3xl">Programme #{String(id)}</h1>
        <Notice>
          {archived ? "Historical" : "V2"} snapshot · BSC testnet block {snapshot.metadata.block}.{" "}
          {program.isError || buyers.isError || policy.isError
            ? "Live refresh unavailable."
            : "Refreshing from chain…"}
        </Notice>
        <Panel title="Recorded liability" aside={<strong>{snapshot.revealedTotalUsd ?? "Withheld"}</strong>}>
          {snapshot.buyers.map((b) => (
            <div
              className="flex flex-wrap justify-between gap-2 border-b border-[var(--line)] py-4"
              key={b.buyer}
            >
              <span className="data">{shortAddr(b.buyer)}</span>
              <span>{b.submitted ? "Rebate encrypted" : "No acceptance"}</span>
              <span>
                {b.attempted ? (archived ? "Legacy paid flag" : "Attempt recorded") : "No payment attempt"}
              </span>
            </div>
          ))}
          <p className="mt-4">
            {archived ? "Self-reported volumes." : "Issuer-certified records."} Only a private balance check
            confirms the amount received.
          </p>
        </Panel>
        <div className="flex flex-wrap items-center gap-4">
          <Link to="/evidence" className="underline">
            Inspect receipts
          </Link>
          <Button
            variant="ghost"
            onClick={() =>
              downloadText(
                "sotto-" + snapshot.metadata.version + "-" + id + ".json",
                JSON.stringify(snapshot, null, 2),
                "application/json",
              )
            }
          >
            Download snapshot
          </Button>
          <Button variant="ghost" onClick={() => void cache.invalidateQueries()}>
            Refresh
          </Button>
        </div>
      </main>
    );
  if (program.isError || buyers.isError || policy.isError)
    return (
      <ErrorBox message="Could not read this deployment." retry={() => void cache.invalidateQueries()} />
    );
  if (!p || !buyers.data || (!archived && !rules)) return <Skeleton rows={5} />;
  if (p.supplier === zeroAddress) return <p className="container py-10">Programme not found.</p>;
  const supplier = same(p.supplier, address);
  const open = !!rules && rules.now <= p.deadline && !p.finalized;
  const release = !!rules && rules.publish && rules.count >= 3n;
  const asset = rules?.asset ?? CUSD_ADDRESS;
  return (
    <main className="container grid gap-5 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl">Programme #{String(id)}</h1>
          <p>
            Supplier {shortAddr(p.supplier)} · {p.tierCount} sealed tiers for {buyers.data.length} buyers
          </p>
        </div>
        <Button
          variant="ghost"
          loading={busy}
          onClick={() => void run(async () => downloadText("sotto-" + id + ".csv", await clientCsv(id)))}
        >
          Export report
        </Button>
      </div>
      {archived ? (
        <Notice>
          Historical BSC testnet contract · read only. This version accepted buyer declarations and could
          reveal small groups. Payment flags do not establish balance changes.{" "}
          <Link className="underline" to="/evidence">
            Inspect receipts
          </Link>
        </Notice>
      ) : (
        <Panel title={open ? "Accepting records" : p.finalized ? "Finalized" : "Ready to close"}>
          <p>
            Issuer {shortAddr(rules!.issuer)} · {String(rules!.count)} {rules!.count === 1n ? "record" : "records"} accepted. {usd(rules!.funded)}{" "}
            mock credits issued.
          </p>
          <p className="text-sm">
            Deadline {new Date(Number(p.deadline) * 1000).toUTCString()} ·{" "}
            {rules!.publish ? "Public total requires three accepted records" : "Private aggregate"}{" "}
            <a className="underline" href={EXPLORER + "/address/" + asset}>
              Test token
            </a>
          </p>
        </Panel>
      )}
      {error && <ErrorBox message={error} />}
      {hash && (
        <Notice tone="ok">
          <a className="underline" href={EXPLORER + "/tx/" + hash}>
            Transaction confirmed
          </a>
          . A payment attempt still requires buyer reconciliation.
        </Notice>
      )}
      <Panel
        title="Encrypted ledger"
        aside={
          <span className="data">
            {p.revealed
              ? usd(p.revealedTotal) + " owed"
              : p.finalized && !release && !archived
                ? "Total withheld"
                : programState(p).label}
          </span>
        }
      >
        <div className="divide-y divide-[var(--line)]">
          {buyers.data.length === 0 && <p>No registered buyers.</p>}
          {buyers.data.map((b) => (
            <Row
              key={b}
              id={id}
              buyer={b}
              asset={asset}
              supplier={supplier}
              issuer={same(address, rules?.issuer)}
              open={open}
              payable={p.finalized && !!rules?.funded}
              disabled={busy}
              run={run}
              send={send}
            />
          ))}
        </div>
      </Panel>
      {!archived && address && (
        <div className="grid gap-4 md:grid-cols-2">
          {supplier && (
            <Panel title="Supplier controls">
              <div className="grid gap-3">
                {open && (
                  <>
                    <Field
                      label="New buyer address"
                      value={invite}
                      onChange={(e) => setInvite(e.target.value.trim())}
                    />
                    <Button
                      disabled={busy || !valid(invite)}
                      onClick={() =>
                        void run(async () => {
                          await send("addBuyer", [id, invite]);
                          setInvite("");
                        })
                      }
                    >
                      Register buyer
                    </Button>
                  </>
                )}
                <Field
                  label="Top up programme ($)"
                  hint="Public test credits only. Each programme has its own reserve. No real value or withdrawals."
                  value={funding}
                  onChange={(e) => setFunding(e.target.value)}
                />
                <Button
                  disabled={busy || !funding}
                  onClick={() =>
                    void run(async () => {
                      const amount = units(funding);
                      if (!amount) throw new Error("Enter a nonzero amount.");
                      await send("fund", [id, amount]);
                      setFunding("");
                    })
                  }
                >
                  Issue mock credits
                </Button>
              </div>
            </Panel>
          )}
          {!open && !p.finalized && (
            <Button disabled={busy} onClick={() => void run(() => send("finalize", [id]))}>
              {release ? "Finalize and allow public decryption" : "Close with private total"}
            </Button>
          )}
          {p.finalized && !p.revealed && release && (
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const { total, proof } = await decryptPublic(getSdk(walletClient!), p.totalHandle);
                  await send("revealTotal", [id, total, proof]);
                })
              }
            >
              Verify and store total
            </Button>
          )}
        </div>
      )}
      <p className="text-sm">
        Buyer addresses, timing and attempts are public. Buyers can infer their effective rate. A threshold
        cannot prevent inference from known sales or related wallets.
      </p>
    </main>
  );
}

type RowProps = {
  id: bigint;
  buyer: Address;
  asset: Address;
  supplier: boolean;
  issuer: boolean;
  open: boolean;
  payable: boolean;
  disabled: boolean;
  run: (fn: () => Promise<void>) => Promise<void>;
  send: Send;
};
function Row(props: RowProps) {
  const { id, buyer } = props;
  const row = useBuyer(id, buyer);
  const record = useQuery({
    queryKey: ["record", String(id), buyer],
    enabled: !archived,
    refetchInterval: 15000,
    queryFn: () =>
      publicClient.readContract({
        address: SOTTO_ADDRESS,
        abi: sottoAbi,
        functionName: "recordOf",
        args: [id, buyer],
      }),
  });
  if (row.isError || record.isError)
    return (
      <ErrorBox
        message={"Unable to load " + shortAddr(buyer)}
        retry={() => {
          void row.refetch();
          if (!archived) void record.refetch();
        }}
      />
    );
  if (!row.data || (!archived && !record.data)) return <Skeleton rows={1} />;
  return (
    <Actions
      key={[row.data.rebateHandle, record.data?.[0], record.data?.[1]].join("-")}
      {...props}
      computed={row.data.computed}
      attempted={row.data.paid}
      rebate={row.data.rebateHandle}
      record={record.data?.[0] ?? zeroHash}
      outstanding={record.data?.[1] ?? zeroHash}
    />
  );
}

function Actions({
  id,
  buyer,
  asset,
  supplier,
  issuer,
  open,
  payable,
  disabled,
  run,
  send,
  computed,
  attempted,
  rebate,
  record,
  outstanding,
}: RowProps & {
  computed: boolean;
  attempted: boolean;
  rebate: Hash;
  record: Hash;
  outstanding: Hash;
}) {
  const { address, walletClient } = useWallet();
  const mine = same(address, buyer);
  const [source, setSource] = useState<ReturnType<typeof statement>>();
  const amount = source?.amount ?? "",
    ref = source?.reference ?? "";
  const [auditor, setAuditor] = useState("");
  const [result, setResult] = useState("");
  const [consent, setConsent] = useState(false);
  return (
    <article className="grid gap-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="data" title={buyer}>
          {shortAddr(buyer)} {mine ? "· you" : ""}
        </span>
        <span>
          {computed
            ? "Rebate encrypted"
            : record !== zeroHash
              ? "Certified · awaiting buyer"
              : "Awaiting record"}
        </span>
        <span>{attempted ? (archived ? "Legacy paid flag" : "Attempt recorded") : "No payment attempt"}</span>
        {supplier && payable && computed && (
          <Button disabled={disabled} onClick={() => void run(() => send("payRebate", [id, buyer, asset]))}>
            {attempted ? "Retry remaining debt" : "Attempt payout"}
          </Button>
        )}
      </div>
      {!archived && issuer && open && record === zeroHash && (
        <div className="grid gap-3 md:grid-cols-3 md:items-end">
          <label className="grid gap-1 text-sm">
            Issuer sales statement · JSON
            <input
              type="file"
              accept=".json,application/json"
              disabled={disabled}
              onChange={(e) => {
                const file = e.target.files?.[0];
                setSource(undefined);
                if (file)
                  void run(async () => {
                    if (file.size > 2000000) throw new Error("Sales statement exceeds 2 MB.");
                    const parsed = statement(await file.text(), {
                      contract: SOTTO_ADDRESS,
                      programId: String(id),
                      buyer,
                    });
                    setSource(parsed);
                  });
              }}
            />
            <span>Local import only. The net volume is encrypted, the reference becomes public.</span>
          </label>
          <p className="break-all text-sm">
            {source
              ? source.count + " entries · " + usd(units(amount)) + " net · " + ref
              : "Choose a trusted export with sales and returns."}
          </p>
          <Button
            disabled={disabled || !/^0x[0-9a-fA-F]{64}$/.test(ref) || ref === zeroHash}
            onClick={() =>
              void run(async () => {
                const cents = units(amount);
                if (cents > maxVolume) throw new Error("Maximum $100B.");
                const encrypted = await encryptUint64s(
                  getSdk(walletClient!),
                  [cents],
                  SOTTO_ADDRESS,
                  address!,
                );
                await send("certify", [id, buyer, ref, encrypted.handles[0], encrypted.proof]);
              })
            }
          >
            Seal and certify
          </Button>
        </div>
      )}
      {mine && open && !computed && record !== zeroHash && (
        <>
          <p className="break-all">
            Match this issuer reference against your sales statement before accepting. {record}
          </p>
          <Button disabled={disabled} onClick={() => void run(() => send("acceptRecord", [id, record]))}>
            Accept this record
          </Button>
        </>
      )}
      {mine && computed && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={disabled}
              onClick={() =>
                void run(async () => {
                  setResult("");
                  const sdk = getSdk(walletClient!);
                  const entitlement = await decryptOne(sdk, rebate, SOTTO_ADDRESS);
                  const due = archived ? undefined : await decryptOne(sdk, outstanding, SOTTO_ADDRESS);
                  const balance = await decryptBalance(sdk, buyer, asset);
                  setResult(
                    "Earned " +
                      usd(entitlement) +
                      (due === undefined
                        ? ""
                        : " · Received " + usd(entitlement - due) + " · Outstanding " + usd(due)) +
                      " · Wallet " +
                      usd(balance) +
                      " mock cUSD",
                  );
                })
              }
            >
              Check my rebate and balance
            </Button>
            {result && (
              <>
                <span className="data">{result}</span>
                <Button variant="ghost" onClick={() => setResult("")}>
                  Hide
                </Button>
              </>
            )}
          </div>
          {!archived && (
            <details>
              <summary>Auditor disclosure</summary>
              <div className="mt-3 grid gap-3">
                <Field
                  label="Auditor wallet"
                  value={auditor}
                  onChange={(e) => {
                    setAuditor(e.target.value.trim());
                    setConsent(false);
                  }}
                />
                <label>
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I
                  understand this permanently shares the rebate. Removing the 30-day app listing cannot revoke
                  decryption.
                </label>
                <Button
                  disabled={disabled || !consent || !valid(auditor)}
                  onClick={() =>
                    void run(async () => {
                      await send("grantAuditor", [
                        id,
                        buyer,
                        auditor,
                        (await publicClient.getBlock()).timestamp + 2592000n,
                      ]);
                      setConsent(false);
                    })
                  }
                >
                  Share permanently
                </Button>
                <Button
                  variant="ghost"
                  disabled={disabled || !valid(auditor)}
                  onClick={() => void run(() => send("revokeAuditor", [id, buyer, auditor]))}
                >
                  Remove app listing
                </Button>
              </div>
            </details>
          )}
        </>
      )}
    </article>
  );
}
