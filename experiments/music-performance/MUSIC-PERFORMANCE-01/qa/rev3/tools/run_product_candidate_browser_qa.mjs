import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const playwrightPackage = process.env.PLAYWRIGHT_PACKAGE;
if (!playwrightPackage) throw new Error("PLAYWRIGHT_PACKAGE must name the cached Playwright package directory");
const require = createRequire(import.meta.url);
const { chromium } = require(playwrightPackage);
const scenarioFile = process.env.SCENARIO_FILE || "product_candidate_browser_qa_playwright.js";
const source = fs.readFileSync(path.resolve(here, scenarioFile), "utf8");
const scenario = (0, eval)(`(${source})`);

const browser = await chromium.launch({
  headless: false,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE || undefined,
});
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 } });
const page = await context.newPage();
try {
  const result = await scenario(page);
  if (process.env.QA_RESULT_FILE) {
    fs.writeFileSync(path.resolve(process.env.QA_RESULT_FILE), `${JSON.stringify(result, null, 2)}\n`, "utf8");
  }
  console.log(JSON.stringify({ status: "PASS", result }, null, 2));
} finally {
  await browser.close();
}
