const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const fs = require("node:fs");
const vm = require("node:vm");
const mode = process.env.QA_MODE;
const base = process.env.ACCOUNTANT_URL;
const output = __dirname + "/phase5-" + mode;
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  });
  const report = {
    chrome: browser.version(),
    steps: [],
    errors: [],
    network: [],
    documents: [],
  };
  const reads = [];
  page.setDefaultTimeout(7000);
  page.setDefaultNavigationTimeout(90000);
  const path = (url) => new URL(url).pathname;
  page.on("pageerror", (e) =>
    report.errors.push([
      path(page.url()),
      e.message.slice(0, 140),
      e.stack?.split("\n").slice(0, 8),
    ]),
  );
  page.on("console", (m) => {
    if (m.type() === "error")
      report.errors.push([path(page.url()), m.text().slice(0, 120)]);
  });
  page.on("requestfailed", (r) =>
    report.network.push([path(r.url()), r.failure().errorText]),
  );
  page.on("response", (r) => {
    if (r.status() >= 400) report.network.push([path(r.url()), r.status()]);
    if (r.request().resourceType() !== "document") return;
    const h = r.headers(),
      row = {
        path: path(r.url()),
        status: r.status(),
        type: h["content-type"],
        encoding: h["content-encoding"],
        transfer: h["transfer-encoding"],
        invalid: [],
      };
    report.documents.push(row);
    reads.push(
      r
        .text()
        .then((html) => {
          row.size = html.length;
          row.complete = html.endsWith("</html>");
          for (const [, code] of html.matchAll(
            /<script[^>]*>([\s\S]*?)<\/script>/g,
          )) {
            if (!code) continue;
            try {
              new vm.Script(code);
            } catch (e) {
              row.invalid.push({
                bytes: code.length,
                message: e.message,
                nested: code.includes("<script"),
                flight: code.includes("__next_f"),
              });
            }
          }
        })
        .catch(() => (row.unavailable = true)),
    );
  });
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).last();
  const link = (name) =>
    page
      .getByRole("navigation", { name: "Workspace modules" })
      .getByRole("link", { name, exact: true });
  const ready = async (route) => {
    await page.waitForURL((url) => url.pathname === route, { timeout: 10000 });
    if (
      route === "/cash-bank" &&
      new URL(page.url()).searchParams.get("view") === "connections"
    ) {
      await page
        .getByRole("dialog", { name: "Read-only bank connections" })
        .waitFor();
      await page.keyboard.press("Escape");
    }
    await link("Dashboard").waitFor();
    await page.waitForFunction(
      () => document.querySelector("#main")?.innerText.length > 40,
    );
  };
  const go = (route) => page.goto(base + route);
  async function step(name, action) {
    const start = Date.now();
    try {
      await action();
      report.steps.push({ name, ms: Date.now() - start });
    } catch (e) {
      report.steps.push({
        name,
        error: e.message.split("\n")[0],
        route: path(page.url()),
        diagnostic: await page
          .evaluate(() => ({
            bodyLength: document.body.innerText.length,
            opening: document.body.innerText.startsWith("Opening school"),
            main: !!document.querySelector("#main"),
            activeDialogs: document.querySelectorAll("[role=dialog]").length,
            navs: [...document.querySelectorAll("nav")].map((n) => ({
              label: n.ariaLabel,
              links: n.querySelectorAll("a").length,
              hidden: !!n.closest("[inert],[aria-hidden=true]"),
              width: n.clientWidth,
            })),
            scripts: document.scripts.length,
            boot: !!window.next,
          }))
          .catch(() => null),
      });
    }
  }
  try {
    await step("guest redirect", async () => {
      await go("/students");
      await page.waitForURL("**/login", { timeout: 20000 });
    });
    if (mode === "production") {
      for (let i = 0; i < 4; i++)
        for (const route of [
          "/dashboard",
          "/settings?section=academic",
          "/fee-ledger",
          "/cash-bank",
        ]) {
          await step(route, async () => {
            await go(route);
            await page.waitForURL("**/login", { timeout: 10000 });
            await button("Sign in").waitFor();
            if (await link("Dashboard").count())
              throw Error("Workspace exposed");
          });
        }
    } else {
      if (mode === "synthetic")
        await page.addInitScript(() => {
          window.phase4TestUntil = Date.now() + 600000;
        });
      else {
        await go("/login");
        await page.getByLabel("Email address").fill("arun.s@greenwood.example");
        await page
          .getByLabel("Password", { exact: true })
          .fill("Demo-Accountant-26");
        await button("Sign in").click();
        await page.waitForURL("**/dashboard");
      }
      for (let i = 0; i < 5; i++) {
        for (const route of [
          "/settings?section=academic",
          "/cash-bank?view=connections",
          "/collect-fees?student=GW001234",
          "/dashboard",
        ]) {
          await step(route, async () => {
            await go(route);
            await ready(route.split("?")[0]);
            if (route.startsWith("/settings") && mode !== "synthetic") {
              await button("Configure Transition").click();
              await page.getByRole("dialog").waitFor();
              if (!fs.existsSync(output + ".png"))
                await page.screenshot({ path: output + ".png" });
              await page.keyboard.press("Escape");
              await page.getByRole("dialog").waitFor({ state: "hidden" });
            }
          });
        }
        await step("sidebar/back/forward/refresh/dashboard", async () => {
          await link("Students").click();
          await ready("/students");
          await page.goBack();
          await ready("/dashboard");
          await page.goForward();
          await ready("/students");
          await page.reload();
          await ready("/students");
          await link("Dashboard").click();
          await ready("/dashboard");
        });
      }
      await step("theme persistence", async () => {
        await button("Change appearance").click();
        await page
          .getByRole("menuitemradio", { name: "Dark", exact: true })
          .click();
        await page.reload();
        await ready("/dashboard");
        await button("Change appearance").click();
        if (
          (await page
            .getByRole("menuitemradio", { name: "Dark", exact: true })
            .getAttribute("aria-checked")) !== "true"
        )
          throw Error("Theme lost");
      });
    }
  } catch (e) {
    report.steps.push({ name: "setup", error: e.message.split("\n")[0] });
  } finally {
    await Promise.all(reads);
    fs.writeFileSync(output + ".json", JSON.stringify(report, null, 2));
    await browser.close();
  }
  if (report.steps.some((x) => x.error) || report.errors.length)
    process.exitCode = 1;
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
