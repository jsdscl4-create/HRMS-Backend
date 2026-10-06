import { Department } from "../../model/department.model.js";

export class DepartmentRepository {
  async saveDepartment(data) {
    return await Department.create({ ...data, createdBy: data?.userId });
  }

  async findById(_id) {
    return await Department.findById(_id);
  }

  async updateById(data) {
    return await Department.findByIdAndUpdate(data?._id, {
      name: data?.name,
      description: data?.description,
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
    return await Department.find({ softDelete: false })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
