import { buildMasterCode } from "./masterCode.js";
import { getNextCode } from "./nextCode.js";

// returnCode = 01, 02 ... (vendor ke andar sequence)
// PurchaseReturn = vendorCode + returnCode  e.g. "02" + "01" => "0201"
export const buildPurchaseReturnCodes = (vendorCode, lastReturnCode) => {
  const returnCode = getNextCode(lastReturnCode);
  return {
    returnCode,
    PurchaseReturn: buildMasterCode(vendorCode, returnCode),
  };
};
