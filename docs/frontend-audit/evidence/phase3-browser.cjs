// Run against the accountant and isolated correspondent development fixtures.
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const { writeFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const out = __dirname + "/phase3-";
const base = process.env.ACCOUNTANT_URL || "http://127.0.0.1:4391";
const reviewer = process.env.CORRESPONDENT_URL || "http://127.0.0.1:4392";
const results = {};
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  const p = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(20000);
  p.setDefaultNavigationTimeout(120000);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const dlg = () => p.getByRole("dialog");
  async function step(label, fn) {
    try {
      await fn();
      results[label] = "passed";
    } catch (error) {
      results[label] = error.message.slice(0, 600);
      console.error(
        label,
        results[label],
        (await p.locator("body").innerText()).slice(-1100),
      );
    }
    writeFileSync(out + "browser.json", JSON.stringify(results, null, 2));
  }
  try {
    await p.goto(base + "/login");
    await p
      .getByLabel("Email address", { exact: true })
      .fill("arun.s@greenwood.example");
    await p.getByLabel("Password", { exact: true }).fill("Demo-Accountant-26");
    await button("Sign in").click();
    await p.waitForURL("**/dashboard", { timeout: 120000 });
    await p
      .getByText("Gross assigned fees", { exact: true })
      .waitFor({ timeout: 90000 });
    await step("monthly-cutoffs", async () => {
      await p.getByLabel("Reporting month").selectOption("2026-09");
      await p.getByText(/Fee balances through 30 Sept? 2026/).waitFor();
      await p.getByLabel("Reporting month").selectOption("2026-11");
      await p.getByText(/Future reporting period.*31 Oct 2026/).waitFor();
      await p.getByLabel("Reporting month").selectOption("2026-10");
      await p.getByRole("link",{name:/Overdue student fees/}).click();
      await dlg().getByRole("heading",{name:"Overdue student fees"}).waitFor();
      assert.ok(await dlg().getByText(/Total overdue/).count());
      await p.keyboard.press("Escape");
      await dlg().waitFor({state:"hidden"});
    });
    await step("concession-display", async () => {
      await p.getByLabel("Reporting month").selectOption("2026-06");
      await p.getByText("Fee adjustments and arrears", { exact: true }).click();
      const amount = async (label) =>
        Number(
          (
            await p
              .getByText(label, { exact: true })
              .locator("..")
              .locator("dd")
              .innerText()
          ).replace(/[^0-9.-]/g, ""),
        );
      assert.ok((await amount("Approved concessions")) > 0);
      assert.ok(
        (await amount("Gross assigned fees")) >
          (await amount("Net payable fees")),
      );
      assert.equal(
        (await amount("Gross assigned fees")) -
          (await amount("Approved concessions")) +
          (await amount("Other fee adjustments")),
        await amount("Net payable fees"),
      );
      assert.equal(
        (await amount("Net payable fees")) -
          (await amount("Settled allocations")),
        await amount("Current-year outstanding"),
      );
      await p.screenshot({ path: out + "dashboard.png" });
    });
    await step("revision-submission", async () => {
      await p.goto(base + "/fee-structure");
      await button("Actions for VIII Annual Fees").click();
      await p.getByRole("menuitem", { name: "Create revision" }).click();
      await p.getByLabel("Fee structure name").fill("Revised VIII fees");
      await p
        .getByLabel("Revision reason")
        .fill("Review the fee schedule for new admissions.");
      for (let i = 0; i < 3; i++) await button("Continue").click();
      await button("Submit for authorization").click();
      await dlg()
        .getByText(/AC-00001.*Pending/)
        .waitFor();
      await p.screenshot({ path: out + "revision.png" });
    });
    await step("unapproved-assignment", async () => {
      await dlg()
        .getByText(/AC-00001.*Pending/)
        .waitFor();
      assert.equal(
        await dlg()
          .getByRole("button", { name: "Assign students", exact: true })
          .count(),
        0,
      );
      await button("Close dialog").click();
      await button("Actions for Revised VIII fees").click();
      assert.equal(
        await p.getByRole("menuitem", { name: "Assign students" }).count(),
        0,
      );
      await p.keyboard.press("Escape");
      await p.locator('nav a[href="/dashboard"]:visible').first().click();
      await p.getByRole("button", { name: /Correspondent approvals/ }).click();
      await dlg()
        .getByRole("heading", { name: /Fee structure revision/ })
        .waitFor();
      await button("Close dialog").click();
    });
    await step("settled-bank-payment", async () => {
      await p.goto(base + "/collect-fees?student=GW001234");
      await p.getByLabel("Amount received").fill("10000");
      await button("Bank Transfer").click();
      await p.getByLabel("Receiving account").selectOption("federal");
      await p.getByLabel(/Transaction reference/).fill("PHASE3-QA-10000");
      await button("Review Payment").click();
      await button("Confirm & record payment").click();
      await p
        .getByRole("heading", { name: /Payment recorded successfully/i })
        .waitFor();
      await p.screenshot({ path: out + "payment.png" });
    });
    await step("isolated-correspondent-approval-and-application", async () => {
      await p.goto(reviewer + "/authorize/AC-00001");
      await button("Approve Request").click();
      await p.getByLabel(/enter six sample digits/i).fill("123456");
      await button("Verify & Approve").click();
      await p.getByText("Not Applied", { exact: true }).waitFor();
      await button("Apply authorized revision").click();
      await p.getByText("Applied", { exact: true }).waitFor();
      await p.screenshot({ path: out + "applied.png" });
    });
  } finally {
    await browser.close();
  }
  if (Object.values(results).some((r) => r !== "passed")) process.exitCode = 1;
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
