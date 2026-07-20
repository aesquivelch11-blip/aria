const {
  chromium,
} = require("C:/Users/aesqu/AppData/Roaming/npm/node_modules/@playwright/mcp/node_modules/playwright-core");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));

  await page.goto("http://localhost:1420/", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);

  const dom = await page.evaluate(() => {
    const root = document.getElementById("root");
    return {
      hasRoot: !!root,
      rootChildCount: root ? root.children.length : -1,
      rootHTMLlen: root ? root.innerHTML.length : -1,
      bodyTextSample: document.body.innerText.slice(0, 300),
      classesWithMotion: Array.from(
        document.querySelectorAll('[class*="motion"]'),
      )
        .map((e) => e.className)
        .slice(0, 10),
      allDivsWithKeyClass: document.querySelectorAll("div").length,
      title: document.title,
    };
  });

  console.log("DOM:", JSON.stringify(dom, null, 2));
  console.log("ERRORS:", JSON.stringify(errors, null, 2));
  await browser.close();
})().catch((e) => {
  console.error("SCRIPT_ERROR", e);
  process.exit(1);
});
