import UserModel from "../../model/userModel.js";
import { THIRTY_DAYS } from "../../utils/index.js";

export class AuthRepository {
  async findOne(firstname) {
    return await UserModel.findOne({ firstname }).select(
      "+_id +email +password",
    );
  }
  async createRefreshToken(data) {
    const { userId, token } = data;
    console.log("token", token);
    return await UserModel.findByIdAndUpdate(
      userId,
      {
        $set: {
          refreshToken: token,
          refreshTokenExpiresAt: new Date(Date.now() + THIRTY_DAYS),
        },
      },
      { new: true },
    );
  }
}
