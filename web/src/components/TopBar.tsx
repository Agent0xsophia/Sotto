import { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import { LogOut, X } from "lucide-react";
import { useWallet } from "../lib/wallet";
import { shortAddr } from "../lib/chain";
import { Button } from "./ui";

const links = [
  { to: "/programs", label: "Programs" },
  { to: "/create", label: "New program" },
  { to: "/playground", label: "Playground" },
  { to: "/sandbox", label: "Sandbox" },
  { to: "/auditor", label: "Auditor" },
  { to: "/attack", label: "Attack lab" },
  { to: "/evidence", label: "Evidence" },
];

export function Wordmark() {
  return (
    <Link
      to="/"
      className="flex items-baseline gap-0.5 text-xl font-bold text-[var(--ink)] transition-opacity active:opacity-70"
    >
      Sotto
      <span
        className="h-2 w-2 translate-y-0.5 rounded-full bg-[var(--yellow)] ring-1 ring-[var(--ink)]"
        aria-hidden
      />
    </Link>
  );
}

export function WalletButton() {
  const { address, connect, disconnect, connecting, hasProvider, error, clearError } = useWallet();
  const [copied, setCopied] = useState("");
  const [help, setHelp] = useState(false);
  if (address) {
    return (
      <div className="flex items-center gap-2">
        <span
          title={address}
          aria-label={"Connected wallet " + address}
          className="data rounded-full border border-[var(--line-strong)] bg-[var(--paper)] px-3 py-1 text-[var(--ink-soft)] inline"
        >
          {shortAddr(address)}
        </span>
        <button
          onClick={disconnect}
          className="rounded-full p-3 text-[var(--muted)] hover:text-[var(--ink)] active:bg-[var(--line)]"
          title="Disconnect from Sotto in this tab"
          aria-label="Disconnect wallet"
        >
          <LogOut size={16} />
        </button>
      </div>
    );
  }
  if (!hasProvider) {
    return (
      <>
        <Button
          onClick={() => {
            setCopied("");
            setHelp(true);
          }}
        >
          Connect wallet
        </Button>
        {help && (
          <div
            className="fixed inset-0 z-40 grid place-items-center bg-[var(--ink)]/30 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="No wallet detected"
            onClick={() => setHelp(false)}
          >
            <div
              className="max-h-[85dvh] overflow-y-auto text-[var(--ink)] w-full max-w-sm rounded-[var(--radius)] border border-[var(--line-strong)] bg-[var(--paper)] p-5 shadow-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-2 flex items-start justify-between gap-4">
                <h2 className="text-lg font-semibold text-[var(--ink)]">No wallet found in this browser</h2>
                <button
                  onClick={() => setHelp(false)}
                  className="rounded-full p-3 text-[var(--muted)] hover:text-[var(--ink)]"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="mb-3 text-sm text-[var(--ink-soft)]">
                Sotto uses a browser wallet that supports BNB Smart Chain. Install one, or on a phone open
                this site inside the wallet app&apos;s own browser.
              </p>
              <ul className="mb-1 space-y-1.5 text-sm text-[var(--ink)]">
                <li>
                  <a
                    className="underline"
                    href="https://metamask.io/download/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    MetaMask
                  </a>
                </li>
                <li>
                  <a className="underline" href="https://rabby.io/" target="_blank" rel="noreferrer">
                    Rabby
                  </a>
                </li>
              </ul>
              <p className="mt-3 text-xs text-[var(--muted)]">
                Use BSC testnet (97). You need tBNB for gas. Never share your seed phrase.
              </p>
              <button
                type="button"
                className="mt-3 w-full rounded-md bg-[var(--yellow)] px-4 py-3 font-medium text-[var(--ink)]"
                onClick={async () => {
                  try {
                    const url = new URL(window.location.pathname, window.location.origin);
                    const sample = new URLSearchParams(window.location.search).get("sample");
                    if (url.pathname === "/playground" && sample && /^[123]$/.test(sample))
                      url.searchParams.set("sample", sample);
                    await navigator.clipboard.writeText(url.href);
                    setCopied("Link copied. Paste it into your wallet browser.");
                  } catch {
                    setCopied("Copy the page address from your browser instead.");
                  }
                }}
              >
                Copy link for wallet browser
              </button>
              <p className="mt-2 text-sm" role="status">
                {copied}
              </p>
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
    <div
      role="alert"
      className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--line-strong)] bg-[var(--paper)] p-3 text-sm text-[var(--ink)] shadow-lg"
    >
      <span className="flex-1">{message}</span>
      <button
        onClick={onClose}
        className="rounded-full p-1 text-[var(--muted)] hover:text-[var(--ink)]"
        aria-label="Dismiss"
      >
        <X size={14} />
      </button>
    </div>
  );
}

export function TopBar() {
  return (
    <header className="md:sticky md:top-0 z-20 border-b border-[var(--line)] bg-[var(--bg)]">
      <div className="container flex h-14 items-center justify-between gap-6">
        <div className="flex items-center gap-8">
          <Wordmark />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  `rounded-[var(--radius-sm)] px-3 py-1.5 text-sm transition-colors duration-[var(--dur-micro)] ${
                    isActive
                      ? "bg-[var(--yellow-soft)] text-[var(--ink)] font-medium"
                      : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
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
      <nav
        className="container grid grid-cols-3 gap-1 pb-2 sm:grid-cols-4 lg:hidden"
        aria-label="Main mobile"
      >
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            className={({ isActive }) =>
              `whitespace-nowrap rounded-[var(--radius-sm)] px-1 py-1.5 text-sm ${isActive ? "bg-[var(--yellow-soft)] font-medium" : "text-[var(--ink-soft)]"}`
            }
          >
            {l.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
