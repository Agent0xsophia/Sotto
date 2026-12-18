// Vercel Node function entry: Web-standard fetch handler, all paths.
import { app } from "../src/app.ts";

export default { fetch: app.fetch };
