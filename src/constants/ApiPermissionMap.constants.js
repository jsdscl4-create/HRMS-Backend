/**
 * API path prefix → permission labels (any-of).
 * Align labels with frontend PermissionTree leaf labels.
 *
 * Default: gate write methods only so GET option lists stay usable on forms.
 * Reports and user admin list also gate GET.
 * Unmapped paths / GET option endpoints stay open for authenticated users.
 * COA list/stage4 stay open and are filtered by assigned ChartOfAccounts.
 */

const WRITE = ["POST", "PATCH", "PUT", "DELETE"];

/** Realize feature leaves — enough alone for every API that feature calls. */
export const REALIZE_FEATURE_LEAVES = [
  "Sales Invoice Realize",
  "Realize Payment",
  "Distributor Realize Payment",
];

const withRealize = (...leaves) => [
  ...new Set([...leaves.flat(), ...REALIZE_FEATURE_LEAVES]),
];

const entry = (prefix, anyOf, methods = WRITE) => ({
  prefix,
  anyOf: Array.isArray(anyOf) ? anyOf : [anyOf],
  methods: methods?.length ? methods.map((m) => String(m).toUpperCase()) : null,
});

export const apiPermissionMap = [
  // Users
  entry(
    "/api/user/list",
    ["List User Role", "Add User Role", "Edit User Role", "Delete User Role"],
    ["GET"],
  ),
  entry("/api/user/register", ["Add User Role"], ["POST"]),
  entry("/api/user/update", ["Edit User Role"], ["PATCH"]),
  entry("/api/user/delete", ["Delete User Role"], ["PATCH"]),
  entry(
    "/api/user/",
    ["List User Role", "Add User Role", "Edit User Role", "Delete User Role"],
    ["GET"],
  ),

  entry("/api/location", [
    "List Location",
    "Add Location",
    "Edit Location",
    "Delete Location",
  ]),
  entry("/api/store", [
    "List Store",
    "Add Store",
    "Edit Store",
    "Delete Store",
  ]),

  entry("/api/chart-of-account/create", ["Add Chart of Accounts"], ["POST"]),
  entry("/api/chart-of-account/update", ["Edit Chart of Accounts"], ["PATCH"]),
  entry("/api/chart-of-account/delete", ["Delete Chart of Accounts"], ["PATCH"]),
  entry(
    "/api/chart-of-account/balance",
    ["Edit Chart of Accounts", "List Chart of Accounts"],
    ["GET"],
  ),
  entry(
    "/api/chart-of-account/check-balance",
    ["Edit Chart of Accounts", "List Chart of Accounts"],
    ["GET"],
  ),
  entry(
    "/api/chart-of-account/toggle-status",
    ["Edit Chart of Accounts"],
    ["PATCH"],
  ),

  entry("/api/chq-book", [
    "List Cheque Book",
    "Add Cheque Book",
    "Edit Cheque Book",
    "Delete Cheque Book",
    "View Cheque Book",
    "Bounce Cheque",
  ]),
  entry("/api/fixed-asset/create", ["FIXED ASSET ADD"], ["POST"]),
  entry("/api/fixed-asset", [
    "FIXED ASSET LIST",
    "FIXED ASSET ADD",
    "FIXEDASSETEDIT",
    "FIXED ASSET VIEW",
  ]),
  entry("/api/FixedAsset", [
    "FIXED ASSET LIST",
    "FIXED ASSET ADD",
    "FIXEDASSETEDIT",
    "FIXED ASSET VIEW",
  ]),
  entry("/api/administrative", ["Administrative", "Costing", "Account Transfer"]),
  entry(
    "/api/year-end",
    ["Year End Procedure", "Costing", "Administrative"],
    ["GET", "POST"],
  ),
  entry(
    "/api/financial-year",
    ["Financial Year", "Administrative"],
    ["GET", "PUT", "POST"],
  ),

  entry("/api/vendor", [
    "List Vendor",
    "Add Vendor",
    "Edit Vendor",
    "Delete Vendor",
    "AddVendorinBulk",
  ]),
  entry("/api/category", [
    "List Category",
    "Add Category",
    "Edit Category",
    "Delete Category",
    "AddCategoryinBulk",
  ]),
  entry("/api/brand", [
    "List Brand",
    "Add Brand",
    "Edit Brand",
    "Delete Brand",
    "AddBrandinBulk",
  ]),
  entry("/api/master-sku", [
    "List MasterSku",
    "Add MasterSku",
    "Edit MasterSku",
    "Delete MasterSku",
    "AddMasterSkuinBulk",
  ]),
  entry("/api/sku", ["List SKU", "Add SKU", "Edit SKU", "Delete SKU"]),
  entry("/api/slab", [
    "List Slab",
    "Add Slab",
    "Edit Slab",
    "Delete Slab",
    "View Slab",
  ]),
  entry("/api/price-list", [
    "List Price List",
    "Add Price List",
    "Edit Price List",
    "Delete Price List",
    "View Price List",
    "Add Price List Bulk",
    "List Distributor Price List",
    "Add Distributor Price List",
    "Edit Distributor Price List",
    "Delete Distributor Price List",
    "View Distributor Price List",
    "List Distributor Setup Price List",
    "Add Distributor Setup Price List",
    "Edit Distributor Setup Price List",
    "Delete Distributor Setup Price List",
    "View Distributor Setup Price List",
  ]),

  entry("/api/customer", [
    "List Customer",
    "Add Customer",
    "Edit Customer",
    "Delete Customer",
    "Add Customer In Bulk",
  ]),
  entry("/api/locality", [
    "List Locality",
    "Add Locality",
    "Edit Locality",
    "Delete Locality",
  ]),
  entry("/api/town", ["List Town", "Add Town", "Edit Town", "Delete Town"]),
  entry("/api/territory", [
    "List Territory",
    "Add Territory",
    "Edit Territory",
    "Delete Territory",
  ]),
  entry("/api/channel-type", [
    "List Channel Type",
    "Add Channel Type",
    "Edit Channel Type",
    "Delete Channel Type",
  ]),
  entry("/api/channel", [
    "List Channel",
    "Add Channel",
    "Edit Channel",
    "Delete Channel",
  ]),
  entry("/api/sub-channel", [
    "List Sub Channel",
    "Add Sub Channel",
    "Edit Sub Channel",
    "Delete Sub Channel",
  ]),
  entry("/api/order-booker", [
    "List Order Booker",
    "Add Order Booker",
    "Edit Order Booker",
    "Delete Order Booker",
  ]),

  entry("/api/zone", ["Zone List", "Add Zone", "Edit Zone", "Add Zone Bulk"]),
  entry("/api/group", ["Group List", "Add Group", "Edit Group"]),
  entry("/api/region", [
    "Region List",
    "Add Region",
    "Edit Region",
    "Add Region Bulk",
  ]),
  entry("/api/city", ["City List", "Add City", "Edit City", "Add City Bulk"]),
  entry("/api/distributor-order-booker", [
    "Order Booker List",
    "Add Order Booker",
    "Edit Order Booker",
    "Bulk Add Order Booker",
  ]),
  entry("/api/distributor-zsm", [
    "ZSM List",
    "Add ZSM",
    "Edit ZSM",
    "Delete ZSM",
  ]),
  entry("/api/transporter", ["Transport List", "Add Transport"]),
  entry("/api/distributor", [
    "Distributor List",
    "Add Distributor",
    "Edit Distributor",
    "View Distributor",
  ]),

  entry("/api/opening-inventory", [
    "List Opening Inventory",
    "Add Opening Inventory",
    "Edit Opening Inventory",
    "Delete Opening Inventory",
  ]),
  entry("/api/client-opening", [
    "List Client Opening",
    "Add Client Opening",
    "Edit Client Opening",
    "Delete Client Opening",
  ]),
  entry("/api/vendor-opening", [
    "List Vendor Opening",
    "Add Vendor Opening",
    "Edit Vendor Opening",
    "Delete Vendor Opening",
  ]),
  entry("/api/account-opening", [
    "List Account Opening",
    "Add Account Opening",
    "Edit Account Opening",
    "Delete Account Opening",
  ]),
  entry("/api/invoice-opening", [
    "List invoice Opening",
    "Add invoice Opening",
    "Edit invoice Opening",
    "Delete invoice Opening",
  ]),
  entry("/api/ebf-opening", [
    "List EBF Opening",
    "Add EBF Opening",
    "Edit EBF Opening",
    "Delete EBF Opening",
  ]),
  entry("/api/loan-opening", [
    "List Loan Opening",
    "Add Loan Opening",
    "Edit Loan Opening",
    "Delete Loan Opening",
  ]),
  entry("/api/bad-debt-opening", [
    "List Bad Debt Opening",
    "Add Bad Debt Opening",
    "Edit Bad Debt Opening",
    "Delete Bad Debt Opening",
  ]),
  entry("/api/ebf-account", [
    "List EBF Opening",
    "Add EBF Opening",
    "Edit EBF Opening",
  ]),
  entry(
    "/api/ebf-profit-distribute/preview",
    [
      "List EBF Profit Distribute",
      "Divide EBF Profit",
      "List Payroll",
      "Generate Payroll",
      "View Company Policy",
    ],
    ["GET"],
  ),
  entry(
    "/api/ebf-profit-distribute/divide",
    [
      "Divide EBF Profit",
      "List EBF Profit Distribute",
      "List Payroll",
      "Generate Payroll",
      "View Company Policy",
    ],
    ["POST"],
  ),
  entry(
    "/api/ebf-profit-distribute/create-jv",
    [
      "Divide EBF Profit",
      "List EBF Profit Distribute",
      "List Payroll",
      "Generate Payroll",
      "View Company Policy",
    ],
    ["POST"],
  ),
  entry("/api/loan-account", [
    "List Loan Opening",
    "Add Loan Opening",
    "Edit Loan Opening",
  ]),
  entry("/api/bad-debt-account", [
    "List Bad Debt Opening",
    "Add Bad Debt Opening",
    "Edit Bad Debt Opening",
  ]),

  // Shared voucher fetch used by Sales / Purchase / Returns / Distributor invoice details.
  // Longer prefix than /api/purchase-invoice so View Sales (etc.) is enough — not Purchase-only.
  entry(
    "/api/purchase-invoice/voucher",
    [
      "List Purchase",
      "View Purchase",
      "List PurchaseReturn",
      "View PurchaseReturn",
      "List Sales",
      "View Sales",
      "List SalesReturn",
      "View SalesReturn",
      "Distributor Invoice List",
      "View Distributor Invoice",
      "List Distributor Sales Return",
      "View Distributor Sales Return",
      "List Journal Voucher",
      "View Journal Voucher",
    ],
    ["GET"],
  ),
  // Transaction / distributor docs — gate GET + writes
  entry(
    "/api/purchase-invoice",
    [
      "List Purchase",
      "Add Purchase",
      "Edit Purchase",
      "Delete Purchase",
      "View Purchase",
      "Post Purchase",
      "UnPost Purchase",
      "Add Purchase Bulk",
    ],
    null,
  ),
  entry(
    "/api/purchase-return",
    [
      "List PurchaseReturn",
      "Add PurchaseReturn",
      "Edit PurchaseReturn",
      "Delete PurchaseReturn",
      "View PurchaseReturn",
      "Post PurchaseReturn",
      "UnPost PurchaseReturn",
      "Add PurchaseReturn Bulk",
    ],
    null,
  ),
  entry(
    "/api/sales-invoice",
    withRealize(
      "List Sales",
      "Add Sales",
      "Edit Sales",
      "Delete Sales",
      "View Sales",
      "Post Sales",
      "UnPost Sales",
      "Add Sales Bulk",
      "Add Remarks",
    ),
    null,
  ),
  entry(
    "/api/sales-invoice-return/create",
    ["Add SalesReturn", "Add Distributor Sales Return"],
    ["POST"],
  ),
  entry(
    "/api/sales-invoice-return/bulk-create",
    ["Add SalesReturn Bulk", "Add Distributor Sales Return Bulk"],
    ["POST"],
  ),
  entry(
    "/api/sales-invoice-return/update",
    ["Edit SalesReturn", "Edit Distributor Sales Return"],
    ["PATCH"],
  ),
  entry(
    "/api/sales-invoice-return/delete",
    ["Delete SalesReturn", "Delete Distributor Sales Return"],
    ["PATCH"],
  ),
  entry(
    "/api/sales-invoice-return/post",
    ["Post SalesReturn", "Post Distributor Sales Return"],
    ["PATCH"],
  ),
  entry(
    "/api/sales-invoice-return/bulk-post",
    ["Post SalesReturn", "Post Distributor Sales Return"],
    ["PATCH"],
  ),
  entry(
    "/api/sales-invoice-return/unpost",
    ["UnPost SalesReturn", "UnPost Distributor Sales Return"],
    ["PATCH"],
  ),
  entry(
    "/api/sales-invoice-return/bulk-unpost",
    ["UnPost SalesReturn", "UnPost Distributor Sales Return"],
    ["PATCH"],
  ),
  entry(
    "/api/sales-invoice-return/list",
    ["List SalesReturn", "List Distributor Sales Return"],
    ["GET"],
  ),
  entry(
    "/api/sales-invoice-return/",
    [
      "View SalesReturn",
      "List SalesReturn",
      "View Distributor Sales Return",
      "List Distributor Sales Return",
    ],
    ["GET"],
  ),
  entry(
    "/api/transfer-out",
    [
      "List TransferOut",
      "Add TransferOut",
      "Edit TransferOut",
      "Delete TransferOut",
      "View TransferOut",
      "Post TransferOut",
      "UnPost TransferOut",
      "Add TransferOut Bulk",
    ],
    null,
  ),
  entry(
    "/api/transfer-in",
    [
      "List TransferIn",
      "Edit TransferIn",
      "Delete TransferIn",
      "View TransferIn",
      "Received Transfer In",
      "Add TransferIn Bulk",
    ],
    null,
  ),
  entry(
    "/api/stock-replacement",
    [
      "List Stock Replacement",
      "Add Stock Replacement",
      "Edit Stock Replacement",
      "Delete Stock Replacement",
      "View Stock Replacement",
      "Post Stock Replacement",
      "UnPost Stock Replacement",
      "Add Stock Replacement Bulk",
    ],
    null,
  ),
  entry(
    "/api/stock-adjustment",
    [
      "List Stock Adjustment",
      "Add Stock Adjustment",
      "Edit Stock Adjustment",
      "Delete Stock Adjustment",
      "View Stock Adjustment",
      "Post Stock Adjustment",
      "UnPost Stock Adjustment",
    ],
    null,
  ),
  entry(
    "/api/physical-vs-system-stock",
    [
      "List Physical Stock vs System Stock",
      "Add Physical Stock vs System Stock",
      "Edit Physical Stock vs System Stock",
      "Delete Physical Stock vs System Stock",
      "View Physical Stock vs System Stock",
    ],
    null,
  ),
  entry(
    "/api/physical-vs-system-stock",
    [
      "List Physical Stock vs System Stock",
      "Add Physical Stock vs System Stock",
      "Edit Physical Stock vs System Stock",
      "Delete Physical Stock vs System Stock",
      "View Physical Stock vs System Stock",
    ],
    null,
  ),
  entry(
    "/api/order-booker-target",
    [
      "List Order Booker Target",
      "Add Order Booker Target",
      "Edit Order Booker Target",
      "Delete Order Booker Target",
      "View Order Booker Target",
    ],
    null,
  ),
  entry(
    "/api/Target",
    [
      "List Order Booker Target",
      "Add Order Booker Target",
      "Edit Order Booker Target",
      "Delete Order Booker Target",
      "View Order Booker Target",
    ],
    null,
  ),
  // Realize leaf alone is enough (FEATURE_API_GRANTS + map).
  entry(
    "/api/cash-receipt/create",
    withRealize("Add Cash Receipt"),
    ["POST"],
  ),
  entry(
    "/api/cash-receipt",
    withRealize(
      "List Cash Receipt Voucher",
      "Add Cash Receipt",
      "Edit Cash Receipt",
      "Delete Cash Receipt",
      "View Cash Receipt",
      "Post Cash Receipt",
      "UnPost Cash Receipt",
    ),
    null,
  ),
  entry(
    "/api/cash-payment",
    [
      "List Cash Payment Voucher",
      "Add Cash Payment",
      "Edit Cash Payment",
      "Delete Cash Payment",
      "View Cash Payment",
      "Post Cash Payment",
      "UnPost Cash Payment",
    ],
    null,
  ),
  entry(
    "/api/bank-receipt",
    [
      "List Bank Receipt Voucher",
      "Add Bank Receipt",
      "Edit Bank Receipt",
      "Delete Bank Receipt",
      "View Bank Receipt",
      "Post Bank Receipt",
      "UnPost Bank Receipt",
    ],
    null,
  ),
  entry(
    "/api/bank-payment",
    [
      "List Bank Payment Voucher",
      "Add Bank Payment",
      "Edit Bank Payment",
      "Delete Bank Payment",
      "View Bank Payment",
      "Post Bank Payment",
      "UnPost Bank Payment",
    ],
    null,
  ),
  entry(
    "/api/journal-voucher",
    [
      "List Journal Voucher",
      "Add Journal Voucher",
      "Edit Journal Voucher",
      "Delete Journal Voucher",
      "View Journal Voucher",
      "Post Journal Voucher",
      "UnPost Journal Voucher",
    ],
    null,
  ),
  entry(
    "/api/payment-received",
    withRealize(
      "Payment Receipt List",
      "Add Payment Receipt",
      "Edit Payment Receipt",
      "View Payment Receipt",
      "Payment Recipt Edit",
      "Distributor Payment Receipt List",
      "Add Distributor Payment Receipt",
      "Edit Distributor Payment Receipt",
      "View Distributor Payment Receipt",
      "Distributor Realize Payment",
    ),
    null,
  ),
  entry(
    "/api/adjust-voucher/invoice-adjust-jv",
    ["Invoice Adjust"],
    ["POST"],
  ),
  entry(
    "/api/adjust-voucher/adjust",
    [
      "Knockoff",
      "Distributor Knockoff",
      "Transaction Knockoff",
    ],
    ["POST"],
  ),
  entry(
    "/api/adjust-voucher/knockoff-data",
    [
      "Knockoff",
      "Distributor Knockoff",
      "Transaction Knockoff",
    ],
    ["GET"],
  ),
  entry(
    "/api/adjust-voucher",
    [
      "Knockoff",
      "Distributor Knockoff",
      "Transaction Knockoff",
      "Invoice Adjust",
    ],
    null,
  ),
  // Realize also creates customer cheques.
  entry(
    "/api/customer-cheque/create",
    withRealize("Add Customer Cheque"),
    ["POST"],
  ),
  entry(
    "/api/customer-cheque/bulk-create",
    withRealize("Add Customer Cheque"),
    ["POST"],
  ),
  entry(
    "/api/customer-cheque",
    withRealize(
      "List Customer Cheque",
      "Add Customer Cheque",
      "Delete Customer Cheque",
      "View Customer Cheque",
      "ChangeStatus",
      "Cheque register",
      "Cheque Deposit",
      "Chq Cleare",
    ),
    null,
  ),
  entry(
    "/api/rc",
    [
      "Distributor RC List",
      "Add Distributor RC",
      "Edit Distributor RC",
      "View Distributor RC",
      "Post Distributor RC",
      "UnPost Distributor RC",
      "RC List",
      "Add RC",
      "Edit RC",
      "View RC",
      "Post RC",
      "UnPost RC",
    ],
    null,
  ),
  entry(
    "/api/distributor-sale-order",
    [
      "Distributor SaleOrder List",
      "Distributor SaleOrder Add",
      "Distributor SaleOrder Bulk Add",
      "Distributor SaleOrder View",
      "Distributor Sale Order Edit",
    ],
    null,
  ),
  entry(
    "/api/distributor-delivery-challan",
    ["Order DC List", "Add Order DC", "Edit Order DC", "View Order DC"],
    null,
  ),
  // Sale Order / Invoice forms both load TPSale from this GET.
  entry(
    "/api/distributor-sale-invoice/price-list",
    [
      "Distributor Invoice List",
      "Add Distributor Invoice",
      "View Distributor Invoice",
      "Distributor SaleOrder List",
      "Distributor SaleOrder Add",
      "Distributor SaleOrder Bulk Add",
      "Distributor SaleOrder View",
      "Distributor Sale Order Edit",
      "List Distributor Price List",
      "View Distributor Price List",
      "List Price List",
      "View Price List",
    ],
    ["GET"],
  ),
  entry(
    "/api/distributor-sale-invoice",
    [
      "Distributor Invoice List",
      "Add Distributor Invoice",
      "View Distributor Invoice",
    ],
    null,
  ),

  // Longer than /api/reports, so these GETs are List Sales only.
  entry(
    "/api/reports/sales-reports/sale-invoice-summary",
    ["List Sales"],
    ["GET"],
  ),
  entry(
    "/api/reports/sales-reports/daily-sales-report",
    ["Daily Sales Report"],
    null,
  ),
  entry(
    "/api/reports/sales-reports/invoice-aging",
    ["Invoice Aging"],
    ["POST"],
  ),
  entry(
    "/api/reports/sales-reports/invoice-payment-aging",
    ["Invoice Payment Aging"],
    ["POST"],
  ),
  entry(
    "/api/reports/sales-reports/daily-sales",
    ["List Sales"],
    ["GET"],
  ),
  entry("/api/reports/sales-reports/sales-dump", ["Sales Dump Data"], null),
  entry(
    "/api/reports/sales-reports/sales-dump-with-cost",
    ["Sales Dump Data With Cost"],
    null,
  ),
  entry(
    "/api/reports/sales-reports/dc-report",
    ["DC Report"],
    ["POST"],
  ),
  entry(
    "/api/reports/sales-reports/order-report",
    ["Order Report"],
    ["POST"],
  ),
  entry(
    "/api/reports/sales-reports/visit-report",
    ["Visit Report", "Visit_Report", "VisitReport"],
    ["GET", "POST", "PUT", "PATCH"],
  ),
  entry(
    "/api/reports/account-reports/voucher-invoice-ref",
    ["Voucher Invoice Ref Report"],
    null,
  ),

  // Reports — gate GET as well
  entry("/api/reports/rc-report", ["RC Report"], null),
  entry(
    "/api/reports/sundry-debtor-balance",
    ["Sundry Debtor Balance"],
    null,
  ),
  entry(
    "/api/reports/account-reports/sundry-debtor-balance",
    ["Sundry Debtor Balance"],
    null,
  ),
  entry(
    "/api/reports/order-booker-achievement",
    ["Order Booker Achievement"],
    null,
  ),
  entry(
    "/api/reports/sales-reports/order-booker-achievement",
    ["Order Booker Achievement"],
    null,
  ),
  entry(
    "/api/reports/payment-realize",
    ["Payment Realize Report"],
    null,
  ),
  entry(
    "/api/reports/account-reports/payment-realize",
    ["Payment Realize Report"],
    null,
  ),
  entry(
    "/api/reports/booker-wise-ledger",
    ["Booker Wise Ledger"],
    null,
  ),
  entry(
    "/api/reports/account-reports/booker-wise-ledger",
    ["Booker Wise Ledger"],
    null,
  ),
  entry(
    "/api/reports/account-reports/order-booker-wise-invoice",
    [
      "Order Booker Wise Invoice",
      "Booker Wise Invoice",
      "OrderBooker Wise Invoice",
      "OrderBookerWiseInvoice",
    ],
    ["GET", "POST"],
  ),
  entry(
    "/api/reports/account-reports/tax-report",
    ["Tax Report"],
    ["POST"],
  ),
  entry(
    "/api/reports/account-reports/cash-book",
    ["Cash Book"],
    ["GET", "POST"],
  ),
  entry(
    "/api/reports/account-reports/employee-ledger",
    ["Employee Ledger Report"],
    ["GET", "POST"],
  ),
  entry(
    "/api/reports/account-reports/reconciliation",
    ["Reconciliation"],
    ["GET"],
  ),
  entry(
    "/api/reports/account-reports/transporter-ledger",
    ["Transporter Ledger"],
    ["GET"],
  ),
  entry(
    "/api/reports/account-reports/vendor-wise-client-ledger",
    ["Vendor Wise Client Ledger"],
    ["GET"],
  ),
  entry(
    "/api/reports/account-reports/store-wise-client-ledger",
    [
      "Store Wise Client Ledger Detail",
      "Store Wise Client Ledger Summary",
      "StoreWiseClientLedgerDetail",
      "StoreWiseClientLedgerSummary",
    ],
    ["GET", "POST"],
  ),
  entry("/api/reports/account-reports/log-report", ["Log Report"], ["GET"]),
  entry(
    "/api/reports/cheque-transaction",
    ["Cheque Transaction Report"],
    null,
  ),
  entry(
    "/api/reports/account-reports/cheque-transaction",
    ["Cheque Transaction Report"],
    null,
  ),
  entry(
    "/api/reports/knockoff-remaining",
    ["Knockoff Report"],
    null,
  ),
  entry(
    "/api/reports/account-reports/knockoff-remaining",
    ["Knockoff Report"],
    null,
  ),
  entry(
    "/api/reports/imbalance-vouchers",
    ["Imbalance Vouchers Report"],
    null,
  ),
  entry(
    "/api/reports/account-reports/imbalance-vouchers",
    ["Imbalance Vouchers Report"],
    null,
  ),
  entry(
    "/api/reports/account-summary",
    ["Account Summary Report"],
    null,
  ),
  entry(
    "/api/reports/account-reports/account-summary",
    ["Account Summary Report"],
    null,
  ),
  entry(
    "/api/reports/account-activity",
    ["Account Activity Report"],
    null,
  ),
  entry(
    "/api/reports/account-reports/account-activity",
    ["Account Activity Report"],
    null,
  ),
  entry(
    "/api/reports/period-activity",
    ["Period Activity Report"],
    null,
  ),
  entry(
    "/api/reports/account-reports/period-activity",
    ["Period Activity Report"],
    null,
  ),
  entry(
    "/api/reports/period-expense",
    ["Period Expense And Revenue Report"],
    null,
  ),
  entry(
    "/api/reports/account-reports/period-expense",
    ["Period Expense And Revenue Report"],
    null,
  ),
  entry(
    "/api/reports/period-expense-revenue",
    ["Period Expense And Revenue Report"],
    null,
  ),
  entry(
    "/api/reports/account-reports/period-expense-revenue",
    ["Period Expense And Revenue Report"],
    null,
  ),
  entry(
    "/api/reports/booker-attendance",
    ["Booker Wise AttendanceReport"],
    null,
  ),
  entry(
    "/api/reports/account-reports/booker-attendance",
    ["Booker Wise AttendanceReport"],
    null,
  ),
  entry(
    "/api/Attandance/SortAttandance",
    ["Booker Attendance", "Booker Wise AttendanceReport"],
    ["GET"],
  ),
  entry(
    "/api/distributor/attandance/SortAttandance",
    ["Booker Attendance", "Booker Wise AttendanceReport"],
    ["GET"],
  ),
  entry("/api/Attandance", ["Booker Attendance"], null),
  entry("/api/distributor/attandance", ["Booker Attendance"], null),

  entry("/api/reports/stock-reports/all-stock", ["All Stock"], null),
  // Dedicated prefixes — do NOT share via catch-all /api/reports.
  // Otherwise "Distributor Stock Flow Report" alone unlocks Stock Flow API.
  entry(
    "/api/reports/stock-reports/stock-flow",
    ["Stock Flow Report"],
    null,
  ),
  entry(
    "/api/reports/stock-reports/distributor-stock-flow",
    ["Distributor Stock Flow Report"],
    null,
  ),
  entry("/api/reports/stock-reports/store-ledger", ["Store Ledger"], null),
  entry(
    "/api/reports/stock-reports/inventory-valuation-summary",
    ["Inventory Valuation Summary"],
    null,
  ),
  entry(
    "/api/reports/stock-reports/inventory-valuation",
    ["Inventory Valuation"],
    null,
  ),
  entry("/api/total-product", ["All Stock"], null),
  entry("/api/TotalProduct", ["All Stock"], null),
  entry(
    "/api/reports",
    [
      "All Stock",
      "Inventory Valuation",
      "Inventory Valuation Summary",
      "Invoice Aging",
      "Invoice Payment Aging",
      "Client Aging Ledger",
      "Voucher Invoice Ref Report",
      "Sales Invoice Summary",
      "Client Ledger",
      "Vendor Wise Client Ledger",
      "Daily Sales Report",
      "Sales Dump Data",
      "Sales Dump Data With Cost",
      "Order Booker Achievement",
      "General Ledger",
      "Employee Ledger Report",
      "Tax Report",
      "Trial Balances",
      "Investment Report Between",
      "Purchase Report",
      "Store Ledger",
      "Cheque Transaction Report",
      "Knockoff Report",
      "Sundry Debtor Balance",
      "DC Report",
      "Order Report",
      "Visit Report",
      "Booker Wise Ledger",
      "Booker Attendance",
      "Booker Wise AttendanceReport",
      "Order Booker Wise Invoice",
      "Booker Wise Invoice",
      "OrderBooker Wise Invoice",
      "Payment Realize Report",
      "Transporter Ledger",
      "Period Activity Report",
      "Period Expense And Revenue Report",
      "Account Summary Report",
      "Account Activity Report",
      "Reconciliation",
      "Cash Book",
      "Log Report",
      "SND Attendance",
      "Order Booker Attendance",
      "Imbalance Vouchers Report",
    ],
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
  ),

  entry("/api/department", [
    "List Department",
    "Add Department",
    "Edit Department",
    "Delete Department",
  ]),
  entry("/api/designation", [
    "List Designation",
    "Add Designation",
    "Edit Designation",
    "Delete Designation",
  ]),
  entry("/api/employee", [
    "List HR Employee",
    "Add HR Employee",
    "Edit HR Employee",
    "Delete HR Employee",
  ]),
  entry("/api/allowance-type", [
    "List Allowance Type",
    "Add Allowance Type",
    "Edit Allowance Type",
    "Delete Allowance Type",
  ]),
  entry("/api/deduction-type", [
    "List Deduction Type",
    "Add Deduction Type",
    "Edit Deduction Type",
    "Delete Deduction Type",
  ]),
  entry("/api/holiday-calendar", [
    "List Holiday",
    "Add Holiday",
    "Edit Holiday",
    "Delete Holiday",
  ]),
  entry("/api/leave-type", [
    "List Leave Type",
    "Add Leave Type",
    "Edit Leave Type",
    "Delete Leave Type",
  ]),
];

const sorted = [...apiPermissionMap].sort(
  (a, b) => b.prefix.length - a.prefix.length,
);

const OPEN_API_PATHS = new Set(["/api/user/profile"]);

const LIST_OR_VIEW = /^(List|View)\s+/i;

export const resolveApiPermissions = (path, method) => {
  const normalized = String(path || "")
    .split("?")[0]
    .replace(/\/+$/, "");
  if (OPEN_API_PATHS.has(normalized)) return null;
  const verb = String(method || "GET").toUpperCase();
  const hit = sorted.find((row) => {
    if (!normalized.startsWith(row.prefix)) return false;
    if (row.methods && !row.methods.includes(verb)) return false;
    return true;
  });
  const anyOf = hit?.anyOf ?? null;
  if (!anyOf?.length) return anyOf;
  // List/View must not authorize POST/PATCH/PUT/DELETE — need Add/Edit/Delete/Post…
  if (!WRITE.includes(verb)) return anyOf;
  const writeOnly = anyOf.filter((p) => !LIST_OR_VIEW.test(String(p)));
  return writeOnly.length ? writeOnly : anyOf;
};
