import UserModel from "../../model/user.model.js";

export class AuthRepository {
  async findOne(firstname) {
    return await UserModel.findOne({ firstname }).select(
      "+_id +email +password",
    );
  }

  async findById(userId) {
    return await UserModel.findById(userId).select("+_id +password");
  }

  async updatePassword(userId, hashedPassword) {
    return await UserModel.findByIdAndUpdate(
      userId,
      { $set: { password: hashedPassword } },
      { new: true },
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
      { new: true },
    );
  }
}
