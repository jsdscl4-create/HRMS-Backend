// unique auto number: 00001, 00002, ...
export const formatAdjustmentNumber = (seq) => String(seq).padStart(5, "0");

export const getNextAdjustmentNumber = (lastNumber) => {
  const lastSeq = Number(String(lastNumber ?? "").replace(/\D/g, "")) || 0;
  return formatAdjustmentNumber(lastSeq + 1);
};
