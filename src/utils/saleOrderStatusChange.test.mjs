import assert from "node:assert/strict";
import { canUpdateSaleOrderStatus } from "./saleOrderStatusChange.js";

assert.equal(canUpdateSaleOrderStatus("Accepted", "Process"), true);
assert.equal(canUpdateSaleOrderStatus("Accepted", "Cancelled"), true);
assert.equal(canUpdateSaleOrderStatus("Process", "Off"), true);
assert.equal(canUpdateSaleOrderStatus("Process", "Cancelled"), true);
assert.equal(canUpdateSaleOrderStatus("Partial Delivered", "Off"), true);
assert.equal(canUpdateSaleOrderStatus("Partially Delivered", "Off"), true);
assert.equal(canUpdateSaleOrderStatus("Accepted", "Off"), false);
assert.equal(canUpdateSaleOrderStatus("Off", "Process"), false);
assert.equal(canUpdateSaleOrderStatus("Delivered", "Off"), false);
