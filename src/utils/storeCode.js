export const STORE_CODE_PREFIX = "STR-";

export const formatStoreCode = (seq) =>
  `${STORE_CODE_PREFIX}${String(seq).padStart(3, "0")}`;

// Pichle code se number nikal kar agla code banao.
// lastCode nahi hai (pehla store) to STR-001 se shuru.
export const getNextStoreCode = (lastCode) => {
  const lastSeq = Number(String(lastCode ?? "").replace(/\D/g, "")) || 0;
  return formatStoreCode(lastSeq + 1);
};
