const { chromium } =
  require("C:/Users/aesqu/AppData/Roaming/npm/node_modules/@playwright/mcp/node_modules/playwright-core") ||
  require("playwright");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));

  await page.goto("http://localhost:1420/", { waitUntil: "networkidle" });
  await page.waitForTimeout(600);

  // Inspect the route wrapper after initial mount
  const initial = await page.evaluate(() => {
    const el = document.querySelector(".motion-route-enter");
    if (!el) return { found: false };
    const cs = getComputedStyle(el);
    return {
      found: true,
      tag: el.tagName,
      opacity: cs.opacity,
      animationName: cs.animationName,
      animationDuration: cs.animationDuration,
      transform: cs.transform,
      childCount: el.children.length,
      rectH: el.getBoundingClientRect().height,
      rectW: el.getBoundingClientRect().width,
    };
  });

  // Click the "Tasks" nav button and re-check after the entrance
  const clicked = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll("button"));
    const t = btns.find(
      (b) =>
        b.getAttribute("aria-label") === "Tasks" ||
        b.textContent.trim() === "Tasks",
    );
    if (t) {
      t.click();
      return true;
    }
    return false;
  });
  await page.waitForTimeout(500);

  const afterClick = await page.evaluate(() => {
    const el = document.querySelector(".motion-route-enter");
    if (!el) return { found: false };
    const cs = getComputedStyle(el);
    return {
      found: true,
      opacity: cs.opacity,
      animationName: cs.animationName,
      childCount: el.children.length,
      rectH: el.getBoundingClientRect().height,
    };
  });

  console.log("INITIAL:", JSON.stringify(initial, null, 2));
  console.log("CLICKED_TASKS:", clicked);
  console.log("AFTER_CLICK:", JSON.stringify(afterClick, null, 2));
  console.log("CONSOLE_ERRORS:", JSON.stringify(errors, null, 2));

  await browser.close();
})().catch((e) => {
  console.error("SCRIPT_ERROR", e);
  process.exit(1);
});
