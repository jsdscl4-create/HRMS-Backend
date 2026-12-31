import dotenv from "dotenv";
import mongoose from "mongoose";
import assert from "node:assert/strict";
import "../config/bootstrap.js";
import { DistrbutorInvoice } from "../modules/distributor/saleInvoice/saleInvoice.model.js";
import { SalesInvoice } from "../modules/transactions/saleInvoice/salesInvoice.model.js";
import { stampVoucherStoresFromInvoice } from "./salesInvoiceVoucherStore.js";
import { idHex } from "./objectId.js";

dotenv.config();
await mongoose.connect(process.env.MONGO_URI);

const storeOf = (value) => idHex(value) || String(value || "");

try {
  const dsi = await DistrbutorInvoice.findOne({ DitributorInvoiceCode: "005473" })
    .select("Store DitributorInvoiceCode")
    .lean();
  const si = await SalesInvoice.findOne({ SalesInvoice: "005473" })
    .select("Store SalesInvoice")
    .lean();

  assert.ok(dsi, "DSI 005473 must exist");
  assert.ok(si, "SI 005473 must exist so the collision is real");
  const dsiStore = storeOf(dsi.Store);
  const siStore = storeOf(si.Store);
  assert.ok(dsiStore, "DSI store is required");
  assert.notEqual(
    dsiStore,
    siStore,
    "fixture needs different SI and DSI stores",
  );

  const dslVoucher = {
    VoucherType: "DSL",
    VoucherNumber: "DSL005473",
    Ref: "005473",
    VoucharData: [
      { Account: "acc-1", Debit: 10, store: siStore },
      { Account: "acc-2", Credit: 10, store: siStore },
    ],
  };

  await stampVoucherStoresFromInvoice(dslVoucher);
  for (const line of dslVoucher.VoucharData) {
    assert.equal(
      storeOf(line.store),
      dsiStore,
      "DSL voucher lines must take store from the distributor invoice",
    );
  }

  const slVoucher = {
    VoucherType: "SL",
    VoucherNumber: "SL005473",
    Ref: "005473",
    VoucharData: [
      { Account: "acc-1", Debit: 10, store: dsiStore },
      { Account: "acc-2", Credit: 10, store: dsiStore },
    ],
  };
  await stampVoucherStoresFromInvoice(slVoucher);
  for (const line of slVoucher.VoucharData) {
    assert.equal(
      storeOf(line.store),
      siStore,
      "SL voucher lines must still take store from the sales invoice",
    );
  }

  console.log("dsiVoucherStore.test.mjs passed");
} finally {
  await mongoose.disconnect();
}
