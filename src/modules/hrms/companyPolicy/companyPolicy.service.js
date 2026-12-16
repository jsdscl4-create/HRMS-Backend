import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { CompanyPolicyRepository } from "./companyPolicy.repository.js";

const companyPolicyRepository = new CompanyPolicyRepository();

const isPlainObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype;

// { a: { b: 1 } } -> { "a.b": 1 }  so $set only touches the sent keys
// (unknown / future fields inside a section are not wiped). Arrays stay whole.
const flatten = (object, prefix = "") =>
  Object.entries(object).reduce((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value)) Object.assign(acc, flatten(value, path));
    else acc[path] = value;
    return acc;
  }, {});

// Singleton: first read creates the document with schema defaults.
export const fetchCompanyPolicyService = async () => {
  let data = await companyPolicyRepository.findOne();
  if (!data) data = await companyPolicyRepository.create();
  return data;
};

export const updateCompanyPolicyService = async (body, userId) => {
  const { _id, ...sections } = body;
  const existing =
    (await companyPolicyRepository.findOne()) ??
    (await companyPolicyRepository.create());
  if (_id && String(existing._id) !== String(_id))
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.companyPolicyNotFound);

  return await companyPolicyRepository.updateById({
    _id: existing._id,
    data: { ...flatten(sections), updatedBy: userId },
  });
};
