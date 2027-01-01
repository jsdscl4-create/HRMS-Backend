import test from "node:test";
import assert from "node:assert/strict";
import {
  fillEmptyMainAccountNarration,
  orderPaymentVoucherLines,
  orderReceiptVoucherLines,
} from "./voucherLineOrder.js";

const cash = "cash-main";
const party = "party-acc";

test("copies first table narration onto empty cash/bank main line", () => {
  const rows = fillEmptyMainAccountNarration(
    [
      { Account: party, Credit: 100, Narration: "Cash received from Ali" },
      { Account: cash, Debit: 100, Narration: "" },
    ],
    cash,
  );
  assert.equal(rows[1].Narration, "Cash received from Ali");
  assert.equal(rows[0].Narration, "Cash received from Ali");
});

test("keeps main narration when remarks or received-from already filled it", () => {
  const rows = fillEmptyMainAccountNarration(
    [
      { Account: party, Credit: 100, Narration: "Line narration" },
      { Account: cash, Debit: 100, Narration: "Header remark" },
    ],
    cash,
  );
  assert.equal(rows[1].Narration, "Header remark");
});

test("receipt order fills empty main debit narration from first credit line", () => {
  const rows = orderReceiptVoucherLines(
    [
      { Account: cash, Debit: 250, Credit: 0, Narration: "" },
      { Account: party, Debit: 0, Credit: 250, Narration: "INV-1 received" },
    ],
    cash,
  );
  assert.equal(rows[0].Account, party);
  assert.equal(rows[1].Account, cash);
  assert.equal(rows[1].Narration, "INV-1 received");
});

test("payment order fills empty main credit narration from first debit line", () => {
  const rows = orderPaymentVoucherLines(
    [
      { Account: cash, Debit: 0, Credit: 80, Narration: "" },
      { Account: party, Debit: 80, Credit: 0, Narration: "Paid vendor bill" },
    ],
    cash,
  );
  assert.equal(rows[0].Account, party);
  assert.equal(rows[1].Account, cash);
  assert.equal(rows[1].Narration, "Paid vendor bill");
});
