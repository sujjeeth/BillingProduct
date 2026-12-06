// The independent fixture runs in this test file's isolated Node worker.
Object.assign(process.env, {
  NODE_ENV: "development",
  NEXT_PUBLIC_DEMO_STAFF_ID: "GW-U002",
});
