import UserModel from "../../../../model/user.model.js";

export class UserRepository {
  async create(data, userId) {
    return await UserModel.create({ ...data, createdBy: userId });
  }
  async findByOne(firstname) {
    return await UserModel.findOne({ firstname });
  }
}
