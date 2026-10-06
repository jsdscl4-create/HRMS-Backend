import { LeaveType } from "../../model/leaveType.model.js";

export class LeaveTypeRepository {
  async saveLeaveType(data, userId) {
    return await LeaveType.create( ...data, createdBy: userId );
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
      { new: true },
    );
  }
  async findAll() {
    return await LeaveType.find({ softDelete: false })
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
