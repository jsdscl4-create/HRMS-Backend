import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { OrderBooker } from "../modules/setups/customerSetups/orderBooker/orderBooker.model.js";
import { Vendor } from "../modules/setups/productSetup/vendor/vendor.model.js";
import { buildMasterCode } from "./masterCode.js";

// Vendor ke LastOrderBookerNo ko atomic $inc se barhao taake do requests ek hi code na lein.
// Is vendor par koi booker nahi bacha (hard-delete) to counter 0 se shuru.
export const generateOrderBookerCode = async (vendorId, session) => {
  const remaining = await OrderBooker.countDocuments({ Vendor: vendorId }).session(
    session ?? null,
  );
  if (remaining === 0) {
    await Vendor.findByIdAndUpdate(
      vendorId,
      { $set: { LastOrderBookerNo: 0 } },
      { session },
    );
  }
  // #region agent log
  fetch('http://127.0.0.1:7269/ingest/4276864d-6e11-41e0-9cb4-45ea3cb3aaad',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'ad923f'},body:JSON.stringify({sessionId:'ad923f',runId:'reset-counter',hypothesisId:'C',location:'orderBookerCode.js:beforeInc',message:'booker count before $inc',data:{vendorId:String(vendorId),remaining,reset:remaining===0},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  const vendor = await Vendor.findByIdAndUpdate(
    vendorId,
    { $inc: { LastOrderBookerNo: 1 } },
    { returnDocument: 'after', select: "code LastOrderBookerNo", session },
  );
  if (!vendor) throw new AppError(HTTP_STATUS.NOT_FOUND, labels.vendorNotFound);

  const VendorCode = vendor.code;
  const OrderBookerCode = String(vendor.LastOrderBookerNo).padStart(2, "0");
  // #region agent log
  fetch('http://127.0.0.1:7269/ingest/4276864d-6e11-41e0-9cb4-45ea3cb3aaad',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'ad923f'},body:JSON.stringify({sessionId:'ad923f',runId:'post-fix',hypothesisId:'C',location:'orderBookerCode.js:generate',message:'vendor counter after $inc',data:{vendorId:String(vendorId),LastOrderBookerNo:vendor.LastOrderBookerNo,VendorCode,OrderBookerCode},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  return {
    VendorCode,
    OrderBookerCode,
    MasterCode: buildMasterCode(VendorCode, OrderBookerCode),
  };
};
