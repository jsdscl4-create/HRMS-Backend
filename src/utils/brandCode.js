export const formatBrandCode = (seq) => String(seq).padStart(2, "0");

// Pichle code se number nikal kar agla code banao.
// lastCode nahi hai (is category ka pehla brand) to 01 se shuru.
// Ye code har category ke andar alag chalta hai (har category ke apne 01, 02, 03 ...)
export const getNextBrandCode = (lastCode) => {
  const lastSeq = Number(String(lastCode ?? "").replace(/\D/g, "")) || 0;
  return formatBrandCode(lastSeq + 1);
};

// master code = category ka master code (vendor + category) + brand code
// vendor 03, category 01 => 0301, brand 01 => 030101
export const buildBrandMasterCode = (categoryMasterCode, brandCode) =>
  `${categoryMasterCode}${brandCode}`;
