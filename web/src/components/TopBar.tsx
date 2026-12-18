import { NavLink, Link } from "react-router-dom";
import { LogOut } from "lucide-react";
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
  const { address, connect, disconnect, connecting } = useWallet();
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
  return (
    <Button onClick={() => void connect()} loading={connecting}>
      Connect wallet
    </Button>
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
