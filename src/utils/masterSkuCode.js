// Master SKU ka apna code 3 digit ka hota hai (001, 002 ...)
export const formatMasterSkuCode = (seq) => String(seq).padStart(3, "0");

// Pichle code se number nikal kar agla code banao.
// lastCode nahi hai (is brand ki pehli master sku) to 001 se shuru.
// Ye code har brand ke andar alag chalta hai (har brand ke apne 001, 002, 003 ...)
export const getNextMasterSkuCode = (lastCode) => {
  const lastSeq = Number(String(lastCode ?? "").replace(/\D/g, "")) || 0;
  return formatMasterSkuCode(lastSeq + 1);
};

// master code = brand ka master code + master sku ka apna code
// brand 030101 + sku 001 => 030101001
export const buildMasterSkuMasterCode = (brandMasterCode, skuCode) =>
  `${brandMasterCode}${skuCode}`;
