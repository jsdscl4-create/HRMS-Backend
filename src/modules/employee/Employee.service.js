import mongoose from "mongoose";
import { EmployeeRepository } from "./Employee.repository.js";
import { buildOpeningBalances } from "../../utils/index.js";
import { createOpeningBalanceService } from "../openingBalance/openingBalance.service.js";
import { AppError } from "../../errors/AppError.js";
import { HTTP_STATUS } from "../../constants/httpStatus.js";

const employeeRepository = new EmployeeRepository();

export const createEmployeeService = async (data, userId) => {
  const session = await mongoose.startSession();

  try {
    let newEmployee;
    await session.withTransaction(async () => {
      newEmployee = await employeeRepository.create(data, userId, session);
      const docs = buildOpeningBalances(newEmployee, [], userId);
      console.log("docs----->", docs);
      if (docs.length) {
        createOpeningBalanceService(docs, userId, session);
      }
    });
    return newEmployee;
  } catch (error) {
    session.endSession();
    throw new AppError(HTTP_STATUS.CONFLICT, error?.message);
  } finally {
    session.endSession();
  }
};
