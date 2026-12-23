import assert from "node:assert/strict";
import {
  SALE_ORDER_PARTIAL_DELIVERED,
  resolveSaleOrderDeliveryStatus,
} from "./saleOrderDeliveryStatus.js";

const order = {
  OrderCode: "000111",
  OrderData: [
    { product: "p1", totalBox: 10 },
    { product: "p2", totalBox: 4 },
  ],
};

assert.equal(
  resolveSaleOrderDeliveryStatus(order, new Map()),
  "Accepted",
);

assert.equal(
  resolveSaleOrderDeliveryStatus(
    order,
    new Map([
      ["000111:p1", 4],
    ]),
  ),
  SALE_ORDER_PARTIAL_DELIVERED,
);

assert.equal(
  resolveSaleOrderDeliveryStatus(
    order,
    new Map([
      ["000111:p1", 10],
      ["000111:p2", 4],
    ]),
  ),
  "Delivered",
);

assert.equal(
  resolveSaleOrderDeliveryStatus(
    order,
    new Map([
      ["000111:p1", 10],
    ]),
  ),
  SALE_ORDER_PARTIAL_DELIVERED,
);

console.log("saleOrderDeliveryStatus tests passed");
