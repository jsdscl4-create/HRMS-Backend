import assert from "node:assert/strict";
import {
  filterReportChartAccounts,
  isReportAccountAllowed,
  reportAssignedAccountIds,
} from "./userAccess.js";

const accounts = [
  { _id: "a1", AccountCode: "100" },
  { _id: "a2", AccountCode: "200" },
  { _id: "a3", AccountCode: "300" },
];

const boss = { isBoss: true, isSuperAdmin: true, ChartOfAccounts: [] };
const assigned = {
  isBoss: false,
  isSuperAdmin: false,
  ChartOfAccounts: ["a1", "a3"],
};
const empty = { isBoss: false, isSuperAdmin: false, ChartOfAccounts: [] };
const superAdminNotBoss = {
  isBoss: false,
  isSuperAdmin: true,
  ChartOfAccounts: [],
};

assert.equal(reportAssignedAccountIds(boss), null);
assert.deepEqual(
  filterReportChartAccounts(accounts, boss).map((row) => row._id),
  ["a1", "a2", "a3"],
);
assert.equal(isReportAccountAllowed("a2", boss), true);

assert.deepEqual(reportAssignedAccountIds(assigned), ["a1", "a3"]);
assert.deepEqual(
  filterReportChartAccounts(accounts, assigned).map((row) => row._id),
  ["a1", "a3"],
);
assert.equal(isReportAccountAllowed("a1", assigned), true);
assert.equal(isReportAccountAllowed("a2", assigned), false);

assert.deepEqual(reportAssignedAccountIds(empty), []);
assert.deepEqual(filterReportChartAccounts(accounts, empty), []);
assert.equal(isReportAccountAllowed("a1", empty), false);

assert.deepEqual(reportAssignedAccountIds(superAdminNotBoss), []);
assert.deepEqual(filterReportChartAccounts(accounts, superAdminNotBoss), []);
assert.equal(isReportAccountAllowed("a1", superAdminNotBoss), false);

console.log("reportChartAccountScope.test.mjs passed");
