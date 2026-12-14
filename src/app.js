import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import hpp from "hpp";
import authRoutes from "./modules/auth/auth.route.js";
import cors from "cors";
import departmentRoutes from "./modules/hrms/department/department.route.js";
import {
  errorHandler,
  notFound,
} from "./middleware/errorHandler.middleware.js";
import designationRoutes from "./modules/hrms/designation/designation.route.js";
import religionRoutes from "./modules/hrms/religion/religion.route.js";
import holidayCalendarRoutes from "./modules/hrms/holidayCalendar/holidayCalendar.route.js";
import allowanceTypeRoutes from "./modules/hrms/allowanceType/allowanceType.route.js";
import deductionTypeRoutes from "./modules/hrms/deductionType/deductionType.route.js";
import earningDeductionCodeRoutes from "./modules/hrms/earningDeductionCode/earningDeductionCode.routes.js";
import companyPolicyRoutes from "./modules/hrms/companyPolicy/companyPolicy.route.js";
import leaveTypeRoutes from "./modules/hrms/leaveType/leaveType.route.js";
import employeeRoutes from "./modules/hrms/employee/Employee.route.js";
import userRoutes from "./modules/setups/userSetups/user/user.route.js";
import chartOfAccountRoutes from "./modules/setups/accountSetups/chartOfAccount/chartOfAccount.route.js";
import administrativeRoutes from "./modules/setups/accountSetups/administrative/administrative.route.js";
import chqBookRoutes from "./modules/setups/accountSetups/chqBook/chqBook.route.js";
import fixedAssetRoutes from "./modules/setups/accountSetups/fixedAsset/fixedAsset.route.js";
import openingInventoryRoutes from "./modules/setups/openings/openingInventory/openingInventory.route.js";
import yearEndRoutes from "./modules/setups/openings/yearEnd/yearEnd.route.js";
import costingRoutes from "./modules/administrative/costing/costing.route.js";
import financialYearRoutes from "./modules/setups/openings/financialYear/financialYear.route.js";
import totalProductRoutes from "./modules/setups/inventory/totalProduct/totalProduct.route.js";
import accountOpeningRoutes from "./modules/setups/openings/accountOpening/accountOpening.route.js";
import vendorOpeningRoutes from "./modules/setups/openings/vendorOpening/vendorOpening.route.js";
import clientOpeningRoutes from "./modules/setups/openings/clientOpening/clientOpening.route.js";
import invoiceOpeningRoutes from "./modules/setups/openings/invoiceOpening/invoiceOpening.route.js";
import ebfOpeningRoutes from "./modules/setups/openings/ebfOpening/ebfOpening.route.js";
import loanOpeningRoutes from "./modules/setups/openings/loanOpening/loanOpening.route.js";
import badDebtOpeningRoutes from "./modules/setups/openings/badDebtOpening/badDebtOpening.route.js";
import {
  badDebtAccountRoutes,
  ebfAccountRoutes,
  loanAccountRoutes,
} from "./modules/setups/openings/employeeAccount/employeeAccount.route.js";
import locationRoutes from "./modules/setups/userSetups/location/location.route.js";
import storeRoutes from "./modules/setups/userSetups/store/store.route.js";
import customerRoutes from "./modules/setups/customerSetups/customer/customer.route.js";
import localityRoutes from "./modules/setups/customerSetups/locality/locality.route.js";
import townRoutes from "./modules/setups/customerSetups/town/town.route.js";
import territoryRoutes from "./modules/setups/customerSetups/territory/territory.route.js";
import channelTypeRoutes from "./modules/setups/customerSetups/channelType/channelType.route.js";
import channelRoutes from "./modules/setups/customerSetups/channel/channel.route.js";
import subChannelRoutes from "./modules/setups/customerSetups/subChannel/subChannel.route.js";
import orderBookerRoutes from "./modules/setups/customerSetups/orderBooker/orderBooker.route.js";
import vendorRoutes from "./modules/setups/productSetup/vendor/vendor.route.js";
import zoneRoutes from "./modules/setups/distributorSetups/zone/zone.route.js";
import groupRoutes from "./modules/setups/distributorSetups/group/group.route.js";
import regionRoutes from "./modules/setups/distributorSetups/region/region.route.js";
import cityRoutes from "./modules/setups/distributorSetups/city/city.route.js";
import distributorOrderBookerRoutes from "./modules/setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.route.js";
import distributorZsmRoutes from "./modules/setups/distributorSetups/distributorZsm/distributorZsm.route.js";
import transporterRoutes from "./modules/setups/distributorSetups/transporter/transporter.route.js";
import distributorRoutes from "./modules/setups/distributorSetups/distributor/distributor.route.js";
import advanceDiscountPolicyRoutes from "./modules/setups/distributorSetups/advanceDiscountPolicy/advanceDiscountPolicy.route.js";
import priceListRoutes from "./modules/setups/distributorSetups/priceList/priceList.route.js";
import categoryRoutes from "./modules/setups/productSetup/category/category.route.js";
import brandRoutes from "./modules/setups/productSetup/brand/brand.route.js";
import masterSkuRoutes from "./modules/setups/productSetup/masterSku/masterSku.route.js";
import skuRoutes from "./modules/setups/productSetup/sku/sku.route.js";
import slabRoutes from "./modules/setups/productSetup/slab/slab.route.js";
import rcRoutes from "./modules/transactions/rc/rc.route.js";
import purchaseInvoiceRoutes from "./modules/transactions/purchaseInovice/purchaseInvoice.route.js";
import purchaseReturnRoutes from "./modules/transactions/purchaseReturn/purchaseReturn.route.js";
import salesInvoiceRoutes from "./modules/transactions/saleInvoice/salesInvoice.route.js";
import salesInvoiceReturnRoutes from "./modules/transactions/saleInvoiceReturn/saleInvoiceReturn.route.js";
import transferInRoutes from "./modules/transactions/transferIn/transferIn.route.js";
import transferOutRoutes from "./modules/transactions/transferOut/transferOut.route.js";
import stockAdjustmentRoutes from "./modules/transactions/stockAdjustment/stockAdjustment.route.js";
import physicalVsSystemStockRoutes from "./modules/transactions/physicalVsSystemStock/physicalVsSystemStock.route.js";
import stockReplacementRoutes from "./modules/transactions/stockReplacement/stockReplacement.route.js";
import bankPaymentRoutes from "./modules/transactions/bankPayment/bankPayment.route.js";
import cashPaymentRoutes from "./modules/transactions/cashPayment/cashPayment.route.js";
import bankReceiptRoutes from "./modules/transactions/bankReceipt/bankReceipt.route.js";
import cashReceiptRoutes from "./modules/transactions/cashReceipt/cashReceipt.route.js";
import journalVoucherRoutes from "./modules/transactions/journalVoucher/journalVoucher.route.js";
import paymentReceivedRoutes from "./modules/transactions/paymentReceived/paymentReceived.route.js";
import adjustVoucherRoutes from "./modules/transactions/adjustVoucher/adjustVoucher.route.js";
import customerChequeRoutes from "./modules/transactions/customerCheque/customerCheque.route.js";
import saleOrderRoutes from "./modules/distributor/saleOrder/saleOrder.route.js";
import deliveryChallanRoutes from "./modules/distributor/deliveryChallan/deliveryChallan.route.js";
import orderBookerTargetRoutes from "./modules/distributor/orderBookerTarget/orderBookerTarget.route.js";
import distributorSaleInvoiceRoutes from "./modules/distributor/saleInvoice/saleInvoice.route.js";
import attandanceRoutes from "./modules/distributor/attandance/attandance.route.js";
import smsRoutes from "./modules/sms/realizeCreditSms.route.js";
import reportsRoutes from "./modules/reports/reports.route.js";
import dashboardRoutes from "./modules/dashboard/dashboard.route.js";
import ebfProfitDistributeRoutes from "./modules/hrms/ebfProfitDistribute/ebfProfitDistribute.route.js";

