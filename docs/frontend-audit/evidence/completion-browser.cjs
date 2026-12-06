const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const { writeFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const base = process.env.ACCOUNTANT_URL || "http://127.0.0.1:4457",
  out =
    __dirname +
    (process.env.QA_CASE
      ? "/phase5-focused-" + process.env.QA_CASE + "-"
      : "/phase5-finance-");
const results = {};
const diagnosticFile = out + "errors.json";
async function run() {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH }),
    p = await b.newPage({
      viewport: { width: 1440, height: 960 },
      reducedMotion: "reduce",
    });
  p.setDefaultTimeout(20000);
  p.setDefaultNavigationTimeout(120000);
  const btn = (name) => p.getByRole("button", { name, exact: true }).last(),
    click = (name) => btn(name).click(),
    lbl = (name) =>
      p
        .getByRole("combobox", { name, exact: true })
        .or(p.getByLabel(name, { exact: true }))
        .last(),
    dlg = () => p.getByRole("dialog").last();
  const diagnostics = [];
  // Record an empty list too, so a new run cannot inherit stale browser errors.
  writeFileSync(diagnosticFile, "[]");
  p.on("pageerror", (error) => {
    const entry = {
      route: new URL(p.url()).pathname,
      error: error.message,
      stack: error.stack?.split("\n").slice(0, 8),
    };
    diagnostics.push(entry);
    writeFileSync(diagnosticFile, JSON.stringify(diagnostics, null, 2));
  });
  const go = (path) => p.goto(base + path);
  async function check(name, fn) {
    if (process.env.QA_CASE && name !== process.env.QA_CASE) return;
    try {
      await fn();
      results[name] = "passed";
    } catch (e) {
      results[name] = e.message.slice(0, 550);
      console.error(
        name,
        results[name],
        (await p.locator("body").innerText()).slice(-650),
      );
    }
    writeFileSync(out + "browser.json", JSON.stringify(results, null, 2));
  }
  async function inspectDialog(name) {
    await dlg().waitFor();
    await p.screenshot({ path: out + name + ".png" });
    if (!(await p.evaluate(() => Boolean(window.axe))))
      await p.addScriptTag({
        path:
          process.env.AXE_PATH ||
          require.resolve("axe-core/axe.min.js", {
            paths: [
              require("node:path").resolve(
                "node_modules/.cache/phase2/clean-install",
              ),
            ],
          }),
      });
    const violations = await dlg().evaluate(async (el) =>
      (await axe.run(el)).violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => n.target),
      })),
    );
    writeFileSync(out + name + ".json", JSON.stringify(violations, null, 2));
  }
  async function approve() {
    await lbl("I have reviewed this proposal.").check();
    await click("Request authorization");
    const confirmation = dlg();
    await confirmation.waitFor();
    for (const key of ["Shift+Tab", "Tab"]) {
      await p.keyboard.press(key);
      assert.ok(
        await confirmation.evaluate((el) =>
          el.contains(document.activeElement),
        ),
        "Confirmation must retain keyboard focus",
      );
    }
    await click("Submit for Approval");
    await dlg()
      .getByText(/Pending (?:independent )?authorization/i)
      .first()
      .waitFor();
  }
  async function concession(group) {
    await go(group ? "/fee-structure" : "/students?student=GW001234");
    if (!group) await click("Fee Summary");
    await click(group ? "Grant Group Concession" : "Grant Concession");
    if (group) {
      await lbl("Concession scope").selectOption(
        group === "sections" ? "Selected section" : "Entire class",
      );
      await lbl("Class").selectOption("VIII");
      if (group === "sections") {
        const choices = dlg()
          .getByRole("group", { name: "Sections" })
          .getByRole("checkbox");
        await choices.nth(0).check();
        await choices.nth(1).check();
      }
    }
    await click("Continue");
    await lbl("Tuition Fee").check();
    await click("Continue");
    if (group) {
      await lbl("Calculation type").selectOption("Percentage");
      await lbl("Percentage").fill("5");
    } else await lbl("Amount per eligible student (₹)").fill("500");
    await lbl("Reason").fill("Synthetic scholarship review");
    await click("Generate preview");
    await dlg().getByText("Revised net payable").waitFor();
    if (!group) await inspectDialog("concession");
    await click("Continue");
    await approve();
  }
  try {
    await go("/login");
    await lbl("Email address").fill("arun.s@greenwood.example");
    await lbl("Password").fill("Demo-Accountant-26");
    await click("Sign in");
    await p.waitForURL("**/dashboard", { timeout: 120000 });
    await check("monthly-editor", async () => {
      await go("/fee-structure");
      await click("Create Fee Structure");
      await click("Continue");
      await dlg().getByRole("alert").first().waitFor();
      await dlg()
        .getByPlaceholder("e.g. Senior school annual fees")
        .fill("Synthetic calendar preview");
      await dlg().getByRole("checkbox", { name: "VIII", exact: true }).check();
      await click("Continue");
      await lbl("Component 1 amount").fill("12000");
      await click("Continue");
      await click("Generate monthly installments");
      assert.equal(await dlg().locator(".fee-installment").count(), 12);
      await p.setViewportSize({ width: 390, height: 620 });
      await inspectDialog("monthly");
      await p.setViewportSize({ width: 1440, height: 960 });
      await click("Continue");
      await btn("Save as draft").waitFor();
    });
    await check("audit-filter", async () => {
      await go("/audit-logs");
      await lbl("Search audit history").fill("QA-no-match-5");
      await p.getByRole("button", { name: /Search.*QA-no-match-5/i }).click();
      assert.equal(await lbl("Search audit history").inputValue(), "");
    });
    await check("transition-wizard-and-exceptions", async () => {
      await go("/settings?section=academic");
      await click("Configure Transition");
      await click("Continue");
      await lbl("Destination for LKG").waitFor();
      await click("Continue");
      await lbl("Outcome filter").selectOption("Requires review");
      const field = dlg()
        .getByRole("combobox", { name: /^Outcome for GW/ })
        .first();
      await field.selectOption("Promote");
      await click("Continue");
      await lbl("Include approved target-year fee assignments").check();
      await click("Generate preview");
      await dlg()
        .getByText("Proposed fee assignments", { exact: true })
        .waitFor();
      await p.screenshot({ path: out + "transition.png" });
      await click("Continue");
      await lbl("Administrative reason").fill(
        "Review next academic year intake.",
      );
      await approve();
    });
    await check("transition-history-retry", async () => {
      await go("/settings?section=academic");
      await click("View Transition History");
      await click("View SAMPLE-Academic-3");
      await click("Request retry");
      await dlg().getByRole("status").waitFor();
    });
    await check("year-wise-arrears", async () => {
      await go("/collect-fees?student=GW001234");
      await click("View year-wise outstanding");
      await dlg().getByText("Combined outstanding", { exact: true }).waitFor();
      await dlg().getByText("2025–26", { exact: true }).waitFor();
    });
    await check("individual-concession", () => concession(false));
    await check("group-concession", () => concession(true));
    await check("multiple-sections", () => concession("sections"));
    await check("read-only-connected-and-disconnected", async () => {
      await go("/cash-bank?view=connections");
      await click("View Connection Details");
      await dlg().getByText("Bank-reported balance", { exact: true }).waitFor();
      await lbl("School bank account").selectOption({ index: 1 });
      await click("Connect Bank Account");
      await lbl("Supported provider").selectOption({ index: 1 });
      await lbl("Prepare consent for read-only access").check();
      await click("Continue to Secure Authorization");
      await dlg()
        .getByText(/Integration unavailable\. A verified provider/)
        .waitFor();
    });
    await check("statement-candidates", async () => {
      await go("/cash-bank?view=connections");
      await click("Reconcile Transactions");
      await lbl("Matching status").selectOption("Unmatched");
      await click("Review STMT-OPEN");
      await dlg()
        .getByRole("group", { name: "Candidate financial records" })
        .waitFor();
      await dlg().getByRole("radio").first().check();
      await inspectDialog("reconciliation");
      await click("Confirm match");
      await dlg().getByRole("status").waitFor();
    });
    await check("sync-failure-stale-and-disconnect", async () => {
      await go("/cash-bank?view=connections");
      await click("Sync Now");
      await lbl("Development sync response").selectOption("failed");
      await click("Request synchronization");
      await dlg()
        .getByText(/Latest data unavailable/)
        .waitFor();
      await lbl("Development connection scenario").selectOption(
        "Consent expired",
      );
      assert.ok(await btn("Sync Now").isDisabled());
      await lbl("Development connection scenario").selectOption("");
      await click("Disconnect Account");
      await approve();
    });
    const record = "/fee-ledger?student=GW001234&transaction=RC-2026-3100";
    await check("fee-refund", async () => {
      await go(record);
      await click("Request Refund");
      await lbl("Refund scope").selectOption("Partial refund");
      await lbl("Refund amount (₹)").fill("100");
      await lbl("Reason for refund").selectOption("Return of payment");
      await lbl("Supporting evidence reference").fill("Demo evidence");
      await inspectDialog("refund");
      await click("Request Approval");
      await click("Submit for Approval");
      await p
        .getByText(/refund approval request submitted/i)
        .first()
        .waitFor();
    });
    await check("vendor-refund", async () => {
      await go("/vendors?invoice=SI-1001");
      await click("Request vendor refund");
      await lbl("Proposed amount (₹)").fill("100");
      await lbl("Reason").fill("Synthetic invoice refund review");
      await click("Preview correction");
      await approve();
    });
    await check("credit-pending-and-applied-history", async () => {
      await go(record);
      await click("Request credit adjustment");
      await lbl("Proposed amount (₹)").fill("120");
      await lbl("Reason").fill("Synthetic adjustment review");
      await click("Preview correction");
      await approve();
      await p.keyboard.press("Escape");
      await click("Credit adjustment history");
      await click("View SAMPLE-Credit-1");
      await dlg().getByText("Applied", { exact: true }).waitFor();
    });
    await check("responsive-keyboard-theme", async () => {
      await go("/settings?section=academic");
      await btn("Configure Transition").focus();
      await p.keyboard.press("Enter");
      await lbl("Destination academic year").waitFor();
      for (const width of [360, 390, 768, 1024, 1440, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        await p.waitForTimeout(150);
        const box = await dlg().boundingBox();
        assert.ok(
          box.x >= -1 && box.x + box.width <= width + 1,
          "Dialog outside " + width,
        );
        if (width === 390) await p.screenshot({ path: out + "mobile.png" });
      }
      await p.keyboard.press("Escape");
      await dlg().waitFor({ state: "hidden" });
      await p.waitForTimeout(200);
      assert.equal(
        await btn("Configure Transition").evaluate(
          (el) => document.activeElement === el,
        ),
        true,
      );
      await click("Change appearance");
      await p.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
      await click("Configure Transition");
      await lbl("Destination academic year").waitFor();
      await p.screenshot({ path: out + "dark.png" });
      await p.keyboard.press("Escape");
      await click("Change appearance");
      await p
        .getByRole("menuitemradio", { name: "Light", exact: true })
        .click();
    });
    await check("settled-payment-regression", async () => {
      await go("/collect-fees?student=GW001234");
      await lbl("Amount received").fill("10000");
      await click("Bank Transfer");
      await lbl("Receiving account").selectOption("federal");
      await p.getByLabel(/Transaction reference/).fill("PH3-COMPLETION");
      await click("Review Payment");
      await click("Confirm & record payment");
      await p
        .getByRole("heading", { name: /Payment recorded successfully/i })
        .waitFor();
    });
  } finally {
    await b.close();
  }
  if (Object.values(results).some((r) => r !== "passed")) process.exitCode = 1;
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
