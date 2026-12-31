import { EmployeeCode } from "../model/employeeCode.model.js";

export const EMPLOYEE_CODE_PREFIX = "EP-";

export const formatEmployeeCode = (seq) =>
  `${EMPLOYEE_CODE_PREFIX}${String(seq).padStart(3, "0")}`;
export const getNextSequence = async (key, session) => {
  const counter = await EmployeeCode.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, session },
  );
  return counter.seq;
};
