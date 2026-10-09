import bcrypt from "bcryptjs";

// data me password field bheji gayi ho to hash kar do, warna data jaisa hai waisa wapas
export const withHashedPassword = async (data, field) =>
  data[field] ? { ...data, [field]: await bcrypt.hash(data[field], 10) } : data;
