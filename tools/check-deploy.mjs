// Smoke test the deployed Sotto site and API. Usage: node tools/check-deploy.mjs <web-url> <api-url>
const [web, api] = process.argv.slice(2);
if (!web || !api) {
  console.error("usage: node tools/check-deploy.mjs <web-url> <api-url>");
  process.exit(1);
}
const bust = () => `?x=${Date.now()}`;

for (const p of ["/", "/programs", "/evidence", "/sandbox", "/attack"]) {
  const r = await fetch(web + p + bust());
  if (!r.ok) throw new Error(p + " returned " + r.status);
  const b = await r.text();
  const assets = [...b.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  console.log(
    "web",
    p,
    r.status,
    r.headers.get("content-type"),
    b.length,
    "bytes",
    assets.join(" ") || "(no js)",
  );
  if (p === "/") {
    for (const a of assets) {
      const js = await (await fetch(web + a + bust())).text();
      const m = js.match(/https:\/\/[a-z0-9-]+\.vercel\.app/);
      console.log("  bundle has api url:", m ? m[0] : "none");
    }
  }
}
for (const p of [
  "/api/health",
  "/api/programmes",
  "/api/programmes/0/report.json",
  "/api/programmes/0/report.csv",
]) {
  const t = Date.now();
  const r = await fetch(api + p + bust());
  if (!r.ok) throw new Error(p + " returned " + r.status);
  const b = await r.text();
  console.log(
    "api",
    p,
    r.status,
    `${Date.now() - t}ms`,
    r.headers.get("content-type"),
    b.slice(0, 90).replace(/\s+/g, " "),
  );
}
