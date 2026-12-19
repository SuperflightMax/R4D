const fs = require("node:fs");
const { chromium } = require("playwright");

async function main() {
  const gatePath = process.env.QA_GATE_PATH;
  if (!gatePath) throw new Error("QA_GATE_PATH is required");
  const gate = eval(`(${fs.readFileSync(gatePath, "utf8")})`);
  const browser = await chromium.launch({
    headless: false,
    executablePath: process.env.QA_BROWSER || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  const [width, height] = (process.env.QA_PROFILE || "320x700").split("x").map(Number);
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  try {
    const result = await gate(page);
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
});
