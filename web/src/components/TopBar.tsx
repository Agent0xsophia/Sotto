import { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import { LogOut, X } from "lucide-react";
import { useWallet } from "../lib/wallet";
import { shortAddr } from "../lib/chain";
import { Button } from "./ui";

const links = [
  { to: "/programs", label: "Programs" },
  { to: "/create", label: "New program" },
  { to: "/sandbox", label: "Sandbox" },
  { to: "/auditor", label: "Auditor" },
  { to: "/attack", label: "Attack lab" },
  { to: "/evidence", label: "Evidence" },
];

export function Wordmark() {
  return (
    <Link to="/" className="flex items-baseline gap-0.5 text-xl font-bold text-[var(--ink)] transition-opacity active:opacity-70">
      Sotto<span className="h-2 w-2 translate-y-0.5 rounded-full bg-[var(--yellow)] ring-1 ring-[var(--ink)]" aria-hidden />
    </Link>
  );
}

export function WalletButton() {
  const { address, connect, disconnect, connecting, hasProvider, error, clearError } = useWallet();
  const [help, setHelp] = useState(false);
  if (address) {
    return (
      <div className="flex items-center gap-2">
        <span className="data hidden rounded-full border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-1 text-[var(--ink-soft)] sm:inline">
          {shortAddr(address)}
        </span>
        <button onClick={disconnect} className="rounded-full p-2 text-[var(--muted)] hover:text-[var(--ink)] active:bg-[var(--line)]" aria-label="Disconnect wallet">
          <LogOut size={16} />
        </button>
      </div>
    );
  }
  if (!hasProvider) {
    return (
      <>
        <Button onClick={() => setHelp(true)}>Connect wallet</Button>
        {help && (
          <div className="fixed inset-0 z-40 grid place-items-center bg-[var(--ink)]/30 p-4" role="dialog" aria-modal="true" aria-label="No wallet detected" onClick={() => setHelp(false)}>
            <div className="w-full max-w-sm rounded-[var(--radius)] border border-[var(--line-strong)] bg-[var(--paper)] p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
              <div className="mb-2 flex items-start justify-between gap-4">
                <h2 className="text-lg font-semibold text-[var(--ink)]">No wallet found in this browser</h2>
                <button onClick={() => setHelp(false)} className="rounded-full p-1 text-[var(--muted)] hover:text-[var(--ink)]" aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <p className="mb-3 text-sm text-[var(--ink-soft)]">
                Sotto uses a browser wallet that supports BNB Smart Chain. Install one, or on a phone open this site inside the wallet app&apos;s own browser.
              </p>
              <ul className="mb-1 space-y-1.5 text-sm">
                <li><a className="underline" href="https://metamask.io/download/" target="_blank" rel="noreferrer">MetaMask</a></li>
                <li><a className="underline" href="https://rabby.io/" target="_blank" rel="noreferrer">Rabby</a></li>
                <li>Brave Browser, Trust Wallet and OKX Wallet also work.</li>
              </ul>
              <p className="mt-3 text-xs text-[var(--muted)]">Testnet only. You need tBNB from a faucet for gas.</p>
            </div>
          </div>
        )}
        {error && <ErrorToast message={error} onClose={clearError} />}
      </>
    );
  }
  return (
    <>
      <Button onClick={() => void connect()} loading={connecting}>
        Connect wallet
      </Button>
      {error && <ErrorToast message={error} onClose={clearError} />}
    </>
  );
}

function ErrorToast({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div role="alert" className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--line-strong)] bg-[var(--paper)] p-3 text-sm text-[var(--ink)] shadow-lg">
      <span className="flex-1">{message}</span>
      <button onClick={onClose} className="rounded-full p-1 text-[var(--muted)] hover:text-[var(--ink)]" aria-label="Dismiss">
        <X size={14} />
      </button>
    </div>
  );
}

export function TopBar() {
  return (
    <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[var(--bg)]/95 backdrop-blur">
      <div className="container flex h-14 items-center justify-between gap-6">
        <div className="flex items-center gap-8">
          <Wordmark />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  `rounded-[var(--radius-sm)] px-3 py-1.5 text-sm transition-colors duration-[var(--dur-micro)] ${
                    isActive ? "bg-[var(--yellow-soft)] text-[var(--ink)] font-medium" : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <WalletButton />
      </div>
      <nav className="container flex gap-1 overflow-x-auto pb-2 md:hidden" aria-label="Main mobile">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} className={({ isActive }) => `whitespace-nowrap rounded-[var(--radius-sm)] px-3 py-1.5 text-sm ${isActive ? "bg-[var(--yellow-soft)] font-medium" : "text-[var(--ink-soft)]"}`}>
            {l.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
