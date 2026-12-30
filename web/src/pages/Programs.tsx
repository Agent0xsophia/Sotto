import { useState } from "react";
import { Link } from "react-router-dom";
import { useAllPrograms, programState, timeLeft } from "../lib/programs";
import { usd, shortAddr } from "../lib/chain";
import { useWallet } from "../lib/wallet";
import { Button, Empty, ErrorBox, Panel, Skeleton, Status } from "../components/ui";

export default function Programs() {
  const [page, setPage] = useState(0);
  const { data, isPending, isError, error, refetch } = useAllPrograms(page);
  const { address } = useWallet();
  return (
    <div className="container max-w-[1000px] py-10">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">Programs</h1>
          <p className="mt-1 text-[var(--ink-soft)]">
            Every programme on the Sotto contract. Volumes and rebates stay encrypted.
          </p>
        </div>
        <Link to="/create">
          <Button>New program</Button>
        </Link>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link className="mr-auto underline" to="/programs/0">
          Featured run · $410,000 in rebates
        </Link>
        <Button variant="ghost" disabled={!page} onClick={() => setPage(page - 1)}>
          Newer
        </Button>
        <Button variant="ghost" disabled={data?.length !== 10} onClick={() => setPage(page + 1)}>
          Older
        </Button>
      </div>
      <Panel>
        {isPending && <Skeleton rows={4} />}
        {isError && <ErrorBox message={String(error)} retry={() => void refetch()} />}
        {data && data.length === 0 && (
          <Empty
            title="No programmes yet"
            body="Create the first one: seal your tiers and invite buyers by address."
            action={
              <Link to="/create">
                <Button>Create a program</Button>
              </Link>
            }
          />
        )}
        {data && data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line-strong)] text-[var(--muted)]">
                  <th className="py-2 pr-4 font-normal">#</th>
                  <th className="py-2 pr-4 font-normal">Supplier</th>
                  <th className="py-2 pr-4 font-normal">Tiers</th>
                  <th className="py-2 pr-4 font-normal">Buyers</th>
                  <th className="py-2 pr-4 font-normal">Status</th>
                  <th className="py-2 pr-4 font-normal">Closes in</th>
                  <th className="py-2 text-right font-normal">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.map((p) => {
                  if ("unavailable" in p)
                    return (
                      <tr key={String(p.unavailable)}>
                        <td colSpan={7}>
                          Programme #{String(p.unavailable)} unavailable.{" "}
                          <button className="underline" onClick={() => void refetch()}>
                            Retry
                          </button>
                        </td>
                      </tr>
                    );
                  const st = programState(p);
                  const mine = address && p.supplier.toLowerCase() === address.toLowerCase();
                  return (
                    <tr
                      key={p.id.toString()}
                      className="border-b border-[var(--line)] hover:bg-[var(--yellow-soft)]/40"
                    >
                      <td className="py-3 pr-4">
                        <Link
                          to={`/programs/${p.id}`}
                          className="font-medium underline-offset-2 hover:underline"
                        >
                          {p.id.toString()}
                        </Link>
                        {mine && <span className="ml-2 text-xs text-[var(--muted)]">yours</span>}
                      </td>
                      <td className="data py-3 pr-4">{shortAddr(p.supplier)}</td>
                      <td className="data py-3 pr-4">{p.tierCount}</td>
                      <td className="data py-3 pr-4">{p.buyerCount.toString()}</td>
                      <td className="py-3 pr-4">
                        <Status tone={st.tone}>{p.finalized && !p.revealed ? "Finalized" : st.label}</Status>
                      </td>
                      <td className="data py-3 pr-4">{timeLeft(p.deadline)}</td>
                      <td className="data py-3 text-right">{p.revealed ? usd(p.revealedTotal) : "sealed"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
