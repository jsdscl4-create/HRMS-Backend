import { OpeningBalanceRepository } from "./openingBalance.repository.js";

const openingBalanceRepository = new OpeningBalanceRepository();

export const createOpeningBalanceService = async (data, userId, session) => {
  const newOpeningBalance = await openingBalanceRepository.create(
    data,
    userId,
    session,
  );
  return newOpeningBalance;
};
