import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";

export class VoucherUploadRepository {
  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId).select("userCloseMonth").lean();
    return user?.userCloseMonth || [];
  }

  async findLastNumber(voucherType, prefix, session) {
    return findMaxNumericCode(Voucher, "VoucherNumber", {
      filter: { VoucherType: voucherType },
      prefix,
      session,
    });
  }

  async findByNumber(voucherNumber, session) {
    return Voucher.findOne({ VoucherNumber: voucherNumber })
      .session(session ?? null)
      .lean();
  }

  async create(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }
}
