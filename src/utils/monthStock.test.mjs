import test from "node:test";
import assert from "node:assert/strict";
import { monthRangeFromDate, monthStockShortfalls } from "./monthStock.js";

test("DC date picks that month and year", () => {
  assert.deepEqual(monthRangeFromDate("2026-12-28"), {
    startDate: "2026-12-01",
    endDate: "2026-12-31",
  });
});

test("required boxes above month remaining are short", () => {
  const short = monthStockShortfalls({
    grouped: [
      {
        productId: "6999453b09cb48ddde7ede8d",
        productName: "ECLARES RS-05 (50X24) BAG",
        required: 120,
      },
    ],
    remainingByProduct: new Map([["6999453b09cb48ddde7ede8d", 94]]),
    totalQtyByProduct: new Map([["6999453b09cb48ddde7ede8d", 94]]),
  });
  assert.equal(short.length, 1);
  assert.equal(short[0].monthRemaining, 94);
  assert.equal(short[0].required, 120);
});

test("required boxes within month remaining and total product can be cut", () => {
  const short = monthStockShortfalls({
    grouped: [
      {
        productId: "6999453b09cb48ddde7ede8d",
        productName: "ECLARES RS-05 (50X24) BAG",
        required: 94,
      },
    ],
    remainingByProduct: new Map([["6999453b09cb48ddde7ede8d", 94]]),
    totalQtyByProduct: new Map([["6999453b09cb48ddde7ede8d", 94]]),
  });
  assert.equal(short.length, 0);
});

test("month remaining alone is not enough when total product is short", () => {
  const short = monthStockShortfalls({
    grouped: [
      {
        productId: "6999453b09cb48ddde7ede8d",
        productName: "ECLARES RS-05 (50X24) BAG",
        required: 100,
      },
    ],
    remainingByProduct: new Map([["6999453b09cb48ddde7ede8d", 200]]),
    totalQtyByProduct: new Map([["6999453b09cb48ddde7ede8d", 94]]),
  });
  assert.equal(short.length, 1);
  assert.equal(short[0].totalProductQty, 94);
});
