// Generic auto code: 01, 02, 03 ... 99, 100 (99 ke baad number khud barh jata hai)
export const formatCode = (seq) => String(seq).padStart(2, "0");

// Pichle code se number nikal kar agla code banao.
// lastCode nahi hai (pehli entry) to 01 se shuru.
export const getNextCode = (lastCode) => {
  const lastSeq = Number(String(lastCode ?? "").replace(/\D/g, "")) || 0;
  return formatCode(lastSeq + 1);
};

// Bulk entries: har entry ko lagatar agla code do (lastCode ke baad se).
// field = jis key me code rakhna hai (default "code")
export const addCodes = (entries, lastCode, field = "code") => {
  let last = lastCode;
  return entries.map((entry) => {
    last = getNextCode(last);
    return { ...entry, [field]: last };
  });
};
