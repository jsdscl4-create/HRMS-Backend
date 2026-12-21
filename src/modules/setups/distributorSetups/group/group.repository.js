import mongoose from "mongoose";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { Group } from "./group.model.js";

export class GroupRepository {
  async create(data, userId) {
    return await Group.create({ ...data, createdBy: userId });
  }

  async createMany(docs, userId) {
    return await Group.insertMany(
      docs.map((d) => ({ ...d, createdBy: userId })),
    );
  }

  async findById(_id) {
    return await Group.findOne({ _id, ...notDeleted });
  }

  // jo naam pehle se maujood hain (deleted bhi, kyun ke naam unique hai)
  async findByNames(names) {
    return await Group.find(
      { GroupName: mongoose.trusted({ $in: names }) },
      { GroupName: 1 },
    ).lean();
  }

  // sab se aakhri banayi gayi entry ka code (deleted bhi count hoti hai taake code repeat na ho)
  async findLastCode() {
    const last = await Group.findOne({}, { code: 1 }).sort({ _id: -1 }).lean();
    return last?.code;
  }

  async updateById(_id, data, userId) {
    return await Group.findByIdAndUpdate(
      _id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async deleteById(_id, userId) {
    return await Group.findByIdAndUpdate(
      _id,
      { softDelete: true, updatedBy: userId },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Group.find(notDeleted)
      .populate("Zone", "code ZoneName")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
