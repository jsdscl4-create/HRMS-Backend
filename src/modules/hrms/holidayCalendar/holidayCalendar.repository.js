import { HolidayCalendar } from "../../../model/holidayCalendar.model.js";
import { notDeleted } from "../../../utils/notDeleted.js";

export class HolidayCalendarRepository {
  async create(data, userId) {
    return await HolidayCalendar.create({ ...data, createdBy: userId });
  }
  async findById(_id) {
    return await HolidayCalendar.findById(_id);
  }
  async updateById(data) {
    return await HolidayCalendar.findByIdAndUpdate(data?._id, {
      ...data,
      createdBy: data?.userId,
    });
  }

  async deleteById(data) {
    return await HolidayCalendar.findByIdAndUpdate(data?._id, {
      softDelete: true,
      createdBy: data?.userId,
    });
  }

  async findAll() {
    return await HolidayCalendar.find(notDeleted)
      .populate("createdBy", "firstname")
      .sort({ createdAt: -1 })
      .lean();
  }
}
