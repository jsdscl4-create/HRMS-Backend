import { Department } from "../../../model/department.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";

export class DepartmentRepository {
  async create(data) {
    return await Department.create({ ...data, createdBy: data?.userId });
  }

  async findById(_id) {
    return await Department.findById(_id);
  }

  async updateById(data) {
    return await Department.findByIdAndUpdate(data?._id, {
      ...data,
      createdBy: data?.userId,
    });
  }

  async deleteById(data) {
    return await Department.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }
  async findAll() {
    return await Department.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
