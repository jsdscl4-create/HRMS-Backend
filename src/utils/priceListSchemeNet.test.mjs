import test from "node:test";
import assert from "node:assert/strict";
import {
  priceListLineNet,
  resolvedSchemeAmount,
  withComputedSchemeNet,
} from "./priceListSchemeNet.js";

const today = "2026-12-28";

const baseLine = {
  TPSale: 100,
  T0: 10,
  "Discount%": 0,
  IsSchemeRS: true,
  SchemeStartDate: "2026-12-01",
  SchemeEndDate: "2026-12-31",
  Scheme: 99,
};

test("scheme is claimable plus unclaimable and a missing side is 0", () => {
  assert.equal(
    resolvedSchemeAmount({
      IsSchemeRS: true,
      ClaimableScheme: 5,
      UnclaimableScheme: "",
      Scheme: 99,
    }),
    5,
  );
  assert.equal(
    resolvedSchemeAmount({
      IsSchemeRS: true,
      ClaimableScheme: "",
      UnclaimableScheme: 3,
      Scheme: 99,
    }),
    3,
  );
});

test("both claims empty keeps the manual scheme", () => {
  assert.equal(
    resolvedSchemeAmount({
      IsSchemeRS: true,
      ClaimableScheme: "",
      UnclaimableScheme: null,
      Scheme: 7,
    }),
    7,
  );
});

test("active scheme is subtracted once; claims are not applied again", () => {
  const net = priceListLineNet(
    {
      ...baseLine,
      ClaimableScheme: 4,
      UnclaimableScheme: 6,
    },
    { today },
  );
  // amount 90, scheme 10, active net 80. Old formula would also subtract 4+6.
  assert.equal(net, 80);
});

test("expired scheme leaves net at amount", () => {
  const net = priceListLineNet(
    {
      ...baseLine,
      SchemeStartDate: "2026-11-01",
      SchemeEndDate: "2026-11-30T18:00:00",
      ClaimableScheme: 4,
      UnclaimableScheme: 6,
    },
    { today },
  );
  assert.equal(net, 90);
});

test("not-started scheme leaves net at amount", () => {
  const net = priceListLineNet(
    {
      ...baseLine,
      SchemeStartDate: "2026-12-29T08:00:00",
      SchemeEndDate: "2027-01-15",
      ClaimableScheme: 4,
      UnclaimableScheme: 6,
    },
    { today },
  );
  assert.equal(net, 90);
});

test("discount still applies after the dated scheme amount", () => {
  const net = priceListLineNet(
    {
      ...baseLine,
      "Discount%": 10,
      ClaimableScheme: 4,
      UnclaimableScheme: 6,
    },
    { today },
  );
  assert.equal(net, 72);
});

test("computed line stores the claim sum in Scheme", () => {
  const line = withComputedSchemeNet(
    {
      ...baseLine,
      ClaimableScheme: 4,
      UnclaimableScheme: 6,
    },
    { today },
  );
  assert.equal(line.Scheme, 10);
  assert.equal(line.Net, 80);
  assert.equal(line.ClaimableScheme, 4);
  assert.equal(line.UnclaimableScheme, 6);
});
