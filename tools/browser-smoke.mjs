// CI uses an isolated Playwright install and no wallet.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(new URL("../.ci-browser/package.json", import.meta.url))("playwright");
const browser = await chromium.launch();
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 840 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const [path, title] of [
      ["/", "Confidential rebates"],
      ["/create", "New rebate programme"],
      ["/attack", "Attack lab"],
      ["/auditor", "Auditor"],
      ["/evidence", "Evidence"],
      ["/sandbox", "Scenario sandbox"],
    ]) {
      await page.goto("http://localhost:4180" + path);
      await page
        .getByRole("heading", { name: new RegExp(title, "i") })
        .first()
        .waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, path);
    }
    await page.getByText("$410,000.00", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Try one buyer" }).click();
    await page.getByText("Withheld", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Try a shortfall" }).click();
    await page.getByRole("button", { name: "Replay with exact funding" }).click();
    await page.getByText("$0.00", { exact: true }).first().waitFor();
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
