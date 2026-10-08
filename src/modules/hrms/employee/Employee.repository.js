import { Employee } from "../../../model/employee.model.js";

export class EmployeeRepository {
  async create(data, userId) {
    return await Employee.create({ ...data, createdBy: userId });
  }
}
