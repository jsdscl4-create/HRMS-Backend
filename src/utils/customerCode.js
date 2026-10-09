// Customer code: 01, 02, 03 ... 99, 100 (99 ke baad number khud barh jata hai)
export const formatCustomerCode = (seq) => String(seq).padStart(2, "0");

// Pichle code se number nikal kar agla code banao.
// lastCode nahi hai (pehla customer) to 01 se shuru.
export const getNextCustomerCode = (lastCode) => {
  const lastSeq = Number(String(lastCode ?? "").replace(/\D/g, "")) || 0;
  return formatCustomerCode(lastSeq + 1);
};
