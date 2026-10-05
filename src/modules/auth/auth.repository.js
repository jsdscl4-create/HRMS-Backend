import UserModel from "../../model/user.model.js";

export class AuthRepository {
  async findOne(firstname) {
    return await UserModel.findOne({ firstname }).select(
      "+_id +email +password",
    );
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
