import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCostingVoucherLine,
  getCostingRateInfo,
  lineCostFromRate,
} from "../src/modules/administrative/costing/costing.helpers.js";

const product = "6aeeed65e5a03051505f336b";
const store = "6854ed7af31562c89609436d";
const otherStore = "6854ed7af31562c89609436e";

describe("costing rate fallback", () => {
  it("uses avgRate when product+store average is present", () => {
    const line = buildCostingVoucherLine(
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

  it("uses any positive rate for the same product when the store rate is missing", () => {
    const info = getCostingRateInfo(
      {
        [`${product}_${otherStore}`]: {
          product,
          Store: otherStore,
          ratePerBox: 20,
        },
      },
      product,
      store,
    );
    assert.equal(info.ratePerBox, 20);
  });

  it("costs 0 when no positive rate exists", () => {
    const line = buildCostingVoucherLine(product, 6, {}, store, {}, {});

    assert.equal(line.missingRate, true);
    assert.equal(line.rate, 0);
    assert.equal(line.cost, 0);
  });

  it("PurchaseDiscountPer 10 on rate 100 x 2 boxes gives cost 180", () => {
    const { cost, netRate } = lineCostFromRate(100, 2, 10);
    assert.equal(cost, 180);
    assert.equal(netRate, 90);
  });
});
