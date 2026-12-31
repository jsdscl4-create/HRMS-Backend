import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import UserModel from "../../../../model/user.model.js";
import { getNextLocationCode } from "../../../../utils/locationCode.js";
import { LocationRepository } from "./location.repository.js";

const locationRepository = new LocationRepository();

export const createLocationService = async (data, userId) => {
    const lastCode = await locationRepository.findLastCode();
    const code = getNextLocationCode(lastCode);
    const newLocation = await locationRepository.create({
        ...data,
        code,
        userId,
    });
    return newLocation;
};

export const updateLocationService = async (data, userId) => {
    const { locationId } = data;
    const record = await locationRepository.findById(locationId);
    if (!record)
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.locationNotFound);
    const updatedLocation = await locationRepository.updateById({
        ...data,
        _id: locationId,
        userId,
    });
    return updatedLocation;
};

export const deleteLocationService = async (data, userId) => {
    const { locationId } = data;
    const record = await locationRepository.findById(locationId);
    if (!record)
        throw new AppError(HTTP_STATUS.NOT_FOUND, labels.locationNotFound);
    const deletedLocation = await locationRepository.deleteById({
        _id: locationId,
        userId,
    });
    await UserModel.updateMany(
        { Location: locationId },
        { $pull: { Location: locationId } },
    );
    return deletedLocation;
};

export const locationListService = async () => {
    const records = await locationRepository.findAll();
    return records;
};
