import "../../distributorSetups/priceList/priceList.model.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { Slab } from "./slab.model.js";

export class SlabRepository {
  async create(data) {
    const { userId, ...fields } = data;
    return await Slab.create({ ...fields, createdBy: userId });
  }

  async findById(_id) {
    return await Slab.findOne({ _id, ...notDeleted }).populate(
      "priceList",
      "PriceListName PriceListNumber",
    );
  }

  // is price list ka chalta hua (delete na hua) slab
  async findByPriceList(priceList) {
    return await Slab.findOne({ priceList, ...notDeleted }).lean();
  }

  async updateById(data) {
    const { _id, userId, ...fields } = data;
    return await Slab.findByIdAndUpdate(
      _id,
      { ...fields, updatedBy: userId },
      { returnDocument: 'after', runValidators: true },
    );
  }

  async deleteById(data) {
    return await Slab.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        updatedBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async findAll() {
    return await Slab.find()
      .populate("priceList", "PriceListName PriceListNumber")
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
