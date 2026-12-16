import mongoose from "mongoose";

// HR master codes: 001, 002 ... 999, 1000 (number grows after 999)
export const formatHrCode = (seq) => String(seq).padStart(3, "0");

// lastCode nahi hai (pehli entry) to 001 se shuru.
export const getNextHrCode = (lastCode) => {
  const lastSeq = Number(String(lastCode ?? "").replace(/\D/g, "")) || 0;
  return formatHrCode(lastSeq + 1);
};

// Highest code of a model, soft-deleted rows included so a code is never reused.
// numericOrdering keeps "1000" above "999". (sanitizeFilter is on -> trusted())
export const findLastHrCode = async (Model) => {
  const last = await Model.findOne(
    { code: mongoose.trusted({ $exists: true }) },
    { code: 1 },
  )
    .sort({ code: -1 })
    .collation({ locale: "en", numericOrdering: true })
    .lean();
  return last?.code;
};

// Case-insensitive name lookup (soft-deleted rows included: the unique index covers them).
export const findByName = (Model, name, excludeId) =>
  Model.findOne({
    name: String(name).trim(),
    ...(excludeId ? { _id: mongoose.trusted({ $ne: excludeId }) } : {}),
  })
    .collation({ locale: "en", strength: 2 })
    .lean();
