// Print the stable production domains of the Sotto Vercel projects.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const auth = JSON.parse(readFileSync(join(process.env.APPDATA, "com.vercel.cli", "Data", "auth.json"), "utf8"));
const h = { Authorization: `Bearer ${auth.token}` };

const IDS = { "sotto-api": "prj_wo8oOmqSRpmUmcxNaMvysOUye82G", "sotto-web": "prj_pIF9oUpkbWWU33vThV43VZA2AI88" };
for (const [name, id] of Object.entries(IDS)) {
  const r = await fetch(`https://api.vercel.com/v9/projects/${id}/domains`, { headers: h });
  const j = await r.json();
  console.log(name, r.status, (j.domains ?? []).map((d) => `${d.name}${d.productionBranch ? " (prod)" : ""}`).join(", ") || JSON.stringify(j));
}
