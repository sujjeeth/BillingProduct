import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const load = createRequire(import.meta.url);
const modulePath = load.resolve("../src/features/auth/service.ts");
function adapter(mode: string, fixture = "") {
  Object.assign(process.env, {
    NODE_ENV: mode,
    NEXT_PUBLIC_ACCOUNTANT_AUTH_FIXTURE: fixture,
  });
  delete load.cache[modulePath];
  return load(modulePath) as typeof import("../src/features/auth/service");
}
test("Production rejects demo credentials, setup fixtures, challenge codes and a forged demo session", async () => {
  const { auth, expiry, demoAccount } = adapter(
    "production",
    "invitation-valid",
  );
  assert.equal(demoAccount, null);
  assert.equal(
    await auth.signIn("arun.s@greenwood.example", "Demo-Accountant-26"),
    "unavailable",
  );
  assert.equal(await auth.verify("246810"), "restricted");
  assert.equal(auth.setupState("invitation"), "invalid");
  assert.equal(
    await auth.completeSetup("recovery", "fictional-test-value"),
    false,
  );
  assert.equal(expiry(), 0);
});
test("Development recovery and invitation fixtures require an eligible, unconsumed grant", async () => {
  for (const kind of ["invitation", "recovery"] as const) {
    let { auth } = adapter("development", kind + "-valid");
    assert.equal(auth.setupState(kind), "ready");
    assert.equal(await auth.completeSetup(kind, "short"), false);
    assert.equal(
      await auth.completeSetup(kind, "fictional demo password"),
      true,
    );
    assert.equal(
      await auth.completeSetup(kind, "fictional demo password"),
      false,
    );
    auth = adapter("development", kind + "-expired").auth;
    assert.equal(auth.setupState(kind), "expired");
  }
  assert.equal(
    adapter("development", "invitation-cancelled").auth.setupState(
      "invitation",
    ),
    "cancelled",
  );
  const { auth } = adapter("development");
  for (const address of ["arun.s@greenwood.example", "unknown@school.example"])
    assert.equal(await auth.requestRecovery(address), true);
  assert.equal(auth.setupState("recovery"), "invalid");
});
test("Development reveals restrictions only after checking the configured credentials, and requires a pending verification challenge", async () => {
  const browser = new EventTarget();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: browser,
  });
  try {
    for (const fixture of ["suspended", "pending"]) {
      const { auth, demoAccount } = adapter("development", fixture);
      assert.equal(await auth.signIn(demoAccount!.email, "wrong"), "invalid");
      assert.equal(
        await auth.signIn(demoAccount!.email, demoAccount!.password),
        fixture,
      );
    }
    const { auth, demoAccount, expiry } = adapter(
      "development",
      "verification",
    );
    assert.equal(await auth.verify("246810"), "restricted");
    assert.equal(
      await auth.signIn(demoAccount!.email, demoAccount!.password),
      "verification",
    );
    assert.equal(expiry(), 0);
    assert.equal(await auth.verify("000000"), "invalid");
    assert.equal(await auth.verify("246810"), "signed-in");
    assert.ok(expiry() > Date.now());
    assert.equal(await auth.verify("246810"), "restricted");
    auth.signOut();
    assert.equal(expiry(), 0);
  } finally {
    Reflect.deleteProperty(globalThis, "window");
  }
});
