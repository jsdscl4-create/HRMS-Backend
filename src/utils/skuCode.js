// SKU ka apna code 4 digit ka hota hai (0001, 0002 ...)
export const formatSkuCode = (seq) => String(seq).padStart(4, "0");

// Pichle code se number nikal kar agla code banao.
// lastCode nahi hai (is master sku ka pehla sku) to 0001 se shuru.
// Ye code har master sku ke andar alag chalta hai (har master sku ke apne 0001, 0002, 0003 ...)
export const getNextSkuCode = (lastCode) => {
  const lastSeq = Number(String(lastCode ?? "").replace(/\D/g, "")) || 0;
  return formatSkuCode(lastSeq + 1);
};

// master code = master sku ka master code + sku ka apna code
// master sku 030101001 + sku 0001 => 0301010010001
export const buildSkuMasterCode = (masterSkuMasterCode, skuCode) =>
  `${masterSkuMasterCode}${skuCode}`;

// CodeRef = vendor ka short code + sales flow ref (ABC + SF-1 => ABCSF-1).
// dono me se koi ek bhi na ho to undefined, taake CodeRef save hi na ho
// (sirf short code rakhne se alag alag products ka CodeRef ek jaisa ban jata)
export const buildCodeRef = (vendorShortCode, salesFlowRef) =>
  vendorShortCode && salesFlowRef
    ? `${vendorShortCode}${salesFlowRef}`
    : undefined;

// master sku (nested populate ke saath) se vendor ka short code nikalo
export const vendorShortCodeOf = (masterSku) =>
  masterSku?.Brand?.category?.vendor?.ShortCode;
