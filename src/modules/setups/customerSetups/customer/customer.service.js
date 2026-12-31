import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { getNextCustomerCode } from "../../../../utils/customerCode.js";
import { addCodes } from "../../../../utils/nextCode.js";
import { CustomerRepository } from "./customer.repository.js";

const customerRepository = new CustomerRepository();

export const createCustomerService = async (data, userId) => {
  // customer model se aakhri code uthao, us se agla banao (01, 02 ...)
  const lastCode = await customerRepository.findLastCode();
  const code = getNextCustomerCode(lastCode);
  const newCustomer = await customerRepository.create({
    ...data,
    code,
    userId,
  });
  return newCustomer;
};

export const bulkCreateCustomerService = async (data, userId) => {
  const lastCode = await customerRepository.findLastCode();
  const docs = addCodes(data.customers, lastCode);
  return await customerRepository.createMany(docs, userId);
};

export const updateCustomerService = async (data, userId) => {
  const { customerId, ...fields } = data;
  const record = await customerRepository.findById(customerId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  const updatedCustomer = await customerRepository.updateById({
    ...fields,
    _id: customerId,
    userId,
  });
  return updatedCustomer;
};

export const deleteCustomerService = async (data, userId) => {
  const { customerId } = data;
  const record = await customerRepository.findById(customerId);
  if (!record)
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.customerNotFound);
  const deletedCustomer = await customerRepository.deleteById({
    _id: customerId,
    userId,
  });
  return deletedCustomer;
};

export const customerListService = async () => {
  const records = await customerRepository.findAll();
  return records;
};

export const customerOptionsService = async (params = {}) => {
  return await customerRepository.findOptions(params);
};
