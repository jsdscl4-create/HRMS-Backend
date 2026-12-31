import mongoose from "mongoose";
import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import {
  formatEmployeeCode,
  getNextSequence,
} from "../../../utils/getNextSequence.js";
import { buildOpeningBalances } from "../../../utils/index.js";
import { EmployeeRepository } from "./Employee.repository.js";

const employeeRepository = new EmployeeRepository();

export const createEmployeeService = async (data, userId) => {
  const session = await mongoose.startSession();

  try {
    let newEmployee;

    await session.withTransaction(async () => {
      const employeeCode = formatEmployeeCode(
        await getNextSequence("employeeCode", session),
      );
      newEmployee = await employeeRepository.create(
        { ...data, employeeCode },
        userId,
        session,
      );
      const docs = buildOpeningBalances(newEmployee, [], userId);
      if (docs.length) {
      }
    });

    return newEmployee;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(HTTP_STATUS.CONFLICT, error?.message);
  } finally {
    session.endSession();
  }
};
