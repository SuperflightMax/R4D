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
const contextOptions = {
  acceptDownloads: true,
  viewport: {
    width: Number(process.env.QA_VIEWPORT_WIDTH || "390"),
    height: Number(process.env.QA_VIEWPORT_HEIGHT || "844"),
  },
};
if (process.env.QA_IS_MOBILE === "1") contextOptions.isMobile = true;
if (process.env.QA_HAS_TOUCH === "1") contextOptions.hasTouch = true;
if (process.env.QA_DEVICE_SCALE_FACTOR) contextOptions.deviceScaleFactor = Number(process.env.QA_DEVICE_SCALE_FACTOR);
if (process.env.QA_USER_AGENT) contextOptions.userAgent = process.env.QA_USER_AGENT;
const context = await browser.newContext(contextOptions);
const page = await context.newPage();
try {
  const result = await scenario(page);
  if (process.env.QA_RESULT_FILE) {
    fs.writeFileSync(path.resolve(process.env.QA_RESULT_FILE), `${JSON.stringify(result, null, 2)}\n`, "utf8");
  }
  console.log(JSON.stringify({
    status: "PASS",
    result: process.env.QA_RESULT_FILE
      ? { result_file: path.resolve(process.env.QA_RESULT_FILE) }
      : result,
  }, null, 2));
} finally {
  await browser.close();
}
