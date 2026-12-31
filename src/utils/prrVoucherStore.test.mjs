import dotenv from "dotenv";
import mongoose from "mongoose";
import assert from "node:assert/strict";
import "../config/bootstrap.js";
import { PurchaseInvoice } from "../modules/transactions/purchaseInovice/purchaseInvoice.model.js";
import { PurchaseReturn } from "../modules/transactions/purchaseReturn/purchaseReturn.model.js";
import { stampVoucherStoresFromInvoice } from "./salesInvoiceVoucherStore.js";
import { idHex } from "./objectId.js";

dotenv.config();
await mongoose.connect(process.env.MONGO_URI);

const storeOf = (value) => idHex(value) || String(value || "");

try {
  const purchase = await PurchaseInvoice.findOne({ PurchaseInvoice: "0202" })
    .select("Store PurchaseInvoice")
    .lean();
  const purchaseReturn = await PurchaseReturn.findOne({ PurchaseReturn: "0202" })
    .select("Store PurchaseReturn")
    .lean();

  assert.ok(purchase, "PI 0202 must exist");
  assert.ok(purchaseReturn, "PR 0202 must exist so the collision is real");
  const purchaseStore = storeOf(purchase.Store);
  const returnStore = storeOf(purchaseReturn.Store);
  assert.ok(purchaseStore, "PI store is required");
  assert.ok(returnStore, "PR store is required");
  assert.notEqual(
    purchaseStore,
    returnStore,
    "fixture needs different PI and PR stores",
  );

  const prrVoucher = {
    VoucherType: "Prr",
    VoucherNumber: "Prr0202",
    Ref: "0202",
    VoucharData: [
      { Account: "acc-1", Debit: 10, store: purchaseStore },
      { Account: "acc-2", Credit: 10, store: purchaseStore },
    ],
  };

  await stampVoucherStoresFromInvoice(prrVoucher);
  for (const line of prrVoucher.VoucharData) {
    assert.equal(
      storeOf(line.store),
      returnStore,
      "Prr voucher lines must take store from the purchase return",
    );
  }

  const prVoucher = {
    VoucherType: "PR",
    VoucherNumber: "PR0202",
    Ref: "0202",
    VoucharData: [
      { Account: "acc-1", Debit: 10, store: returnStore },
      { Account: "acc-2", Credit: 10, store: returnStore },
    ],
  };

  await stampVoucherStoresFromInvoice(prVoucher);
  for (const line of prVoucher.VoucharData) {
    assert.equal(
      storeOf(line.store),
      purchaseStore,
      "PR voucher lines must take store from the purchase invoice",
    );
  }

  console.log("prrVoucherStore.test.mjs passed");
} finally {
  await mongoose.disconnect();
}
