import { OpeningBalance } from "../../model/openingBalance.model.js";

export class OpeningBalanceRepository {
  async create(data, userId, session) {
    return await OpeningBalance.create(
      { ...data, createdBy: userId },
      { session },
    );
  }
}
