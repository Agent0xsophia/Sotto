// Update NEXT.md and PROGRESS.md with the hosted deployment and the git identity fix.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = "https://sotto-web-eight.vercel.app";
const API = "https://sotto-api-ten.vercel.app";

let next = readFileSync(join(root, "NEXT.md"), "utf8");
next = next.replace(
  "1. Deploy `web/` and `api/` to Vercel (needs the owner's Vercel login; ask only for that). Set `VITE_API_URL`. Check API response time on Vercel for many buyers.",
  `1. Hosted on Vercel (done). Web ${WEB}, API ${API} (Vercel account wealthheritageenterprise-1736, projects sotto-web and sotto-api, deployment protection off for these two projects only). Vercel env \`VITE_API_URL\` is set for production. Redeploy with \`web/../.vercel-cli/node_modules/.bin/vercel.cmd deploy --prod --yes\` from \`web/\` or \`api/\`, then run \`node tools/vercel-open.mjs\` (turns protection off again for new deployments if Vercel re-applies it). Smoke test: \`node tools/check-deploy.mjs ${WEB} ${API}\`.`,
);
next +=
  "\n## Hosted state (18 Dec 2026)\n- Web " +
  WEB +
  ", API " +
  API +
  ". API health, programmes, report.json and report.csv return 200 in 0.3 to 0.9 s.\n" +
  "- Git identity fixed: all commits authored and committed by Agent0xsophia <370451651+Agent0xsophia@users.noreply.github.com> (repo recreated under Agent0xsophia after the old one was deleted). No Manus co-author trailers.\n" +
  "- The in-app browser has no wallet extension, so it shows the new \"No wallet found\" dialog. The real wallet flow must be tested in the owner's browser with MetaMask.\n" +
  "- The old C:\\Users\\user\\Downloads\\Rebaterail folder is gone (an empty locked 'contracts' subfolder may remain until restart).\n";
writeFileSync(join(root, "NEXT.md"), next);

let prog = readFileSync(join(root, "PROGRESS.md"), "utf8");
prog = prog.replace(
  "- Code pushed to https://github.com/Agent0xsophia/Sotto (public, branch `master`).",
  "- Code pushed to https://github.com/Agent0xsophia/Sotto (public, branch `master`), every commit authored by Agent0xsophia.\n" +
    `- Hosted: web ${WEB}, API ${API} (Vercel). API is read-only and returns live BSC testnet data.`,
);
prog = prog.replace(
  "1. Deploy `web/` and `api/` to Vercel (needs the owner's Vercel login), set `VITE_API_URL`, run the flow from the deployed site.\n2. Demo video script",
  "1. Drive the real browser wallet flow end to end from the deployed site (needs the owner's MetaMask).\n2. Demo video script",
);
writeFileSync(join(root, "PROGRESS.md"), prog);
console.log("notes updated");
