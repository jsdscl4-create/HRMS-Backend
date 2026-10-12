import mongoose from "mongoose";
import UserModel from "../../../../model/user.model.js";
import { Role } from "./userRole.model.js";

// purane users me softDelete field nahi hogi, is liye $ne: true use kiya hai.
// db.js me sanitizeFilter on hai jo $ne ko $eq me wrap kar deta hai, is liye trusted() zaroori hai
const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

export class UserRepository {
  async create(data, session) {
    return await UserModel.create([{ ...data }], {
      session,
    });
  }

  async findByOne(firstname) {
    return await UserModel.findOne({ firstname });
  }

  async findById(_id) {
    return await UserModel.findOne({ _id, ...notDeleted });
  }

  async findAll() {
    return await UserModel.find({
      ...notDeleted,
      firstname: mongoose.trusted({ $not: /^admin$/i }),
    })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }

  async updateById(_id, data, session) {
    return await UserModel.findByIdAndUpdate(_id, data, {
      new: true,
      runValidators: true,
      session,
    });
  }

  async deleteById(_id, userId) {
    return await UserModel.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { new: true },
    );
  }

  // ---------- roles ----------
  async rolesCreate(data, session) {
    const [role] = await Role.create([data], { session });
    return role;
  }

  async findRoleByUserId(userId) {
    return await Role.findOne({ userId }).lean();
  }

  // user ka Role document update karo, agar nahi hai to bana do
  async rolesUpsert(data, session) {
    const { userId, permissions, updatedBy } = data;
    return await Role.findOneAndUpdate(
      { userId },
      { $set: { permissions, updatedBy }, $setOnInsert: { createdBy: updatedBy } },
      { new: true, upsert: true, session },
    );
  }
}
