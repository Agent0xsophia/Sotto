import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Address } from "viem";
import { getAddress, isAddress } from "viem";
import {
  CONTRACT,
  programCount,
  listing,
  snapshot,
  readProgram,
  recentGrants,
  GRANT_WINDOW_BLOCKS,
} from "./chain.ts";
import { buildReport, reportCsv } from "./report.ts";

const ORIGINS = (process.env.CORS_ORIGIN ?? "*").split(",").map((s) => s.trim());

export const app = new Hono();

app.use("*", cors({ origin: ORIGINS.includes("*") ? "*" : ORIGINS, allowMethods: ["GET", "OPTIONS"] }));

const json = (v: unknown, status = 200) =>
  new Response(
    JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x), 2),
    {
      status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=10" },
    },
  );

const bad = (msg: string) => json({ error: msg }, 400);
const notFound = (msg: string) => json({ error: msg }, 404);

const parseId = (s: string | undefined): number | null => (s && /^\d{1,9}$/.test(s) ? Number(s) : null);
const addr = (s: string | undefined): Address | null => (s && isAddress(s) ? getAddress(s) : null);

app.get("/api/health", async (c) =>
  json({
    ok: true,
    chain: "BNB Smart Chain testnet (97)",
    contract: CONTRACT,
    time: new Date().toISOString(),
  }),
);

app.get("/api/programmes", async (c) => {
  const offset = parseId(c.req.query("offset") ?? "0");
  const limit = parseId(c.req.query("limit") ?? "10");
  if (offset === null || !limit || limit > 25) return bad("Use a numeric offset and limit of 1 to 25");
  const count = await programCount();
  const programmes = await Promise.all(
    Array.from({ length: Math.max(0, Math.min(count - offset, limit)) }, (_, i) =>
      readProgram(BigInt(count - offset - i - 1)),
    ),
  );
  return json({ contract: CONTRACT, count, offset, limit, programmes });
});

for (const suffix of ["", "/report.json", "/report.csv"]) {
  app.get("/api/programmes/:id" + suffix, async (c) => {
    const id = parseId(c.req.param("id"));
    if (id === null) return bad("Invalid programme");
    const state = await snapshot(id);
    if (!state) return notFound("No such programme");
    const { p, rows, now, metadata } = state;
    if (!suffix)
      return json({ ...p, ...metadata, buyers: rows, history: "Use /grants for partial event history" });
    const report = buildReport(id, p, rows, now, metadata);
    if (suffix.endsWith("json")) return json(report);
    return new Response(reportCsv(report), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=sotto-" + id + ".csv",
      },
    });
  });
}

app.get("/api/programmes/:id/grants", async (c) => {
  const id = parseId(c.req.param("id"));
  if (id === null) return bad("Invalid programme");
  if (id >= (await programCount())) return notFound("No such programme");
  return json({
    partial: true,
    windowBlocks: GRANT_WINDOW_BLOCKS,
    grants: (await recentGrants()).filter((g) => g.programId === id),
  });
});
app.get("/api/programmes/:id/grant/:buyer/:auditor", async (c) => {
  const id = parseId(c.req.param("id")),
    buyer = addr(c.req.param("buyer")),
    auditor = addr(c.req.param("auditor"));
  if (id === null || !buyer || !auditor) return bad("Invalid grant parameters");
  if (id >= (await programCount())) return notFound("No such programme");
  const entry = await listing(BigInt(id), buyer, auditor);
  return c.json({ id, buyer, auditor, ...entry, validUntil: String(entry.validUntil) }, 200, {
    "Cache-Control": "no-store",
  });
});

app.get("/api", (c) =>
  json({
    name: "Sotto API",
    description:
      "Read-only access to Sotto programmes on BNB Smart Chain testnet. Encryption and decryption happen in the browser with the Zama SDK; this API never holds keys and never sees plaintext.",
    routes: [
      "GET /api/health",
      "GET /api/programmes",
      "GET /api/programmes/:id",
      "GET /api/programmes/:id/grants",
      "GET /api/programmes/:id/grant/:buyer/:auditor",
      "GET /api/programmes/:id/report.json",
      "GET /api/programmes/:id/report.csv",
    ],
  }),
);

app.notFound(() => notFound("no such route"));
app.onError(() => json({ error: "Unable to read chain state. Retry shortly." }, 503));
