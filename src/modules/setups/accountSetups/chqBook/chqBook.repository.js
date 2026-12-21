import mongoose from "mongoose";
import { ChartOfAccount } from "../chartOfAccount/chartOfAccount.model.js";
import { ChqBook } from "./chqBook.model.js";

const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

const withBank = (query) =>
  query.populate("Bank").populate("createdBy", "firstname");

export class ChqBookRepository {
  async create(data) {
    const { userId, ...rest } = data || {};
    return await ChqBook.create({ ...rest, createdBy: userId });
  }

  async findById(_id) {
    return await ChqBook.findById(_id);
  }

  async findByIdForUpdate(_id, session) {
    return await ChqBook.findById(_id).session(session);
  }

  async findDetailedById(_id) {
    return await withBank(ChqBook.findById(_id)).lean();
  }

  async findBankById(_id) {
    return await ChartOfAccount.findById(_id);
  }

  async updateById(data) {
    return await ChqBook.findByIdAndUpdate(
      data?._id,
      {
        Bank: data?.Bank,
        Prefix: data?.Prefix,
        CheuquesStart: data?.CheuquesStart,
        CheuquesEnd: data?.CheuquesEnd,
        ...(data?.Status !== undefined ? { Status: data.Status } : {}),
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async deleteById(data) {
    return await ChqBook.findByIdAndUpdate(
      data?._id,
      {
        softDelete: true,
        createdBy: data?.userId,
      },
      { returnDocument: 'after' },
    );
  }

  async addCheques(data) {
    return await ChqBook.findByIdAndUpdate(
      data?._id,
      {
        $push: { Cheuques: data?.Cheuques },
        $set: { Status: data?.Status, createdBy: data?.userId },
      },
      { returnDocument: 'after' },
    );
  }

  async updateCheques(data) {
    const options = { returnDocument: 'after' };
    if (data?.session) options.session = data.session;
    return await ChqBook.findByIdAndUpdate(
      data?._id,
      {
        Cheuques: data?.Cheuques,
        Status: data?.Status,
        createdBy: data?.userId,
      },
      options,
    );
  }

  async findAll() {
    return await withBank(
      ChqBook.find(notDeleted).sort({ createdAt: -1 }),
    ).lean();
  }

  async findOpen() {
    return await withBank(
      ChqBook.find({ Status: "Chq Book Create", ...notDeleted }).sort({
        createdAt: -1,
      }),
    ).lean();
  }

  async findLastByBank(bankId) {
    return await withBank(
      ChqBook.findOne({ Bank: bankId, ...notDeleted }).sort({ _id: -1 }),
    ).lean();
  }
}
