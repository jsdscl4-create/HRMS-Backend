import { AdvanceDiscountPolicy } from "./advanceDiscountPolicy.model.js";

export const DEFAULT_ADVANCE_DISCOUNT_POLICIES = [
  { value: 0, label: "0%" },
  { value: 1, label: "1%" },
  { value: 1.5, label: "1.5%" },
];

export class AdvanceDiscountPolicyRepository {
  async upsertDefaults() {
    for (const policy of DEFAULT_ADVANCE_DISCOUNT_POLICIES) {
      await AdvanceDiscountPolicy.findOneAndUpdate(
        { value: policy.value },
        {
          $set: {
            label: policy.label,
            Status: "Active",
          },
          $setOnInsert: { value: policy.value },
        },
        { upsert: true, returnDocument: 'after' },
      );
    }
  }

  async findByValue(value) {
    return await AdvanceDiscountPolicy.findOne({ value }).lean();
  }

  async findActiveSorted() {
    return await AdvanceDiscountPolicy.find({ Status: "Active" })
      .sort({ value: 1 })
      .lean();
  }
}
