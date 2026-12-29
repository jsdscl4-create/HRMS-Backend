import assert from "node:assert/strict";
import { describe, it } from "node:test";
import mongoose from "mongoose";
import {
  resolveVoucherAmount,
  voucherAmountExpr,
} from "../src/utils/voucherAmount.js";

describe("resolveVoucherAmount", () => {
  it("reads a debit string that has a trailing space", () => {
    assert.equal(resolveVoucherAmount("2444.15 "), 2444.15);
  });

  it("reads comma amounts and plain numbers", () => {
    assert.equal(resolveVoucherAmount("1,977.79"), 1977.79);
    assert.equal(resolveVoucherAmount(366), 366);
  });

  it("returns 0 for blank or invalid amounts", () => {
    assert.equal(resolveVoucherAmount(""), 0);
    assert.equal(resolveVoucherAmount(null), 0);
    assert.equal(resolveVoucherAmount("abc"), 0);
  });
});

describe("voucherAmountExpr", () => {
  it("converts a trailing-space debit inside Mongo aggregation", async () => {
    await mongoose.connect("mongodb://127.0.0.1:27017/JafferSons");
    try {
      const [row] = await mongoose.connection.db
        .aggregate([
          {
            $documents: [
              { Debit: "2444.15 " },
              { Debit: "1,977.79" },
              { Debit: 366 },
            ],
          },
          {
            $group: {
              _id: null,
              total: { $sum: voucherAmountExpr("$Debit") },
            },
          },
        ])
        .toArray();

      assert.equal(row.total, 2444.15 + 1977.79 + 366);
    } finally {
      await mongoose.disconnect();
    }
  });
});
