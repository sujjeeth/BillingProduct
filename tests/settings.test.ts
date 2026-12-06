import assert from "node:assert/strict";
import test from "node:test";
import { brandFor, checkMethod, schoolConfig } from "../src/config/settings";
import {
  readSettings,
  saveClasses,
  saveFormat,
  saveList,
  saveMethods,
  saveNotifications,
  saveProfile,
  saveYear,
} from "../src/services/settings";
import { access } from "../src/services/staff-access";
import { readAudit, auditSchool } from "../src/services/audit-store";
import { records } from "../src/services/workspace";
test("Configuration is school-scoped, versioned and independently authorized", () => {
  assert.throws(() => readSettings("another-school"));
  const initial = readSettings(),
    saved = brandFor("Fee receipt");
  const proposal = {
    key: "prefix" as const,
    value: "REC",
    version: initial.version,
  };
  access.command("GW-U001", {
    action: "setting",
    setting: proposal,
    reason: "New series label",
  });
  const first = access.snapshot().requests[0].id;
  assert.equal(schoolConfig().prefix, "RC");
  assert.throws(() =>
    access.command("GW-U001", { action: "decide", id: first, approve: true }),
  );
  saveProfile({ ...initial.profile, city: "Mysuru" }, initial.version);
  assert.throws(() =>
    access.command("GW-U002", { action: "decide", id: first, approve: true }),
  );
  access.command("GW-U001", {
    action: "setting",
    setting: { ...proposal, version: schoolConfig().version },
    reason: "Confirm new series label",
  });
  const second = access.snapshot().requests[0].id;
  access.command("GW-U002", { action: "decide", id: second, approve: true });
  assert.equal(schoolConfig().prefix, "REC");
  assert.throws(() => saveProfile(initial.profile, initial.version));
  assert.throws(() =>
    saveProfile(
      { ...initial.profile, name: "Direct rename" },
      schoolConfig().version,
    ),
  );
  assert.match(saved.address, /Bengaluru/);
  assert.match(brandFor("Fee receipt").address, /Mysuru/);
  const f = schoolConfig().documents["Fee receipt"];
  saveFormat(
    "Fee receipt",
    { ...f, footer: "Updated footer", paper: "A4" },
    schoolConfig().version,
  );
  assert.notEqual(saved.note, brandFor("Fee receipt").note);
  saveMethods(["Cash"], schoolConfig().version);
  assert.throws(() => checkMethod("Cheque"));
  checkMethod("Cash");
  assert.throws(() => saveMethods([], schoolConfig().version));
  saveNotifications(
    { receipt: false, opening: true, closing: false },
    schoolConfig().version,
  );
  assert.equal(schoolConfig().notifications.receipt, false);
  const list = schoolConfig().lists["Other income"];
  assert.throws(() =>
    saveList("Other income", [...list, list[0]], schoolConfig().version),
  );
  assert.throws(() =>
    saveClasses(schoolConfig().classes.slice(1), schoolConfig().version),
  );
  const rows = records("2026–27");
  saveYear(
    {
      id: "",
      name: "2027–28",
      status: "Draft",
      start: "2027-04-01",
      end: "2028-03-31",
    },
    schoolConfig().version,
  );
  assert.throws(() =>
    saveYear(
      {
        id: "",
        name: "Conflicting",
        status: "Draft",
        start: "2027-05-01",
        end: "2028-03-31",
      },
      schoolConfig().version,
    ),
  );
  access.command("GW-U001", {
    action: "setting",
    setting: { key: "year", value: "2027–28", version: schoolConfig().version },
    reason: "Start new academic year",
  });
  access.command("GW-U002", {
    action: "decide",
    id: access.snapshot().requests[0].id,
    approve: true,
  });
  assert.equal(records("2027–28").length, 0);
  assert.equal(records("2026–27"), rows);
  assert.equal(
    schoolConfig().academic.filter((y) => y.status === "Active").length,
    1,
  );
  assert.ok(readAudit(auditSchool, (e) => e.module === "settings").length >= 7);
});
