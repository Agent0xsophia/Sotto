import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Address } from "viem";
import { getAddress, isAddress } from "viem";
import { CONTRACT, programCount, readBuyer, readBuyers, readGrantActive, readProgram, recentGrants } from "./chain.ts";
import { buildReport, reportCsv } from "./report.ts";

const ORIGINS = (process.env.CORS_ORIGIN ?? "*").split(",").map((s) => s.trim());

export const app = new Hono();

app.use("*", cors({ origin: ORIGINS.includes("*") ? "*" : ORIGINS, allowMethods: ["GET", "OPTIONS"] }));

const json = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x), 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=10" },
  });

const bad = (msg: string) => json({ error: msg }, 400);
const notFound = (msg: string) => json({ error: msg }, 404);

const parseId = (s: string | undefined): number | null => (s && /^\d{1,9}$/.test(s) ? Number(s) : null);
const addr = (s: string | undefined): Address | null => (s && isAddress(s) ? getAddress(s) : null);

app.get("/api/health", async (c) =>
  json({ ok: true, chain: "BNB Smart Chain testnet (97)", contract: CONTRACT, time: new Date().toISOString() }),
);

app.get("/api/programmes", async () =>
  json({
    contract: CONTRACT,
    programmes: await Promise.all(Array.from({ length: await programCount() }, (_, i) => readProgram(BigInt(i)))),
  }),
);

app.get("/api/programmes/:id", async (c) => {
  const id = parseId(c.req.param("id"));
  if (id === null) return bad("programme id must be a number");
  const [p, buyers, grants] = await Promise.all([readProgram(BigInt(id)), readBuyers(BigInt(id)), recentGrants()]);
  if (p.supplier === "0x0000000000000000000000000000000000000000") return notFound("no such programme");
  const rows = await Promise.all(buyers.map((b) => readBuyer(BigInt(id), b)));
  return json({
    ...p,
    buyers: buyers.map((b, i) => ({ buyer: b, ...rows[i] })),
    grants: grants.filter((g) => g.programId === id).map((g) => ({ buyer: g.buyer, auditor: g.auditor, validUntil: g.validUntil, revoked: g.revoked })),
    leakNote: "Wallet addresses, timing, buyer count and the final total are public by design. Volumes, tiers and per-buyer rebates are not.",
  });
});

app.get("/api/programmes/:id/report.json", async (c) => {
  const id = parseId(c.req.param("id"));
  if (id === null) return bad("programme id must be a number");
  const [p, buyers] = await Promise.all([readProgram(BigInt(id)), readBuyers(BigInt(id))]);
  const rows = await Promise.all(buyers.map(async (b) => ({ buyer: b, ...(await readBuyer(BigInt(id), b)) })));
  return json(buildReport(id, p, rows));
});

app.get("/api/programmes/:id/report.csv", async (c) => {
  const id = parseId(c.req.param("id"));
  if (id === null) return bad("programme id must be a number");
  const [p, buyers] = await Promise.all([readProgram(BigInt(id)), readBuyers(BigInt(id))]);
  const rows = await Promise.all(buyers.map(async (b) => ({ buyer: b, ...(await readBuyer(BigInt(id), b)) })));
  return new Response(reportCsv(buildReport(id, p, rows)), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="sotto-programme-${id}.csv"` },
  });
});

app.get("/api/programmes/:id/grants", async (c) => {
  const id = parseId(c.req.param("id"));
  if (id === null) return bad("programme id must be a number");
  return json({ grants: (await recentGrants()).filter((g) => g.programId === id) });
});

/** The API-side check the app relies on before serving any decryption to an auditor. */
app.get("/api/programmes/:id/grant/:buyer/:auditor", async (c) => {
  const id = parseId(c.req.param("id"));
  const buyer = addr(c.req.param("buyer"));
  const auditor = addr(c.req.param("auditor"));
  if (id === null || !buyer || !auditor) return bad("programme id, buyer and auditor are required");
  const [active, grants] = await Promise.all([readGrantActive(BigInt(id), buyer, auditor), recentGrants()]);
  const g = grants.find((x) => x.programId === id && x.buyer.toLowerCase() === buyer.toLowerCase() && x.auditor.toLowerCase() === auditor.toLowerCase());
  return json({ programId: id, buyer, auditor, active, validUntil: g?.validUntil ?? null, revoked: g?.revoked ?? null });
});

app.get("/api", (c) =>
  json({
    name: "Sotto API",
    description: "Read-only access to Sotto programmes on BNB Smart Chain testnet. Encryption and decryption happen in the browser with the Zama SDK; this API never holds keys and never sees plaintext.",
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
app.onError((err, c) => json({ error: err.message.slice(0, 200) }, 500));
