import { AdministrativeRepository } from "./administrative.repository.js";

const administrativeRepository = new AdministrativeRepository();

export const fetchAdministrativeService = async () => {
  let data = await administrativeRepository.findOne();
  if (!data) {
    await administrativeRepository.create();
    data = await administrativeRepository.findOne();
  }
  return data;
};

export const updateAdministrativeService = async (body, userId) => {
  let existing = await administrativeRepository.findOne();
  if (!existing) {
    await administrativeRepository.create();
    existing = await administrativeRepository.findOne();
  }

  return await administrativeRepository.updateById(existing._id, {
    ...body,
    updatedBy: userId,
  });
};
