import assert from "node:assert/strict";
import {
  createUserSchema,
  updateUserSchema,
} from "./user.validation.js";

const locationId = "64b0f0f0f0f0f0f0f0f0f0f0";
const storeId = "64b0f0f0f0f0f0f0f0f0f0f1";
const userId = "64b0f0f0f0f0f0f0f0f0f0f2";

const createdEmpty = createUserSchema.safeParse({
  firstname: "coaoptional",
  password: "secret",
  userType: "User",
  Location: [locationId],
  Store: [storeId],
  ChartOfAccounts: [],
});
assert.equal(
  createdEmpty.success,
  true,
  createdEmpty.success ? "" : createdEmpty.error.issues[0]?.message,
);
assert.deepEqual(createdEmpty.data.ChartOfAccounts, []);

const createdMissing = createUserSchema.safeParse({
  firstname: "coaoptional2",
  password: "secret",
  userType: "User",
  Location: [locationId],
  Store: [storeId],
});
assert.equal(
  createdMissing.success,
  true,
  createdMissing.success ? "" : createdMissing.error.issues[0]?.message,
);

const updatedEmpty = updateUserSchema.safeParse({
  userId,
  ChartOfAccounts: [],
});
assert.equal(
  updatedEmpty.success,
  true,
  updatedEmpty.success ? "" : updatedEmpty.error.issues[0]?.message,
);
assert.deepEqual(updatedEmpty.data.ChartOfAccounts, []);

const updatedWithoutAccounts = updateUserSchema.safeParse({
  userId,
  firstname: "keepcoa",
});
assert.equal(
  updatedWithoutAccounts.success,
  true,
  updatedWithoutAccounts.success
    ? ""
    : updatedWithoutAccounts.error.issues[0]?.message,
);
assert.equal(
  Object.prototype.hasOwnProperty.call(
    updatedWithoutAccounts.data,
    "ChartOfAccounts",
  ),
  false,
);

console.log("userChartOfAccountsOptional.test.mjs passed");
