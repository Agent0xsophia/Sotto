import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger";
  loading?: boolean;
};

export function Button({
  variant = "primary",
  loading,
  children,
  className = "",
  disabled,
  ...rest
}: BtnProps) {
  const base =
    "inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[var(--radius-sm)] text-[15px] font-medium transition-colors duration-[var(--dur-micro)] disabled:opacity-50 disabled:cursor-not-allowed";
  const styles = {
    primary:
      "bg-[var(--yellow)] text-[var(--ink)] hover:bg-[var(--yellow-mid)] border border-[var(--ink)]/10",
    ghost: "bg-transparent text-[var(--ink)] border border-[var(--line-strong)] hover:border-[var(--ink)]",
    danger:
      "bg-transparent text-[var(--danger)] border border-[var(--danger)]/40 hover:border-[var(--danger)]",
  }[variant];
  return (
    <button className={`${base} ${styles} ${className}`} disabled={disabled || loading} {...rest}>
      {loading && <Loader2 size={16} className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5 text-sm text-[var(--ink-soft)]">
      <span>{label}</span>
      <input
        id={id}
        className="min-w-0 w-full h-10 rounded-[var(--radius-sm)] border border-[var(--line-strong)] bg-[var(--paper)] px-3 text-[15px] text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:border-[var(--ink)]"
        {...rest}
      />
      {hint && <span className="text-xs text-[var(--muted)]">{hint}</span>}
    </label>
  );
}

export function Panel({
  title,
  children,
  aside,
}: {
  title?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--paper)]">
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] px-5 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          {aside}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-9 animate-pulse rounded-[var(--radius-sm)] bg-[var(--line)]" />
      ))}
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 py-6">
      <Inbox size={28} className="text-[var(--muted)]" aria-hidden />
      <p className="font-semibold">{title}</p>
      <p className="max-w-md text-sm text-[var(--muted)]">{body}</p>
      {action}
    </div>
  );
}

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3 text-sm text-[var(--danger)]"
    >
      <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="flex-1">{message}</div>
      {retry && (
        <button className="underline underline-offset-2" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "ok"; children: ReactNode }) {
  const c =
    tone === "ok"
      ? "border-[var(--ok)]/40 bg-[var(--ok-soft)] text-[var(--ok)]"
      : "border-[var(--yellow)] bg-[var(--yellow-soft)] text-[var(--ink)]";
  return <div className={`rounded-[var(--radius-sm)] border p-3 text-sm ${c}`}>{children}</div>;
}

/** A ciphertext shown as an opaque pill. When `value` is set (owner decrypted it) it flips to the plaintext. */
export function Cipher({ value, label = "encrypted" }: { value?: bigint | string; label?: string }) {
  const reduce = useReducedMotion();
  if (value !== undefined) {
    return (
      <motion.span
        initial={reduce ? false : { opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="data inline-flex items-center rounded-full border border-[var(--ok)]/30 bg-[var(--ok-soft)] px-2.5 py-0.5 text-[var(--ok)]"
      >
        {typeof value === "bigint" ? "$" + (Number(value) / 100).toLocaleString("en-US") : value}
      </motion.span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line-strong)] bg-[var(--bg)] px-2.5 py-0.5 text-xs text-[var(--muted)]">
      <span aria-hidden className="font-[var(--font-data)] leading-none opacity-70">
        ▓▓▓
      </span>
      {label}
    </span>
  );
}

export function Status({ children, tone }: { children: ReactNode; tone: "open" | "closed" | "done" }) {
  const c = {
    open: "bg-[var(--yellow-soft)] text-[var(--ink)] border-[var(--yellow)]",
    closed: "bg-[var(--bg)] text-[var(--muted)] border-[var(--line-strong)]",
    done: "bg-[var(--ok-soft)] text-[var(--ok)] border-[var(--ok)]/30",
  }[tone];
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs ${c}`}>
      {children}
    </span>
  );
}

export function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-4">
      <span className="data flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-sm text-[var(--yellow)]">
        {n}
      </span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <div className="text-sm text-[var(--muted)]">{children}</div>
      </div>
    </div>
  );
}
