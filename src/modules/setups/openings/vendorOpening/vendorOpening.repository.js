import mongoose from "mongoose";
import { VendorOpening } from "./vendorOpening.model.js";
import { REFS } from "../../../../model/user.model.js";

const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

const withCreator = (query) => query.populate("createdBy", "firstname")
  .populate({ path: "VendorData.Store", model: REFS.store })
  .populate({ path: "VendorData.Vendor", model: REFS.vendor });

export class VendorOpeningRepository {
  async create(data) {
    return await VendorOpening.create({
      DateStart: data?.DateStart,
      DateEnd: data?.DateEnd,
      VendorData: data?.VendorData,
      Status: data?.Status,
      createdBy: data?.userId,
    });
  }

  async findById(_id) {
    return await VendorOpening.findById(_id);
  }

  async findDetailedById(_id) {
    return await withCreator(VendorOpening.findById(_id)).lean();
  }

  async updateById(data) {
    return await VendorOpening.findByIdAndUpdate(
      data?._id,
      {
        DateStart: data?.DateStart,
        DateEnd: data?.DateEnd,
        VendorData: data?.VendorData,
        Status: data?.Status,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async deleteById(data) {
    return await VendorOpening.findByIdAndUpdate(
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
      VendorOpening.find(notDeleted).sort({ _id: -1 }),
    ).lean();
  }
}
