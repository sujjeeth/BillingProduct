import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { State, Loading, Button } from "../src/components/ui/primitives";
import { ApiError } from "../src/lib/api";

test("restricted error states withhold the original confidential message", () => {
  for (const status of [401, 403]) {
    const html = renderToStaticMarkup(
      createElement(State, {
        title: "Student private data",
        error: new ApiError(status, "Private record"),
      }),
    );
    assert.match(html, /role="alert"/);
    assert.doesNotMatch(html, /private/i);
  }
});
test("recoverable errors announce a single explanation with a retry action", () => {
  const title = "Connection unavailable";
  const html = renderToStaticMarkup(
    createElement(State, { title, error: new Error(title), retry: () => {} }),
  );
  assert.equal(html.split(title).length, 2);
  assert.match(html, /Try again/);
});
test("table and dashboard skeletons expose one named loading status", () => {
  for (const layout of ["dashboard", "table"] as const) {
    const html = renderToStaticMarkup(
      createElement<{ layout: "dashboard" | "table" }>(Loading, { layout }),
    );
    assert.match(html, /role="status" aria-label="Loading financial records"/);
    assert.equal(html.split('role="status"').length, 2);
  }
});
test("pending actions remain disabled and do not default to form submission", () => {
  const html = renderToStaticMarkup(
    createElement(Button, { disabled: true, "aria-busy": true }, "Submitting"),
  );
  assert.match(html, /type="button"/);
  assert.match(html, /disabled=""/);
  assert.match(html, /aria-busy="true"/);
});