const app = express();
app.disable("x-powered-by");

const defaultCorsOrigins = [
  "https://hrms-git-main-jaffersons.vercel.app",
  "http://localhost:5173",
  "http://localhost:5174",
];
const corsOrigins = String(process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = corsOrigins.length ? corsOrigins : defaultCorsOrigins;

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  // All Vercel preview/production URLs for this org/project
  if (/^https:\/\/([a-z0-9-]+\.)*vercel\.app$/i.test(origin)) return true;
  if (/^http:\/\/localhost:\d+$/i.test(origin)) return true;
  if (/^http:\/\/127\.0\.0\.1:\d+$/i.test(origin)) return true;
  return false;
};

const corsOptions = {
  origin(origin, callback) {
    // Non-browser / same-origin tools (curl, server-to-server) send no Origin
    if (isAllowedOrigin(origin)) {
      callback(null, true);
      return;
    }
    callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "ngrok-skip-browser-warning",
  ],
  optionsSuccessStatus: 204,
};

// Must run before helmet / body parsers / routes so OPTIONS preflight succeeds
app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

// cross-origin FE (Vite localhost / ngrok) must read API responses
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
// bulk route ki body badi hoti hai, is liye isay global 10kb parser se pehle parse karo
app.use("/api/vendor/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/customer/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/distributor/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/distributor-order-booker/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/distributor-zsm/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/vendor-opening", express.json({ limit: "1mb" }));
app.use("/api/client-opening", express.json({ limit: "1mb" }));
app.use("/api/invoice-opening", express.json({ limit: "1mb" }));
app.use("/api/ebf-opening", express.json({ limit: "1mb" }));
app.use("/api/loan-opening", express.json({ limit: "1mb" }));
app.use("/api/bad-debt-opening", express.json({ limit: "1mb" }));
app.use("/api/rc", express.json({ limit: "1mb" }));
app.use("/api/purchase-invoice", express.json({ limit: "1mb" }));
app.use("/api/purchase-return/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/purchase-return/bulk-post", express.json({ limit: "1mb" }));
app.use("/api/purchase-return/bulk-unpost", express.json({ limit: "1mb" }));
app.use("/api/sales-invoice", express.json({ limit: "1mb" }));
app.use("/api/sales-invoice/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/sales-invoice/bulk-post", express.json({ limit: "1mb" }));
app.use("/api/sales-invoice/bulk-unpost", express.json({ limit: "1mb" }));
app.use("/api/sales-invoice-return", express.json({ limit: "1mb" }));
app.use("/api/sales-invoice-return/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/sales-invoice-return/bulk-post", express.json({ limit: "1mb" }));
app.use("/api/sales-invoice-return/bulk-unpost", express.json({ limit: "1mb" }));
app.use("/api/transfer-in", express.json({ limit: "1mb" }));
app.use("/api/transfer-in/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/transfer-out", express.json({ limit: "1mb" }));
app.use("/api/transfer-out/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/transfer-out/bulk-post", express.json({ limit: "1mb" }));
app.use("/api/stock-adjustment", express.json({ limit: "1mb" }));
app.use("/api/stock-replacement", express.json({ limit: "1mb" }));
app.use("/api/bank-payment", express.json({ limit: "1mb" }));
app.use("/api/cash-payment", express.json({ limit: "1mb" }));
app.use("/api/bank-receipt", express.json({ limit: "1mb" }));
app.use("/api/cash-receipt", express.json({ limit: "1mb" }));
app.use("/api/journal-voucher", express.json({ limit: "1mb" }));
app.use("/api/payment-received", express.json({ limit: "1mb" }));
app.use("/api/adjust-voucher", express.json({ limit: "1mb" }));
app.use("/api/customer-cheque", express.json({ limit: "1mb" }));
app.use("/api/customer-cheque/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/distributor-sale-order", express.json({ limit: "1mb" }));
app.use("/api/distributor-delivery-challan", express.json({ limit: "1mb" }));
app.use("/api/distributor-sale-invoice", express.json({ limit: "1mb" }));
app.use("/api/Attandance", express.json({ limit: "10mb" }));
app.use("/api/distributor/attandance", express.json({ limit: "10mb" }));
app.use("/api/Sms", express.json({ limit: "1mb" }));
app.use("/api/reports", express.json({ limit: "1mb" }));
app.use("/api/Dashboard", express.json({ limit: "1mb" }));
app.use("/api/price-list", express.json({ limit: "1mb" }));
app.use("/api/category/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/brand/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/master-sku/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/sku/bulk-create", express.json({ limit: "1mb" }));
app.use("/api/physical-vs-system-stock/create", express.json({ limit: "1mb" }));
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(hpp());

