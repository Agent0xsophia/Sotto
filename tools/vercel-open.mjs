// User-approved: turn off Vercel Authentication and password protection for exactly
// the two Sotto projects below. Nothing else in the Vercel account is touched.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const TARGETS = [
  "prj_wo8oOmqSRpmUmcxNaMvysOUye82G", // sotto-api
];
const NAMES = ["sotto-api", "sotto-web"];

const authPath = join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "com.vercel.cli", "Data", "auth.json");
const { token } = JSON.parse(readFileSync(authPath, "utf8"));
const h = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

// Find the team that owns the known project, if any.
let teamQs = [""];
const teams = await (await fetch("https://api.vercel.com/v2/teams", { headers: h })).json();
for (const t of teams.teams ?? []) teamQs.push(`?teamId=${t.id}`);

const found = [];
for (const q of teamQs) {
  for (const id of TARGETS) {
    const r = await fetch(`https://api.vercel.com/v9/projects/${id}${q}`, { headers: h });
    if (r.ok) found.push({ id, q, name: (await r.json()).name });
  }
  const list = await (await fetch(`https://api.vercel.com/v9/projects${q}`, { headers: h })).json();
  for (const p of list.projects ?? []) {
    if (NAMES.includes(p.name) && !found.some((f) => f.id === p.id)) found.push({ id: p.id, q, name: p.name });
  }
}

for (const { id, q, name } of found) {
  const r = await fetch(`https://api.vercel.com/v9/projects/${id}${q}`, {
    method: "PATCH",
    headers: h,
    body: JSON.stringify({ ssoProtection: null, passwordProtection: null }),
  });
  const out = await r.json();
  console.log(name, id, r.status, "sso:", JSON.stringify(out.ssoProtection ?? null), "pwd:", JSON.stringify(out.passwordProtection ?? null));
}
