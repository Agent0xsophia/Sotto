import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Lock, Eye, ShieldCheck } from "lucide-react";
import { Button, Cipher, Step } from "../components/ui";
import { Wordmark } from "../components/TopBar";
import { useWallet } from "../lib/wallet";

const whoSees = [
  { what: "Tier rates and thresholds", s: "own programme", a: "no", b: "no", p: "no" },
  { what: "A buyer’s volume", s: "no", a: "only as a rebate", b: "no", p: "no" },
  { what: "A buyer’s rebate", s: "no", a: "yes, theirs", b: "no", p: "no" },
  { what: "Programme total", s: "after close", a: "after close", b: "after close", p: "after close" },
];

export default function Landing() {
  const { connect, address } = useWallet();
  return (
    <div className="min-h-screen">
      <header className="container flex h-14 items-center justify-between">
        <Wordmark />
        <div className="flex items-center gap-3">
          <Link to="/programs" className="text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]">
            Programs
          </Link>
          {address ? (
            <Link to="/create">
              <Button>Create a program</Button>
            </Link>
          ) : (
            <Button onClick={() => void connect()}>Connect wallet</Button>
          )}
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="container grid gap-10 pb-16 pt-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:pt-16">
          <div>
            <h1 className="text-[clamp(2.5rem,5vw,4rem)] leading-[1.05] tracking-[-0.02em]">
              Rebates without leaked numbers.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-[var(--ink-soft)]">
              Buyers prove their volume without revealing it. Only the programme total goes public.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {address ? (
                <Link to="/create">
                  <Button className="h-11 px-5">Create a program</Button>
                </Link>
              ) : (
                <Button className="h-11 px-5" onClick={() => void connect()}>
                  Connect wallet
                </Button>
              )}
              <Link to="/programs">
                <Button variant="ghost" className="h-11 px-5">
                  See live programs <ArrowRight size={16} aria-hidden />
                </Button>
              </Link>
            </div>
          </div>

          {/* Signature: the encrypted ledger */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1 }}
            className="rounded-[var(--radius-lg)] border border-[var(--ink)]/10 bg-[var(--paper)] p-5 shadow-[var(--shadow-hair)]"
            aria-label="Example of what a public viewer sees"
          >
            <div className="mb-4 flex items-center justify-between text-sm">
              <span className="font-semibold">Programme #0</span>
              <span className="text-[var(--muted)]">what the public sees</span>
            </div>
            <ul className="divide-y divide-[var(--line)] text-sm">
              {["Buyer A", "Buyer B", "Buyer C"].map((b) => (
                <li key={b} className="flex items-center justify-between py-2.5">
                  <span>{b}</span>
                  <span className="flex gap-2">
                    <Cipher label="volume" />
                    <Cipher label="rebate" />
                  </span>
                </li>
              ))}
              <li className="flex items-center justify-between py-2.5 font-medium">
                <span>Total owed</span>
                <span className="data">$410,000.00</span>
              </li>
            </ul>
            <p className="mt-3 text-xs text-[var(--muted)]">Values shown from a real BNB testnet run (18 Dec 2026).</p>
          </motion.div>
        </section>

        {/* Problem */}
        <section className="border-y border-[var(--line)] bg-[var(--yellow-soft)]/40">
          <div className="container grid gap-8 py-14 md:grid-cols-2">
            <h2 className="text-3xl leading-tight">A rebate programme leaks on both sides.</h2>
            <div className="grid gap-5 text-[var(--ink-soft)]">
              <p>
                <Eye size={18} className="mr-2 inline text-[var(--ink)]" aria-hidden />
                Publish tiers and every buyer knows your pricing floor. Ask buyers for volumes and you expose their
                spend, and their rivals’.
              </p>
              <p>
                <Lock size={18} className="mr-2 inline text-[var(--ink)]" aria-hidden />
                Sotto keeps every tier, volume and rebate encrypted, even while the rebate is computed.
              </p>
            </div>
          </div>
        </section>

        {/* How */}
        <section className="container py-16">
          <h2 className="mb-10 text-3xl">Three steps, sealed end to end.</h2>
          <div className="grid gap-8 md:grid-cols-3">
            <Step n={1} title="The supplier seals the tiers">
              Rates and thresholds are encrypted in the browser before they reach the chain.
            </Step>
            <Step n={2} title="Each buyer seals its volume">
              The contract computes the rebate on ciphertext. Only the buyer can decrypt its own number.
            </Step>
            <Step n={3} title="The total is revealed">
              After the deadline anyone can open the programme total, with a cryptographic proof.
            </Step>
          </div>
        </section>

        {/* Who sees what */}
        <section className="border-y border-[var(--line)] bg-[var(--paper)]">
          <div className="container py-14">
            <h2 className="mb-6 text-3xl">Who can see what</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--line-strong)] text-[var(--muted)]">
                    <th className="py-2 pr-4 font-normal">Data</th>
                    <th className="py-2 pr-4 font-normal">Supplier</th>
                    <th className="py-2 pr-4 font-normal">Buyer A</th>
                    <th className="py-2 pr-4 font-normal">Buyer B</th>
                    <th className="py-2 font-normal">Public</th>
                  </tr>
                </thead>
                <tbody>
                  {whoSees.map((r) => (
                    <tr key={r.what} className="border-b border-[var(--line)]">
                      <td className="py-2.5 pr-4 font-medium">{r.what}</td>
                      <td className="py-2.5 pr-4">{r.s}</td>
                      <td className="py-2.5 pr-4">{r.a}</td>
                      <td className="py-2.5 pr-4">{r.b}</td>
                      <td className="py-2.5">{r.p}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 max-w-3xl text-sm text-[var(--muted)]">
              An auditor can be granted access to one buyer’s rebate by that buyer, with an expiry set on-chain. Grant
              expiry is enforced by the Sotto app, since FHE permissions cannot be time-boxed on-chain.
            </p>
          </div>
        </section>

        {/* Sponsor */}
        <section className="bg-[var(--dark)] text-[var(--bg)]">
          <div className="container grid gap-8 py-16 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-end">
            <div>
              <h2 className="text-3xl !text-[var(--bg)]">Confidentiality by Zama FHE. Settled on BNB Chain.</h2>
              <p className="mt-4 max-w-xl text-[var(--on-dark-mute)]">
                Built with the Zama Protocol on BNB Smart Chain testnet: fully homomorphic encryption, encrypted end to
                end, verifiable on-chain.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a href="https://docs.zama.org" target="_blank" rel="noreferrer">
                <Button>Zama docs</Button>
              </a>
              <Link to="/evidence">
                <Button variant="ghost" className="!border-[var(--line-dark)] !text-[var(--bg)]">
                  <ShieldCheck size={16} aria-hidden /> See the evidence
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="container flex flex-col gap-2 py-8 text-sm text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between">
        <span>Sotto, confidential volume rebates. Powered by Zama FHE on BNB Smart Chain.</span>
        <span className="data">testnet</span>
      </footer>
    </div>
  );
}
