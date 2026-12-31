import { CompanyPolicy } from "../../../model/companyPolicy.model.js";

export class CompanyPolicyRepository {
  async create() {
    return await CompanyPolicy.create({});
  }

  async findOne() {
    return await CompanyPolicy.findOne();
  }

  async updateById(data) {
    return await CompanyPolicy.findByIdAndUpdate(data._id, data.data, {
      returnDocument: 'after',
      runValidators: true,
    });
  }
}
