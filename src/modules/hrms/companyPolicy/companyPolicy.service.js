import { CompanyPolicyRepository } from "./companyPolicy.repository.js";

const companyPolicyRepository = new CompanyPolicyRepository();

export const fetchCompanyPolicyService = async () => {
  let data = await companyPolicyRepository.findOne();
  if (!data) data = await companyPolicyRepository.create();
  return data;
};

export const updateCompanyPolicyService = async (_newData) => {
    let data = await companyPolicyRepository.findOne();
  if (data) {
    data = await companyPolicyRepository.updateById({
      _id: data._id,
      data: _newData,
    });
  }
  return data;
};
