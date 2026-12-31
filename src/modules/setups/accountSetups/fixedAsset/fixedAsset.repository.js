import { notDeleted } from "../../../../utils/notDeleted.js";
// Register populate targets (model name = collection ref string).
import "../../userSetups/location/location.model.js";
import "../../userSetups/store/store.model.js";
import "../../productSetup/vendor/vendor.model.js";
import "../chartOfAccount/chartOfAccount.model.js";
import { FixedAsset } from "./fixedAsset.model.js";

const withDetails = (query) =>
  query
    .populate("Location", "code LocationName")
    .populate("Store", "code StoreName")
    .populate("Vendor", "code VendorName")
    .populate("DepreciationAccount", "AccountCode AccountName")
    .populate("AccumulatedDepreciationAccount", "AccountCode AccountName")
    .populate("createdBy", "firstname lastname");

export class FixedAssetRepository {
  async create(data, userId) {
    const [created] = await FixedAsset.create([
      { ...data, createdBy: userId, updatedBy: userId },
    ]);
    return created;
  }

  async findById(id) {
    return withDetails(FixedAsset.findOne({ _id: id, ...notDeleted })).lean();
  }

  async findAll() {
    return withDetails(
      FixedAsset.find({ ...notDeleted }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findLastFaCode() {
    return FixedAsset.findOne({
      AssetCode: { $regex: /^FA-\d+$/i },
      ...notDeleted,
    })
      .sort({ AssetCode: -1 })
      .select("AssetCode")
      .lean();
  }

  async findByAssetCode(assetCode) {
    return FixedAsset.findOne({
      AssetCode: String(assetCode || "").trim(),
      ...notDeleted,
    })
      .select("_id AssetCode")
      .lean();
  }

  async findActiveForDepreciation(ids = []) {
    const filter = {
      ...notDeleted,
      Status: "Active",
    };
    if (Array.isArray(ids) && ids.length) {
      filter._id = { $in: ids };
    }
    return withDetails(FixedAsset.find(filter).sort({ AssetCode: 1 })).lean();
  }

  async updateAfterDepreciation(id, patch, userId, session) {
    return FixedAsset.findOneAndUpdate(
      { _id: id, ...notDeleted },
      {
        $set: {
          ...patch,
          updatedBy: userId,
        },
      },
      { returnDocument: 'after', session: session ?? null },
    ).lean();
  }
}
