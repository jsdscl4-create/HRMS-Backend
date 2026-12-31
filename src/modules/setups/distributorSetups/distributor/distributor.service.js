import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { addCodes, getNextCode } from "../../../../utils/nextCode.js";
import { withHashedPassword } from "../../../../utils/password.js";
import { loadUserAccess } from "../../../../utils/userAccess.js";
import {
  backfillDistributorsAdvanceDiscountPolicy,
  ensureZeroPercentPolicyId,
} from "../advanceDiscountPolicy/advanceDiscountPolicy.service.js";
import { DistributorRepository } from "./distributor.repository.js";

const distributorRepository = new DistributorRepository();

const PASSWORD_FIELD = "Password";

// addCodes `code` field lagata hai; distributor me woh DistrbutorSystemCode hai
const withSystemCode = ({ code, ...rest }) => ({
  ...rest,
  DistrbutorSystemCode: code,
});

const withDefaultAdvanceDiscountPolicy = async (data) => {
  if (data?.advanceDiscountPolicy) return data;
  const zeroPolicyId = await ensureZeroPercentPolicyId();
  if (!zeroPolicyId) return data;
  return { ...data, advanceDiscountPolicy: zeroPolicyId };
};

/** Price List is writable only when the logged-in user is isBoss. */
const withoutPriceListUnlessBoss = async (data, userId) => {
  const access = await loadUserAccess(userId);
  if (access?.isBoss === true) return data;
  if (!data || typeof data !== "object") return data;
  const next = { ...data };
  delete next.PriceList;
  return next;
};

export const createDistributorService = async (data, userId) => {
  // model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await distributorRepository.findLastCode();
  const DistrbutorSystemCode = getNextCode(lastCode);
  const scoped = await withoutPriceListUnlessBoss(data, userId);
  const withPolicy = await withDefaultAdvanceDiscountPolicy(scoped);
  const doc = await withHashedPassword(
    { ...withPolicy, DistrbutorSystemCode },
    PASSWORD_FIELD,
  );
  return await distributorRepository.create(doc, userId);
};

export const bulkCreateDistributorService = async (data, userId) => {
  const names = data.entries.map((e) => e.DistrbutorName);
  const existing = await distributorRepository.findByNames(names);
  if (existing.length)
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      `${labels.alreadyExists}: ${existing.map((e) => e.DistrbutorName).join(", ")}`,
    );
  const lastCode = await distributorRepository.findLastCode();
  const zeroPolicyId = await ensureZeroPercentPolicyId();
  const access = await loadUserAccess(userId);
  const docs = await Promise.all(
    addCodes(data.entries, lastCode)
      .map(withSystemCode)
      .map((entry) => {
        const next = { ...entry };
        if (access?.isBoss !== true) delete next.PriceList;
        return withHashedPassword(
          {
            ...next,
            advanceDiscountPolicy:
              next.advanceDiscountPolicy || zeroPolicyId || undefined,
          },
          PASSWORD_FIELD,
        );
      }),
  );
  return await distributorRepository.createMany(docs, userId);
};

export const updateDistributorService = async (data, userId) => {
  const { distributorId, ...rest } = data;
  const record = await distributorRepository.findById(distributorId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  const scoped = await withoutPriceListUnlessBoss(rest, userId);
  const fields = await withHashedPassword(scoped, PASSWORD_FIELD);
  return await distributorRepository.updateById(distributorId, fields, userId);
};

export const deleteDistributorService = async (data, userId) => {
  const { distributorId } = data;
  const record = await distributorRepository.findById(distributorId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.distributorNotFound);
  return await distributorRepository.deleteById(distributorId, userId);
};

export const distributorListService = async () => {
  const zeroPolicyId = await ensureZeroPercentPolicyId();
  await backfillDistributorsAdvanceDiscountPolicy(zeroPolicyId);
  return await distributorRepository.findAll();
};

export const distributorOptionsService = async (params = {}) => {
  return await distributorRepository.findOptions(params);
};
