export const LOCATION_CODE_PREFIX = "LOC-";

export const formatLocationCode = (seq) =>
  `${LOCATION_CODE_PREFIX}${String(seq).padStart(3, "0")}`;

// Pichle code se number nikal kar agla code banao.
// lastCode nahi hai (pehli location) to LOC-001 se shuru.
export const getNextLocationCode = (lastCode) => {
  const lastSeq = Number(String(lastCode ?? "").replace(/\D/g, "")) || 0;
  return formatLocationCode(lastSeq + 1);
};
