// unique auto number: 00001, 00002, ...
export const formatReplacementNumber = (seq) => String(seq).padStart(5, "0");

export const getNextReplacementNumber = (lastNumber) => {
  const lastSeq = Number(String(lastNumber ?? "").replace(/\D/g, "")) || 0;
  return formatReplacementNumber(lastSeq + 1);
};
