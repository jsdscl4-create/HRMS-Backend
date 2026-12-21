import mongoose from "mongoose";
import { ClientOpening } from "./clientOpening.model.js";
import { REFS } from "../../../../model/user.model.js";

const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

const withCreator = (query) => query.populate("createdBy", "firstname")
  .populate({ path: "ClientData.store", model: REFS.store })
  .populate({ path: "ClientData.Client", model: REFS.customer });

export class ClientOpeningRepository {
  async create(data) {
    return await ClientOpening.create({
      DateStart: data?.DateStart,
      DateEnd: data?.DateEnd,
      ClientData: data?.ClientData,
      Status: data?.Status,
      createdBy: data?.userId,
    });
  }

  async findById(_id) {
    return await ClientOpening.findById(_id);
  }

  async findDetailedById(_id) {
    return await withCreator(ClientOpening.findById(_id)).lean();
  }

  async findActiveByDateRange(DateStart, DateEnd) {
    return await ClientOpening.findOne({
      DateStart,
      DateEnd,
      ...notDeleted,
    });
  }

  async appendClients(data) {
    return await ClientOpening.findByIdAndUpdate(
      data?._id,
      {
        $push: { ClientData: { $each: data?.ClientData || [] } },
        $set: { createdBy: data?.userId },
      },
      { returnDocument: 'after' },
    );
  }

  async updateById(data) {
    return await ClientOpening.findByIdAndUpdate(
      data?._id,
      {
        DateStart: data?.DateStart,
        DateEnd: data?.DateEnd,
        ClientData: data?.ClientData,
        Status: data?.Status,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async deleteById(data) {
    return await ClientOpening.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await withCreator(
      ClientOpening.find(notDeleted).sort({ _id: -1 }),
    ).lean();
  }
}
