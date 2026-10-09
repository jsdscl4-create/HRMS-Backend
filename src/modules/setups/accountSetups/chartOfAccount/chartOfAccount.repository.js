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
    return await ChartOfAccount.findById(_id);
  }

  async findDetailedById(_id) {
    return await withParents(ChartOfAccount.findById(_id)).lean();
  }

  async updateById(data) {
    return await ChartOfAccount.findByIdAndUpdate(
      data?._id,
      {
        AccountName: data?.AccountName,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async deleteById(data) {
    return await ChartOfAccount.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { new: true },
    );
  }

  async findAll() {
    return await withParents(
      ChartOfAccount.find({ softDelete: false }).sort({ createdAt: -1 }),
    ).lean();
  }

  async findStage4() {
    return await withParents(
      ChartOfAccount.find({
        Stage: "4",
        isActive: { $ne: false },
        softDelete: false,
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
