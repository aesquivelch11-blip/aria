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
  await page.waitForTimeout(800);

  // Click "Begin" to leave onboarding
  const began = await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll("button")).find(
      (x) => x.textContent.trim() === "Begin",
    );
    if (b) {
      b.click();
      return true;
    }
    return false;
  });
  await page.waitForTimeout(400);

  // Walk through onboarding steps if present (click any primary/next button)
  for (let i = 0; i < 8; i++) {
    const advanced = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll("button"));
      const next = btns.find(
        (b) =>
          /next|continue|finish|done|complete|save/i.test(b.textContent) &&
          !b.disabled,
      );
      if (next) {
        next.click();
        return true;
      }
      return false;
    });
    if (!advanced) break;
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(600);

  // Now inspect the main view wrapper
  const main = await page.evaluate(() => {
    const el = document.querySelector(".motion-route-enter");
    if (!el)
      return {
        found: false,
        bodySample: document.body.innerText.slice(0, 200),
      };
    const cs = getComputedStyle(el);
    // find sidebar nav buttons
    const navBtns = Array.from(
      document.querySelectorAll("button[aria-label]"),
    ).map((b) => b.getAttribute("aria-label"));
    return {
      found: true,
      opacity: cs.opacity,
      animationName: cs.animationName,
      animationDuration: cs.animationDuration,
      childCount: el.children.length,
      rectW: Math.round(el.getBoundingClientRect().width),
      rectH: Math.round(el.getBoundingClientRect().height),
      navLabels: navBtns,
    };
  });

  // Click "Tasks" nav and re-check visibility right after + after settle
  const clickTasks = await page.evaluate(() => {
    const b = document.querySelector('button[aria-label="Tasks"]');
    if (b) {
      b.click();
      return true;
    }
    return false;
  });
  await page.waitForTimeout(50);
  const duringAnim = await page.evaluate(() => {
    const el = document.querySelector(".motion-route-enter");
    return el
      ? {
          opacity: getComputedStyle(el).opacity,
          anim: getComputedStyle(el).animationName,
        }
      : null;
  });
  await page.waitForTimeout(400);
  const settled = await page.evaluate(() => {
    const el = document.querySelector(".motion-route-enter");
    return el
      ? {
          opacity: getComputedStyle(el).opacity,
          anim: getComputedStyle(el).animationName,
          rectH: Math.round(el.getBoundingClientRect().height),
        }
      : null;
  });

  console.log("BEGAN:", began);
  console.log("MAIN:", JSON.stringify(main, null, 2));
  console.log(
    "CLICK_TASKS:",
    clickTasks,
    "DURING:",
    JSON.stringify(duringAnim),
    "SETTLED:",
    JSON.stringify(settled),
  );
  console.log("ERRORS:", JSON.stringify(errors, null, 2));
  await browser.close();
})().catch((e) => {
  console.error("SCRIPT_ERROR", e);
  process.exit(1);
});
