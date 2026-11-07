import { toObjectId } from "../../../../utils/objectId.js";
import { notDeleted } from "../../../../utils/notDeleted.js";
import { ChartOfAccount } from "./chartOfAccount.model.js";

const withParents = (query) =>
  query
    .populate("Stage1")
    .populate({ path: "Stage2", populate: { path: "Stage1" } })
    .populate({
      path: "Stage3",
      populate: [
        { path: "Stage1" },
        { path: "Stage2", populate: { path: "Stage1" } },
      ],
    })
    .populate("createdBy", "firstname");

export class ChartOfAccountRepository {
  async create(data) {
    return await ChartOfAccount.create({ ...data, createdBy: data?.userId });
  }

  async findById(_id) {
    const objectId = toObjectId(_id);
    if (!objectId) return null;
    return await ChartOfAccount.findById(objectId);
  }

  async findDetailedById(_id) {
    const objectId = toObjectId(_id);
    if (!objectId) return null;
    return await withParents(ChartOfAccount.findById(objectId)).lean();
  }

  async updateById(data) {
    const objectId = toObjectId(data?._id);
    if (!objectId) return null;
    return await ChartOfAccount.findByIdAndUpdate(
      objectId,
      {
        AccountName: data?.AccountName,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async deleteById(data) {
    const objectId = toObjectId(data?._id);
    if (!objectId) return null;
    return await ChartOfAccount.findByIdAndUpdate(
      objectId,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async findAll() {
    return await withParents(
      ChartOfAccount.find().sort({ createdAt: -1 }),
    ).lean();
  }

  async findStage4() {
    return await withParents(
      ChartOfAccount.find({
        Stage: "4",
        isActive: { $ne: false },
        ...notDeleted,
      }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findLastStage1() {
    return await ChartOfAccount.findOne({ Stage: "1" }).sort({ _id: -1 });
  }

  async findLastByMasterCode(masterCode) {
    return await ChartOfAccount.findOne({ masterCode }).sort({ _id: -1 });
  }
}
