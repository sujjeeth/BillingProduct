const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");
const base = process.env.ACCOUNTANT_URL,
  axe =
    process.env.AXE_PATH ||
    require.resolve("axe-core/axe.min.js", {
      paths: [path.resolve("node_modules/.cache/phase2/clean-install")],
    });
const routes = [
  "login",
  "dashboard",
  "students",
  "fee-structure",
  "collect-fees",
  "fee-ledger",
  "receipts",
  "whatsapp-logs",
  "employees",
  "salary-ledger",
  "expenditure",
  "vendors",
  "cash-bank",
  "daily-closing",
  "reports",
  "reports/daily",
  "reports/monthly",
  "staff-access",
  "audit-logs",
  "settings",
];
const widths = [360, 390, 768, 1024, 1440, 1920],
  out = path.join(__dirname, "phase5-" + (process.env.QA_PASS || "initial"));
async function session(browser, theme) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: theme,
    reducedMotion: "reduce",
  });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem("gw-appearance"))
      localStorage.setItem("gw-appearance", "system");
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.setDefaultNavigationTimeout(90000);
  const report = {
    theme,
    chrome: browser.version(),
    pages: {},
    errors: [],
    network: [],
    syntax: [],
  };
  const save = () =>
    fs.writeFileSync(
      out + "-" + theme + ".json",
      JSON.stringify(report, null, 2),
    );
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Debugger.enable", { maxScriptsCacheSize: 10000000 });
  cdp.on("Debugger.scriptFailedToParse", async (e) => {
    const src = await cdp
      .send("Debugger.getScriptSource", { scriptId: e.scriptId })
      .catch(() => ({ scriptSource: "" }));
    const s = src.scriptSource;
    let reason;
    const file = path.resolve(
      process.env.QA_LAYOUT_FILE ||
        ".next/cache/phase5-dev/.next/dev/static/chunks/app/layout.js",
    );
    let disk = {};
    if (e.url.endsWith("/chunks/app/layout.js") && fs.existsSync(file)) {
      const generated = fs.readFileSync(file, "utf8");
      disk = {
        generated: generated.length,
        equal: generated === s,
        prefix: generated.startsWith(s),
        trailing: generated.endsWith(s),
      };
    }
    try {
      new vm.Script(s);
    } catch (err) {
      reason = err.message;
    }
    report.syntax.push({
      url: e.url,
      length: s.length,
      disk,
      reason,
      flight: s.includes("self.__next_f"),
      nul: s.includes("\u0000"),
      replacement: s.includes("\ufffd"),
      nested: s.includes("<script"),
      startLine: e.startLine,
      endLine: e.endLine,
    });
  });
  p.on("pageerror", (e) =>
    report.errors.push({
      url: p.url(),
      message: e.message,
      stack: e.stack?.split("\n").slice(0, 7),
    }),
  );
  p.on("requestfailed", (r) =>
    report.network.push([
      r.resourceType(),
      new URL(r.url()).pathname,
      r.failure()?.errorText,
    ]),
  );
  async function scan() {
    await p.addScriptTag({ path: axe });
    return p.evaluate(async () => {
      const r = await axe.run(document, {
        runOnly: {
          type: "tag",
          values: [
            "wcag2a",
            "wcag2aa",
            "wcag21a",
            "wcag21aa",
            "wcag22aa",
            "best-practice",
          ],
        },
      });
      return r.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary?.slice(0, 280),
        })),
      }));
    });
  }
  try {
    for (const route of process.env.QA_PUBLIC
      ? [
          "forgot-password",
          "reset-password",
          "accept-invitation",
          "verify",
          "authorize/invalid",
        ]
      : process.env.QA_ROUTES
        ? ["login", ...process.env.QA_ROUTES.split(",")]
        : [...routes, "settings?section=notifications"]) {
      const row = (report.pages[route] = { sizes: [] });
      try {
        const start = Date.now(),
          response = await p.goto(base + "/" + route);
        row.status = response.status();
        row.encoding = response.headers()["content-encoding"];
        row.type = response.headers()["content-type"];
        if (process.env.QA_PUBLIC)
          await p.getByRole("heading").first().waitFor();
        else if (route === "login")
          await p.getByLabel("Email address").waitFor();
        else
          await p.waitForFunction(
            () => document.querySelector("#main")?.innerText.trim().length > 60,
            null,
            { timeout: 15000 },
          );
        if (route !== "login")
          await p
            .getByRole("status", { name: "Loading financial records" })
            .waitFor({ state: "hidden" });
        row.readyMs = Date.now() - start;
        for (const width of widths) {
          await p.setViewportSize({
            width,
            height: width === 1024 ? 540 : 900,
          });
          await p.evaluate(async () => {
            await document.fonts.ready;
            await Promise.allSettled(
              document
                .getAnimations()
                .filter((a) => a.effect?.getTiming().iterations !== Infinity)
                .map((a) => a.finished),
            );
          });
          await p.evaluate(
            () =>
              new Promise((done) =>
                requestAnimationFrame(() => requestAnimationFrame(done)),
              ),
          );
          row.sizes.push(
            await p.evaluate(() => ({
              width: innerWidth,
              height: innerHeight,
              theme: document.documentElement.dataset.theme,
              overflow: Math.max(
                0,
                document.documentElement.scrollWidth - innerWidth,
              ),
              offenders: [...document.querySelectorAll("main *")]
                .filter(
                  (e) =>
                    e.getBoundingClientRect().right > innerWidth + 2 &&
                    !e.closest(".table-scroll,[aria-hidden=true]") &&
                    e.clientWidth > 0,
                )
                .slice(0, 4)
                .map((e) => e.tagName + "." + e.className),
            })),
          );
          if (
            (((width === 390 &&
              ["students", "daily-closing"].includes(route)) ||
              (width === 768 && route === "reports/daily") ||
              (width === 1440 && route === "dashboard")) &&
              theme === "light") ||
            (theme === "dark" && width === 1440 && route === "dashboard")
          )
            await p.screenshot({
              path:
                out +
                "-" +
                theme +
                "-" +
                route.replace("/", "-") +
                "-" +
                width +
                ".png",
            });
        }
        await p.setViewportSize({ width: 1440, height: 900 });
        row.violations = await scan();
        if (route === "settings") {
          await p.goto(base + "/settings?section=academic");
          const btn = p.getByRole("button", {
            name: "Configure Transition",
            exact: true,
          });
          await btn.click();
          const dlg = p.getByRole("dialog").last();
          await dlg.waitFor();
          row.dialog = await scan();
          await p.setViewportSize({ width: 390, height: 580 });
          row.dialogBounds = await dlg.boundingBox();
          await p.screenshot({ path: out + "-" + theme + "-transition.png" });
          await p.setViewportSize({ width: 1440, height: 900 });
          await p.keyboard.press("Tab");
          row.focusInside = await dlg.evaluate((el) =>
            el.contains(document.activeElement),
          );
          await p.keyboard.press("Escape");
          await dlg.waitFor({ state: "hidden" });
          row.focusReturned = await btn.evaluate(
            (el) => el === document.activeElement,
          );
        }
        if (route === "dashboard") {
          const z = await p.evaluate(async () => {
            document.documentElement.style.zoom = "2";
            await document.fonts.ready;
            await new Promise((done) =>
              requestAnimationFrame(() => requestAnimationFrame(done)),
            );
            return document.documentElement.scrollWidth - innerWidth;
          });
          row.cssZoom200Overflow = z;
          row.zoomOffenders = await p.evaluate(() =>
            [...document.querySelectorAll("main *")]
              .filter((e) => e.getBoundingClientRect().right > innerWidth + 2)
              .slice(0, 10)
              .map((e) => e.tagName + "." + e.className),
          );
          await p.evaluate(() => (document.documentElement.style.zoom = ""));
          await p.setViewportSize({ width: 720, height: 450 });
          await p.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              ),
          );
          row.zoomEquivalent = await p.evaluate(() => ({
            width: innerWidth,
            height: innerHeight,
            overflow: document.documentElement.scrollWidth - innerWidth,
          }));
          await p.setViewportSize({ width: 1440, height: 900 });
        }
      } catch (e) {
        row.error = e.message.split("\n")[0];
      }
      save();
      if (route === "login") {
        await p.getByLabel("Email address").fill("arun.s@greenwood.example");
        await p
          .getByLabel("Password", { exact: true })
          .fill("Demo-Accountant-26");
        await p.getByRole("button", { name: "Sign in", exact: true }).click();
        await p.waitForURL("**/dashboard");
      }
    }
  } finally {
    save();
    await ctx.close();
  }
  if (
    report.errors.length ||
    Object.values(report.pages).some(
      (row) =>
        row.error ||
        row.sizes.length !== widths.length ||
        row.sizes.some((s) => s.overflow > 1) ||
        row.violations?.length ||
        row.dialog?.length ||
        row.focusInside === false ||
        row.focusReturned === false,
    )
  )
    process.exitCode = 1;
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  try {
    const results = await Promise.allSettled(
      ["light", "dark"].map((t) => session(browser, t)),
    );
    for (const r of results) if (r.status === "rejected") throw r.reason;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
