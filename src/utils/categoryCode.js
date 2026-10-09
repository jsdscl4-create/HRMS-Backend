export const formatCategoryCode = (seq) => String(seq).padStart(2, "0");

// Pichle code se number nikal kar agla code banao.
// lastCode nahi hai (is vendor ki pehli category) to 01 se shuru.
// Ye code har vendor ke andar alag chalta hai (har vendor ki apni 01, 02, 03 ...)
export const getNextCategoryCode = (lastCode) => {
  const lastSeq = Number(String(lastCode ?? "").replace(/\D/g, "")) || 0;
  return formatCategoryCode(lastSeq + 1);
};

// master code = vendor code + category code (vendor 03, category 01 => 0301)
export const buildMasterCode = (vendorCode, categoryCode) =>
  `${vendorCode}${categoryCode}`;
