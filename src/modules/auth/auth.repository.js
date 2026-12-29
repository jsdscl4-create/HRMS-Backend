import mongoose from "mongoose";
import UserModel from "../../model/user.model.js";

const escapeRegex = (value) =>
  String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export class AuthRepository {
  /** Login lookup — trim + case-insensitive; skip soft-deleted users. */
  async findOne(firstname) {
    const name = String(firstname ?? "").trim();
    if (!name) return null;
    return await UserModel.findOne({
      firstname: mongoose.trusted({
        $regex: `^${escapeRegex(name)}$`,
        $options: "i",
      }),
      softDelete: mongoose.trusted({ $ne: true }),
    }).select("+_id +email +password");
  }

  async findById(userId) {
    return await UserModel.findById(userId).select("+_id +password");
  }

  async updatePassword(userId, hashedPassword) {
    return await UserModel.findByIdAndUpdate(
      userId,
      { $set: { password: hashedPassword } },
      { returnDocument: 'after' },
    ).select("-password");
  }

  async createRefreshToken(data) {
    const { userId, token } = data;
    return await UserModel.findByIdAndUpdate(
      userId,
      {
        $set: {
          refreshToken: token,
          refreshTokenExpiresAt: new Date(Date.now()),
        },
      },
      { returnDocument: 'after' },
    );
  }
}
