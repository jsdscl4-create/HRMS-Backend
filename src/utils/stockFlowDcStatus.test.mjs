import assert from "node:assert/strict";
import { dcCountsInStockFlow } from "./stockFlow.js";

assert.equal(dcCountsInStockFlow("Pending"), true);
assert.equal(dcCountsInStockFlow("Delivered"), true);
assert.equal(dcCountsInStockFlow("Deliverd"), true);
assert.equal(dcCountsInStockFlow("Invoiced"), true);
assert.equal(dcCountsInStockFlow("Cancelled"), false);
assert.equal(dcCountsInStockFlow("False"), false);
assert.equal(dcCountsInStockFlow(""), false);

console.log("stockFlowDcStatus.test.mjs passed");
