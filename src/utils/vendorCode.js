export const formatVendorCode = (seq) => String(seq).padStart(2, "0");

// Pichle code se number nikal kar agla code banao.
// lastCode nahi hai (pehla vendor) to 01 se shuru.
export const getNextVendorCode = (lastCode) => {
  const lastSeq = Number(String(lastCode ?? "").replace(/\D/g, "")) || 0;
  return formatVendorCode(lastSeq + 1);
};