app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/location", locationRoutes);
app.use("/api/store", storeRoutes);
app.use("/api/customer", customerRoutes);
app.use("/api/locality", localityRoutes);
app.use("/api/town", townRoutes);
app.use("/api/territory", territoryRoutes);
app.use("/api/channel-type", channelTypeRoutes);
app.use("/api/channel", channelRoutes);
app.use("/api/sub-channel", subChannelRoutes);
app.use("/api/order-booker", orderBookerRoutes);
app.use("/api/vendor", vendorRoutes);
app.use("/api/zone", zoneRoutes);
app.use("/api/group", groupRoutes);
app.use("/api/region", regionRoutes);
app.use("/api/city", cityRoutes);
app.use("/api/distributor-order-booker", distributorOrderBookerRoutes);
app.use("/api/distributor-zsm", distributorZsmRoutes);
app.use("/api/transporter", transporterRoutes);
app.use("/api/distributor", distributorRoutes);
app.use("/api/advance-discount-policy", advanceDiscountPolicyRoutes);
app.use("/api/AdvanceDiscountPolicy", advanceDiscountPolicyRoutes);
app.use("/api/price-list", priceListRoutes);
app.use("/api/category", categoryRoutes);
app.use("/api/brand", brandRoutes);
app.use("/api/master-sku", masterSkuRoutes);
app.use("/api/sku", skuRoutes);
app.use("/api/slab", slabRoutes);
app.use("/api/department", departmentRoutes);
app.use("/api/designation", designationRoutes);
app.use("/api/religion", religionRoutes);
app.use("/api/holiday-calendar", holidayCalendarRoutes);
app.use("/api/allowance-type", allowanceTypeRoutes);
app.use("/api/deduction-type", deductionTypeRoutes);
app.use("/api/earning-code", earningDeductionCodeRoutes);
app.use("/api/company-policy-routes", companyPolicyRoutes);
app.use("/api/leave-type", leaveTypeRoutes);
app.use("/api/employee", employeeRoutes);
app.use("/api/chart-of-account", chartOfAccountRoutes);
app.use("/api/administrative", administrativeRoutes);
app.use("/api/chq-book", chqBookRoutes);
app.use("/api/fixed-asset", fixedAssetRoutes);
app.use("/api/FixedAsset", fixedAssetRoutes);
app.use("/api/opening-inventory", openingInventoryRoutes);
app.use("/api/year-end", yearEndRoutes);
app.use("/api/costing", costingRoutes);
app.use("/api/financial-year", financialYearRoutes);
app.use("/api/total-product", totalProductRoutes);
app.use("/api/TotalProduct", totalProductRoutes);
app.use("/api/account-opening", accountOpeningRoutes);
app.use("/api/vendor-opening", vendorOpeningRoutes);
app.use("/api/client-opening", clientOpeningRoutes);
app.use("/api/invoice-opening", invoiceOpeningRoutes);
app.use("/api/ebf-opening", ebfOpeningRoutes);
app.use("/api/loan-opening", loanOpeningRoutes);
app.use("/api/bad-debt-opening", badDebtOpeningRoutes);
app.use("/api/ebf-account", ebfAccountRoutes);
app.use("/api/loan-account", loanAccountRoutes);
app.use("/api/bad-debt-account", badDebtAccountRoutes);
app.use("/api/ebf-profit-distribute", ebfProfitDistributeRoutes);
app.use("/api/rc", rcRoutes);
app.use("/api/purchase-invoice", purchaseInvoiceRoutes);
app.use("/api/purchase-return", purchaseReturnRoutes);
app.use("/api/sales-invoice", salesInvoiceRoutes);
app.use("/api/sales-invoice-return", salesInvoiceReturnRoutes);
app.use("/api/transfer-in", transferInRoutes);
app.use("/api/transfer-out", transferOutRoutes);
app.use("/api/stock-adjustment", stockAdjustmentRoutes);
app.use("/api/physical-vs-system-stock", physicalVsSystemStockRoutes);
app.use("/api/stock-replacement", stockReplacementRoutes);
app.use("/api/bank-payment", bankPaymentRoutes);
app.use("/api/cash-payment", cashPaymentRoutes);
app.use("/api/bank-receipt", bankReceiptRoutes);
app.use("/api/cash-receipt", cashReceiptRoutes);
app.use("/api/journal-voucher", journalVoucherRoutes);
app.use("/api/payment-received", paymentReceivedRoutes);
app.use("/api/adjust-voucher", adjustVoucherRoutes);
app.use("/api/customer-cheque", customerChequeRoutes);
app.use("/api/distributor-sale-order", saleOrderRoutes);
app.use("/api/distributor-delivery-challan", deliveryChallanRoutes);
app.use("/api/order-booker-target", orderBookerTargetRoutes);
app.use("/api/Target", orderBookerTargetRoutes);
app.use("/api/distributor-sale-invoice", distributorSaleInvoiceRoutes);
/** Legacy Attandance spelling — mobile + admin location extractor. */
app.use("/api/Attandance", attandanceRoutes);
app.use("/api/distributor/attandance", attandanceRoutes);
app.use("/api/Sms", smsRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/Dashboard", dashboardRoutes);
app.use("/api/dashboard", dashboardRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
