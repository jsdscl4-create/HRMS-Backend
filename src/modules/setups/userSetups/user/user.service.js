import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { cleanName } from "../../../../utils/index.js";
import { UserRepository } from "./user.repository.js";
import bcrypt from "bcryptjs";

const userRepository = new UserRepository();

export const userRegisterService = async (data, userId) => {
  const { password, ...rest } = data;
  const exist = await userRepository.findByOne(rest.firstname);
  if (exist) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.userNotFound);
  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = await userRepository.create({
    ...rest,
    firstname: cleanName(rest.firstname),
    lastname: cleanName(rest.lastname),
    password: hashedPassword,
    Cpassword: hashedPassword,
  });
  return newUser;
};
