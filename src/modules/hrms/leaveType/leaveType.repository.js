import { LeaveType } from "../../../model/leaveType.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";

export class LeaveTypeRepository {
  async create(data, userId) {
    return await LeaveType.create({ ...data, createdBy: userId });
  }

  async findById(_id) {
    return await LeaveType.findById(_id);
  }

  async updateById(data) {
    return await LeaveType.findByIdAndUpdate(data?._id, {
      ...data,
      createdBy: data?.userId,
    });
  }

  async deleteById(data) {
    return await LeaveType.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }
  async findAll() {
    return await LeaveType.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
