import { Attandance } from "../../reports/accountReports/bookerAttendance/bookerAttendance.model.js";

export class AttandanceRepository {
  findOneByUniqueKey(date, markingType, UserId) {
    return Attandance.findOne({ date, markingType, UserId });
  }

  create(payload) {
    return Attandance.create(payload);
  }

  findAll() {
    return Attandance.find();
  }

  findByUserAndDate(UserId, date) {
    return Attandance.find({ UserId, date }).lean();
  }

  findPendingExtract() {
    return Attandance.find({ location: { $exists: false } });
  }

  findSortedWithLocation(startDate, endDate) {
    return Attandance.find({
      date: { $gte: startDate, $lte: endDate },
      location: { $exists: true },
    });
  }

  updateById(id, body) {
    return Attandance.findByIdAndUpdate(id, body, { returnDocument: 'after' });
  }
}

export const attandanceRepository = new AttandanceRepository();
