import { notDeleted } from "../../../../utils/notDeleted.js";
import { Location } from "./location.model.js";

export class LocationRepository {
    async create(data) {
        return await Location.create({ ...data, createdBy: data?.userId });
    }

    async findById(_id) {
        return await Location.findOne({ _id, ...notDeleted });
    }

    async findLastCode() {
        const last = await Location.findOne({}, { code: 1 })
            .sort({ createdAt: -1 })
            .lean();
        return last?.code;
    }

    async updateById(data) {
        return await Location.findByIdAndUpdate(
            data?._id,
            { LocationName: data.LocationName, createdBy: data?.userId },
            { returnDocument: 'after' },
        );
    }

    async deleteById(data) {
        return await Location.findByIdAndDelete(data?._id).lean();
    }

    async findAll() {
        return await Location.find(notDeleted)
            .populate("createdBy", "firstname")
            .sort({ createdAt: -1 })
            .lean();
    }
}
