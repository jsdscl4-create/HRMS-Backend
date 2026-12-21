import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildVoucherLine } from "../src/modules/administrative/costing/costing.helpers.js";

const product = "6aeeed65e5a03051505f336b";
const store = "6854ed7af31562c89609436d";

describe("costing rate fallback", () => {
  it("uses avgRate when product+store average is present", () => {
    const line = buildVoucherLine(
      product,
      6,
      {
        [`${product}_${store}`]: {
          product,
          Store: store,
          ratePerBox: 178.318,
          openingQty: 12,
          openingValue: 2139.816,
          purchaseQty: 0,
          purchaseValue: 0,
        },
      },
      store,
      {},
      {},
      { [product]: 404.12 },
    );

    assert.equal(line.missingRate, false);
    assert.equal(line.rate, 178.318);
    assert.equal(line.cost, 1069.908);
  });

  it("uses SKU TPPurchase when avgRate is missing", () => {
    const line = buildVoucherLine(
      product,
      6,
      {},
      store,
      {},
      {},
      { [product]: 404.12 },
    );

    assert.equal(line.missingRate, false);
    assert.equal(line.rate, 404.12);
    assert.equal(line.cost, 2424.72);
    assert.equal(line.openingQty, 0);
    assert.equal(line.purchaseQty, 0);
  });

  it("keeps missingRate when avgRate and TPPurchase are both missing", () => {
    const line = buildVoucherLine(product, 6, {}, store, {}, {}, {});

    assert.equal(line.missingRate, true);
    assert.equal(line.rate, 0);
    assert.equal(line.cost, 0);
  });
});
