// Prepare the api/ folder for Vercel: a function entry at api/handler.ts (inside
// the api/ folder, which is where Vercel looks for functions) and a vercel.json
// that routes every path to it. Written with Node to avoid BOM.
import { writeFileSync, readFileSync, rmSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const apiDir = join(dirname(fileURLToPath(import.meta.url)), "..", "api");
const fnDir = join(apiDir, "api");
if (!existsSync(fnDir)) mkdirSync(fnDir);
rmSync(join(apiDir, "handler.ts"), { force: true });

writeFileSync(
  join(fnDir, "handler.ts"),
  [
    "// Vercel Node function entry: Web-standard fetch handler, all paths.",
    'import { app } from "../src/app.ts";',
    "",
    "export default { fetch: app.fetch };",
    "",
  ].join("\n"),
);

writeFileSync(
  join(apiDir, "vercel.json"),
  JSON.stringify(
    {
      $schema: "https://openapi.vercel.sh/vercel.json",
      framework: null,
      installCommand: "npm install",
      functions: { "api/handler.ts": { maxDuration: 20, memory: 512 } },
      rewrites: [{ source: "/(.*)", destination: "/api/handler" }],
    },
    null,
    2,
  ) + "\n",
);

const pkgPath = join(apiDir, "package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
pkg.engines = { node: ">=20" };
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

console.log("api/ prepared for Vercel");
