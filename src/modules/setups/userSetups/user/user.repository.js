import mongoose from "mongoose";
import UserModel from "../../../../model/user.model.js";
import { Role } from "./userRole.model.js";

// purane users me softDelete field nahi hogi, is liye $ne: true use kiya hai.
// db.js me sanitizeFilter on hai jo $ne ko $eq me wrap kar deta hai, is liye trusted() zaroori hai
const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };
const firstnameCollation = { locale: "en", strength: 2 };

const freedFirstname = (firstname, id) => {
  const suffix = `__deleted__${String(id)}`;
  const base = String(firstname ?? "").trim();
  return `${base.slice(0, Math.max(0, 100 - suffix.length))}${suffix}`;
};

export class UserRepository {
  async create(data, session) {
    return await UserModel.create([{ ...data }], {
      session,
    });
  }

  async findByOne(firstname) {
    return await UserModel.findOne({ firstname });
  }

  /** Case-insensitive match, including soft-deleted users that still hold the unique name. */
  async findByFirstname(firstname, session = null) {
    const query = UserModel.findOne({
      firstname: String(firstname ?? "").trim(),
    }).collation(firstnameCollation);
    if (session) query.session(session);
    return await query.lean();
  }

  async releaseDeletedFirstname(_id, firstname, session = null) {
    return await UserModel.findByIdAndUpdate(
      _id,
      { firstname: freedFirstname(firstname, _id) },
      { returnDocument: 'after', session },
    );
  }

  async findById(_id) {
    return await UserModel.findOne({ _id, ...notDeleted });
  }

  async findAll() {
    return await UserModel.find({
      ...notDeleted,
      $or: [
        { firstname: mongoose.trusted({ $not: /^admin$/i }) },
        {
          isBoss: mongoose.trusted({
            $in: [true, "true", "True", "TRUE"],
          }),
        },
      ],
    })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }

  async updateById(_id, data, session) {
    return await UserModel.findByIdAndUpdate(_id, data, {
      returnDocument: 'after',
      runValidators: true,
      session,
    });
  }

  async deleteById(_id, _userId) {
    const user = await UserModel.findById(_id).lean();
    if (!user) return null;
    await Role.deleteMany({ userId: _id });
    await UserModel.findByIdAndDelete(_id);
    return user;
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
      {
        $set: { userId, permissions, updatedBy },
        $setOnInsert: { createdBy: updatedBy },
      },
      { returnDocument: 'after', upsert: true, session },
    );
  }
}
