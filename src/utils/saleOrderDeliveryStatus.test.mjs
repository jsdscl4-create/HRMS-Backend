import assert from "node:assert/strict";
import {
  SALE_ORDER_PARTIAL_DELIVERED,
  remainingForOrderLine,
  resolveSaleOrderDeliveryStatus,
} from "./saleOrderDeliveryStatus.js";

const order = {
  OrderCode: "000111",
  PostStatus: "Accepted",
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

assert.equal(
  remainingForOrderLine(
    "003368",
    { product: "e1", totalBox: 120, CancelBox: 120 },
    new Map(),
  ),
  120,
);

assert.equal(
  remainingForOrderLine(
    "003368",
    { product: "e1", totalBox: 120, CancelBox: 20 },
    new Map([["003368:e1", 50]]),
  ),
  70,
);

assert.equal(
  remainingForOrderLine(
    "004870",
    { product: "p1", totalBox: 774, CancelBox: 774 },
    new Map(),
  ),
  774,
);

const cancelledClosed = {
  OrderCode: "003368",
  OrderData: [
    { product: "p1", totalBox: 120, CancelBox: 0 },
    { product: "e1", totalBox: 120, CancelBox: 120 },
  ],
};

assert.equal(
  resolveSaleOrderDeliveryStatus(
    cancelledClosed,
    new Map([["003368:p1", 120]]),
  ),
  SALE_ORDER_PARTIAL_DELIVERED,
);

assert.equal(
  resolveSaleOrderDeliveryStatus(
    {
      OrderCode: "000001",
      PostStatus: "Deliverd",
      OrderData: [{ product: "p1", totalBox: 96 }],
    },
    new Map([["000001:p1", 48]]),
  ),
  SALE_ORDER_PARTIAL_DELIVERED,
);

assert.equal(
  resolveSaleOrderDeliveryStatus(
    {
      OrderCode: "000200",
      PostStatus: "Process",
      OrderData: [{ product: "p1", totalBox: 24 }],
    },
    new Map(),
  ),
  "Process",
);

assert.equal(
  resolveSaleOrderDeliveryStatus(
    {
      OrderCode: "004913",
      PostStatus: "Partial Delivered",
      OrderData: [{ product: "p1", totalBox: 12 }],
    },
    new Map([["004913:p1", 20]]),
  ),
  SALE_ORDER_PARTIAL_DELIVERED,
);

console.log("saleOrderDeliveryStatus tests passed");
