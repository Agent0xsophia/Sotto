// Vercel Node function entry: Web-standard fetch handler.
import { app } from "./src/app.ts";

export default { fetch: app.fetch };
