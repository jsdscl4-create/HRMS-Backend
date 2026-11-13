import { Distributor } from "../distributor/distributor.model.js";
import { AdvanceDiscountPolicyRepository } from "./advanceDiscountPolicy.repository.js";

const advanceDiscountPolicyRepository = new AdvanceDiscountPolicyRepository();

export const ensureZeroPercentPolicyId = async () => {
  await advanceDiscountPolicyRepository.upsertDefaults();
  const zero = await advanceDiscountPolicyRepository.findByValue(0);
  return zero?._id ? String(zero._id) : null;
};

export const backfillDistributorsAdvanceDiscountPolicy = async (
  zeroPolicyId,
) => {
  if (!zeroPolicyId) return;
  await Distributor.updateMany(
    {
      $or: [
        { advanceDiscountPolicy: { $exists: false } },
        { advanceDiscountPolicy: null },
        { advanceDiscountPolicy: "" },
      ],
    },
    { $set: { advanceDiscountPolicy: zeroPolicyId } },
  );
};

export const advanceDiscountPolicyListService = async () => {
  const zeroPolicyId = await ensureZeroPercentPolicyId();
  await backfillDistributorsAdvanceDiscountPolicy(zeroPolicyId);
  return await advanceDiscountPolicyRepository.findActiveSorted();
};
