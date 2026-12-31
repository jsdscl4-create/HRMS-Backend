/**
 * API path prefix → permission labels (any-of).
 * Align labels with frontend PermissionTree leaf labels.
 *
 * Default: gate write methods only so GET option lists stay usable on forms.
 * Reports and user admin list also gate GET.
 * Unmapped paths / GET option endpoints stay open for authenticated users.
 * COA list/stage4 stay open for forms. Report COA lists use assigned ChartOfAccounts; empty assignment shows none; isBoss sees all.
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
  entry("/api/fixed-asset/postDepreciation", ["FIXED ASSET ADD"], ["POST"]),
  entry("/api/FixedAsset/postDepreciation", ["FIXED ASSET ADD"], ["POST"]),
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
  entry("/api/costing", ["Costing"], ["GET", "POST"]),
  entry("/api/Costing", ["Costing"], ["GET", "POST"]),
  entry(
    "/api/financial-year/set-active",
    ["Financial Year", "Administrative"],
    ["PUT"],
  ),
  entry(
    "/api/financial-year/validate-date",
    ["Financial Year", "Administrative"],
    ["POST"],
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
  entry("/api/advance-account", ["Administrative"]),
  entry("/api/EmployeeEBFAccount", [
    "List EBF Opening",
    "Add EBF Opening",
    "Edit EBF Opening",
    "Administrative",
  ]),
  entry("/api/EmployeeLoanAccount", [
    "List Loan Opening",
    "Add Loan Opening",
    "Edit Loan Opening",
    "Administrative",
  ]),
  entry("/api/EmployeeAdvanceAccount", ["Administrative"]),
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
  // Transaction docs — action-specific (Add/Edit must NOT authorize Post/UnPost)
  entry(
    "/api/purchase-invoice/create",
    ["Add Purchase", "Add Purchase Bulk"],
    ["POST"],
  ),
  entry("/api/purchase-invoice/update", ["Edit Purchase"], ["PATCH"]),
  entry("/api/purchase-invoice/post", ["Post Purchase"], ["PATCH"]),
  entry("/api/purchase-invoice/unpost", ["UnPost Purchase"], ["PATCH"]),
  entry(
    "/api/purchase-invoice/list",
    ["List Purchase", "View Purchase"],
    ["GET"],
  ),
  entry(
    "/api/purchase-invoice/",
    ["List Purchase", "View Purchase"],
    ["GET"],
  ),
  entry(
    "/api/purchase-return/create",
    ["Add PurchaseReturn", "Add PurchaseReturn Bulk"],
    ["POST"],
  ),
  entry(
    "/api/purchase-return/bulk-create",
    ["Add PurchaseReturn Bulk", "Add PurchaseReturn"],
    ["POST"],
  ),
  entry(
    "/api/purchase-return/post",
    ["Post PurchaseReturn"],
    ["PATCH"],
  ),
  entry(
    "/api/purchase-return/bulk-post",
    ["Post PurchaseReturn"],
    ["PATCH"],
  ),
  entry(
    "/api/purchase-return/unpost",
    ["UnPost PurchaseReturn"],
    ["PATCH"],
  ),
  entry(
    "/api/purchase-return/bulk-unpost",
    ["UnPost PurchaseReturn"],
    ["PATCH"],
  ),
  entry(
    "/api/purchase-return/delete",
    ["Delete PurchaseReturn"],
    ["PATCH"],
  ),
  entry(
    "/api/purchase-return/list",
    ["List PurchaseReturn", "View PurchaseReturn"],
    ["GET"],
  ),
  entry(
    "/api/purchase-return/",
    ["List PurchaseReturn", "View PurchaseReturn"],
    ["GET"],
  ),
  entry(
    "/api/sales-invoice/create",
    withRealize("Add Sales", "Add Sales Bulk"),
    ["POST"],
  ),
  entry(
    "/api/sales-invoice/bulk-create",
    withRealize("Add Sales Bulk", "Add Sales"),
    ["POST"],
  ),
  entry("/api/sales-invoice/update", withRealize("Edit Sales"), ["PATCH"]),
  entry("/api/sales-invoice/post", ["Post Sales"], ["PATCH"]),
  entry("/api/sales-invoice/bulk-post", ["Post Sales"], ["PATCH"]),
  entry("/api/sales-invoice/unpost", ["UnPost Sales"], ["PATCH"]),
  entry("/api/sales-invoice/bulk-unpost", ["UnPost Sales"], ["PATCH"]),
  entry(
    "/api/sales-invoice/delete",
    ["Delete Sales Invoice", "Delete Sales"],
    ["PATCH"],
  ),
  entry("/api/sales-invoice/remarks", withRealize("Add Remarks", "Edit Sales"), [
    "PATCH",
  ]),
  entry(
    "/api/sales-invoice/list",
    withRealize("List Sales", "View Sales"),
    ["GET"],
  ),
  entry(
    "/api/sales-invoice/options",
    withRealize("List Sales", "View Sales", "Add Sales", "Edit Sales"),
    ["GET"],
  ),
  entry(
    "/api/sales-invoice/by-ids",
    withRealize("List Sales", "View Sales"),
    ["POST"],
  ),
  entry(
    "/api/sales-invoice/remaining-by-refs",
    withRealize("List Sales", "View Sales"),
    ["POST"],
  ),
  entry(
    "/api/sales-invoice/open-by-client",
    withRealize("List Sales", "View Sales"),
    ["GET"],
  ),
  entry(
    "/api/sales-invoice/",
    withRealize("List Sales", "View Sales"),
    ["GET"],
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
    "/api/transfer-out/create",
    ["Add TransferOut", "Add TransferOut Bulk"],
    ["POST"],
  ),
  entry(
    "/api/transfer-out/bulk-create",
    ["Add TransferOut Bulk", "Add TransferOut"],
    ["POST"],
  ),
  entry("/api/transfer-out/update", ["Edit TransferOut"], ["PATCH"]),
  entry("/api/transfer-out/delete", ["Delete TransferOut"], ["PATCH"]),
  entry("/api/transfer-out/post", ["Post TransferOut"], ["PATCH"]),
  entry("/api/transfer-out/bulk-post", ["Post TransferOut"], ["PATCH"]),
  entry("/api/transfer-out/unpost", ["UnPost TransferOut"], ["PATCH"]),
  entry("/api/transfer-out/bulk-unpost", ["UnPost TransferOut"], ["PATCH"]),
  entry(
    "/api/transfer-out/list",
    ["List TransferOut", "View TransferOut"],
    ["GET"],
  ),
  entry(
    "/api/transfer-out/",
    ["List TransferOut", "View TransferOut"],
    ["GET"],
  ),
  entry(
    "/api/transfer-in/create",
    ["Add TransferIn Bulk", "Received Transfer In"],
    ["POST"],
  ),
  entry(
    "/api/transfer-in/bulk-create",
    ["Add TransferIn Bulk"],
    ["POST"],
  ),
  entry("/api/transfer-in/update", ["Edit TransferIn"], ["PATCH"]),
  entry("/api/transfer-in/delete", ["Delete TransferIn"], ["PATCH"]),
  entry(
    "/api/transfer-in/post",
    ["Received Transfer In", "Edit TransferIn"],
    ["PATCH"],
  ),
  entry(
    "/api/transfer-in/receive",
    ["Received Transfer In"],
    ["PATCH"],
  ),
  entry(
    "/api/transfer-in/list",
    ["List TransferIn", "View TransferIn"],
    ["GET"],
  ),
  entry(
    "/api/transfer-in/",
    ["List TransferIn", "View TransferIn"],
    ["GET"],
  ),
  entry(
    "/api/stock-replacement/create",
    ["Add Stock Replacement", "Add Stock Replacement Bulk"],
    ["POST"],
  ),
  entry(
    "/api/stock-replacement/bulk-create",
    ["Add Stock Replacement Bulk", "Add Stock Replacement"],
    ["POST"],
  ),
  entry(
    "/api/stock-replacement/update",
    ["Edit Stock Replacement"],
    ["PATCH"],
  ),
  entry(
    "/api/stock-replacement/delete",
    ["Delete Stock Replacement"],
    ["PATCH"],
  ),
  entry(
    "/api/stock-replacement/post",
    ["Post Stock Replacement"],
    ["PATCH"],
  ),
  entry(
    "/api/stock-replacement/bulk-post",
    ["Post Stock Replacement"],
    ["PATCH"],
  ),
  entry(
    "/api/stock-replacement/unpost",
    ["UnPost Stock Replacement"],
    ["PATCH"],
  ),
  entry(
    "/api/stock-replacement/bulk-unpost",
    ["UnPost Stock Replacement"],
    ["PATCH"],
  ),
  entry(
    "/api/stock-replacement/list",
    ["List Stock Replacement", "View Stock Replacement"],
    ["GET"],
  ),
  entry(
    "/api/stock-replacement/",
    ["List Stock Replacement", "View Stock Replacement"],
    ["GET"],
  ),
  entry(
    "/api/stock-adjustment/create",
    ["Add Stock Adjustment"],
    ["POST"],
  ),
  entry(
    "/api/stock-adjustment/update",
    ["Edit Stock Adjustment"],
    ["PATCH"],
  ),
  entry(
    "/api/stock-adjustment/bulk-post",
    ["Post Stock Adjustment"],
    ["PATCH"],
  ),
  entry(
    "/api/stock-adjustment/bulk-unpost",
    ["UnPost Stock Adjustment"],
    ["PATCH"],
  ),
  entry(
    "/api/stock-adjustment/delete",
    ["Delete Stock Adjustment"],
    ["DELETE"],
  ),
  entry(
    "/api/stock-adjustment/list",
    ["List Stock Adjustment", "View Stock Adjustment"],
    ["GET"],
  ),
  entry(
    "/api/stock-adjustment/",
    ["List Stock Adjustment", "View Stock Adjustment"],
    ["GET"],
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
    "/api/order-booker-target/create",
    ["Add Order Booker Target"],
    ["POST"],
  ),
  entry(
    "/api/order-booker-target/updateTarget",
    ["Edit Order Booker Target"],
    ["PUT", "PATCH"],
  ),
  entry(
    "/api/order-booker-target/deleteTarget",
    ["Delete Order Booker Target"],
    ["DELETE"],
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
  entry("/api/Target/create", ["Add Order Booker Target"], ["POST"]),
  entry(
    "/api/Target/updateTarget",
    ["Edit Order Booker Target"],
    ["PUT", "PATCH"],
  ),
  entry(
    "/api/Target/deleteTarget",
    ["Delete Order Booker Target"],
    ["DELETE"],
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
    withRealize("Add Cash Receipt", "Post Cash Receipt"),
    ["POST"],
  ),
  entry(
    "/api/cash-receipt/update",
    withRealize("Edit Cash Receipt", "Post Cash Receipt", "UnPost Cash Receipt"),
    ["PATCH"],
  ),
  entry(
    "/api/cash-receipt/delete",
    withRealize("Delete Cash Receipt"),
    ["PATCH", "DELETE"],
  ),
  entry(
    "/api/cash-receipt/post",
    withRealize("Post Cash Receipt"),
    ["PATCH"],
  ),
  entry(
    "/api/cash-receipt/unpost",
    withRealize("UnPost Cash Receipt"),
    ["PATCH"],
  ),
  entry(
    "/api/cash-receipt/list",
    withRealize("List Cash Receipt Voucher", "View Cash Receipt"),
    ["GET"],
  ),
  entry(
    "/api/cash-receipt/",
    withRealize("List Cash Receipt Voucher", "View Cash Receipt"),
    ["GET"],
  ),
  entry(
    "/api/cash-payment/create",
    ["Add Cash Payment", "Post Cash Payment"],
    ["POST"],
  ),
  entry(
    "/api/cash-payment/update",
    ["Edit Cash Payment", "Post Cash Payment", "UnPost Cash Payment"],
    ["PATCH"],
  ),
  entry(
    "/api/cash-payment/delete",
    ["Delete Cash Payment"],
    ["DELETE"],
  ),
  entry("/api/cash-payment/post", ["Post Cash Payment"], ["PATCH"]),
  entry("/api/cash-payment/unpost", ["UnPost Cash Payment"], ["PATCH"]),
  entry(
    "/api/cash-payment/list",
    ["List Cash Payment Voucher", "View Cash Payment"],
    ["GET"],
  ),
  entry(
    "/api/cash-payment/",
    ["List Cash Payment Voucher", "View Cash Payment"],
    ["GET"],
  ),
  entry(
    "/api/bank-receipt/create",
    ["Add Bank Receipt", "Post Bank Receipt"],
    ["POST"],
  ),
  entry(
    "/api/bank-receipt/update",
    ["Edit Bank Receipt", "Post Bank Receipt", "UnPost Bank Receipt"],
    ["PATCH"],
  ),
  entry("/api/bank-receipt/post", ["Post Bank Receipt"], ["PATCH"]),
  entry("/api/bank-receipt/unpost", ["UnPost Bank Receipt"], ["PATCH"]),
  entry(
    "/api/bank-receipt/list",
    ["List Bank Receipt Voucher", "View Bank Receipt"],
    ["GET"],
  ),
  entry(
    "/api/bank-receipt/",
    ["List Bank Receipt Voucher", "View Bank Receipt"],
    ["GET"],
  ),
  entry(
    "/api/bank-payment/create",
    ["Add Bank Payment", "Post Bank Payment"],
    ["POST"],
  ),
  entry(
    "/api/bank-payment/update",
    ["Edit Bank Payment", "Post Bank Payment", "UnPost Bank Payment"],
    ["PATCH"],
  ),
  entry(
    "/api/bank-payment/delete",
    ["Delete Bank Payment"],
    ["DELETE"],
  ),
  entry("/api/bank-payment/post", ["Post Bank Payment"], ["PATCH"]),
  entry("/api/bank-payment/unpost", ["UnPost Bank Payment"], ["PATCH"]),
  entry(
    "/api/bank-payment/list",
    ["List Bank Payment Voucher", "View Bank Payment"],
    ["GET"],
  ),
  entry(
    "/api/bank-payment/",
    ["List Bank Payment Voucher", "View Bank Payment"],
    ["GET"],
  ),
  entry(
    "/api/journal-voucher/create",
    ["Add Journal Voucher", "Post Journal Voucher"],
    ["POST"],
  ),
  entry(
    "/api/journal-voucher/update",
    ["Edit Journal Voucher", "Post Journal Voucher", "UnPost Journal Voucher"],
    ["PATCH"],
  ),
  entry("/api/journal-voucher/post", ["Post Journal Voucher"], ["PATCH"]),
  entry("/api/journal-voucher/unpost", ["UnPost Journal Voucher"], ["PATCH"]),
  entry(
    "/api/journal-voucher/list",
    ["List Journal Voucher", "View Journal Voucher"],
    ["GET"],
  ),
  entry(
    "/api/journal-voucher/",
    ["List Journal Voucher", "View Journal Voucher"],
    ["GET"],
  ),
  entry(
    "/api/payment-received/create",
    withRealize(
      "Add Payment Receipt",
      "Add Distributor Payment Receipt",
    ),
    ["POST"],
  ),
  entry(
    "/api/payment-received/post-voucher",
    withRealize(
      "Add Payment Receipt",
      "Edit Payment Receipt",
      "Payment Recipt Edit",
      "Add Distributor Payment Receipt",
      "Edit Distributor Payment Receipt",
      "Distributor Realize Payment",
    ),
    ["POST"],
  ),
  entry(
    "/api/payment-received/update",
    ["Edit Payment Receipt", "Payment Recipt Edit"],
    ["PATCH"],
  ),
  entry(
    "/api/payment-received/delete",
    ["Delete Payment Receipt"],
    ["PATCH"],
  ),
  entry(
    "/api/payment-received/unpost-voucher",
    withRealize(
      "Add Payment Receipt",
      "Edit Payment Receipt",
      "Payment Recipt Edit",
      "Add Distributor Payment Receipt",
      "Edit Distributor Payment Receipt",
      "Distributor Realize Payment",
    ),
    ["POST"],
  ),
  entry(
    "/api/payment-received/list",
    withRealize(
      "Payment Receipt List",
      "View Payment Receipt",
      "Distributor Payment Receipt List",
      "View Distributor Payment Receipt",
    ),
    ["GET"],
  ),
  entry(
    "/api/payment-received/",
    withRealize(
      "Payment Receipt List",
      "View Payment Receipt",
      "Distributor Payment Receipt List",
      "View Distributor Payment Receipt",
    ),
    ["GET"],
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
    "/api/customer-cheque/status",
    withRealize(
      "ChangeStatus",
      "Cheque Deposit",
      "Chq Cleare",
      "Cheque register",
    ),
    ["PATCH"],
  ),
  entry(
    "/api/customer-cheque/list",
    withRealize(
      "List Customer Cheque",
      "View Customer Cheque",
      "Cheque register",
      "Cheque Deposit",
      "Chq Cleare",
    ),
    ["GET"],
  ),
  entry(
    "/api/customer-cheque/unused",
    withRealize(
      "List Customer Cheque",
      "View Customer Cheque",
      "Invoice Aging",
      "Cheque register",
      "Cheque Deposit",
      "Chq Cleare",
    ),
    ["GET"],
  ),
  entry(
    "/api/customer-cheque/Allunused",
    withRealize(
      "List Customer Cheque",
      "View Customer Cheque",
      "Invoice Aging",
      "Cheque register",
      "Cheque Deposit",
      "Chq Cleare",
    ),
    ["GET"],
  ),
  entry(
    "/api/customer-cheque/allunused",
    withRealize(
      "List Customer Cheque",
      "View Customer Cheque",
      "Invoice Aging",
    ),
    ["GET"],
  ),
  entry(
    "/api/customer-cheque/open-invoices",
    withRealize("Add Customer Cheque", "List Customer Cheque"),
    ["GET"],
  ),
  entry(
    "/api/customer-cheque/delete",
    ["Delete Customer Cheque"],
    ["DELETE"],
  ),
  entry(
    "/api/customer-cheque/",
    withRealize(
      "List Customer Cheque",
      "View Customer Cheque",
      "Delete Customer Cheque",
      "Cheque register",
      "Cheque Deposit",
      "Chq Cleare",
      "ChangeStatus",
    ),
    null,
  ),
  entry(
    "/api/CustomerChqRecived",
    withRealize(
      "Add Customer Cheque",
      "List Customer Cheque",
      "View Customer Cheque",
      "Delete Customer Cheque",
      "Invoice Aging",
      "Cheque register",
      "Cheque Deposit",
      "Chq Cleare",
      "ChangeStatus",
    ),
    null,
  ),
  entry(
    "/CustomerChqRecived",
    withRealize(
      "Add Customer Cheque",
      "List Customer Cheque",
      "View Customer Cheque",
      "Delete Customer Cheque",
      "Invoice Aging",
      "Cheque register",
      "Cheque Deposit",
      "Chq Cleare",
      "ChangeStatus",
    ),
    null,
  ),
  entry(
    "/api/rc/create",
    ["Add RC", "Add Distributor RC", "Post RC", "Post Distributor RC"],
    ["POST"],
  ),
  entry(
    "/api/rc/update",
    ["Edit RC", "Edit Distributor RC", "Post RC", "Post Distributor RC"],
    ["PATCH"],
  ),
  entry(
    "/api/rc/post",
    ["Post RC", "Post Distributor RC"],
    ["PATCH"],
  ),
  entry(
    "/api/rc/unpost",
    ["UnPost RC", "UnPost Distributor RC"],
    ["PATCH"],
  ),
  entry(
    "/api/rc/list",
    [
      "RC List",
      "View RC",
      "Distributor RC List",
      "View Distributor RC",
      "Edit RC",
      "Edit Distributor RC",
    ],
    ["GET"],
  ),
  entry(
    "/api/rc/",
    [
      "RC List",
      "View RC",
      "Distributor RC List",
      "View Distributor RC",
    ],
    ["GET"],
  ),
  entry(
    "/api/distributor-sale-order/delete",
    ["Delete Distributor SaleOrder"],
    ["PATCH"],
  ),
  entry(
    "/api/distributor-sale-order",
    [
      "Distributor SaleOrder List",
      "Distributor SaleOrder Add",
      "Distributor SaleOrder Bulk Add",
      "Distributor SaleOrder View",
      "Distributor Sale Order Edit",
      "Delete Distributor SaleOrder",
    ],
    null,
  ),
  entry(
    "/api/distributor-delivery-challan/delete",
    ["Delete Order DC"],
    ["PATCH"],
  ),
  entry(
    "/api/distributor-delivery-challan",
    [
      "Order DC List",
      "Add Order DC",
      "Edit Order DC",
      "View Order DC",
      "Delete Order DC",
    ],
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
    "/api/distributor-sale-invoice/delete",
    ["Delete Distributor Invoice"],
    ["PATCH"],
  ),
  entry(
    "/api/distributor-sale-invoice",
    [
      "Distributor Invoice List",
      "Add Distributor Invoice",
      "View Distributor Invoice",
      "Delete Distributor Invoice",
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
    "/api/reports/account-reports/general-ledger/ContraAccount",
    ["General Ledger"],
    ["GET"],
  ),
  entry("/api/GernalLager/ContraAccount", ["General Ledger"], ["GET"]),
  entry("/GernalLager/ContraAccount", ["General Ledger"], ["GET"]),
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

/** Infer CRUD/post action from API path so Add never authorizes UnPost. */
const inferWriteAction = (path) => {
  const p = String(path || "").toLowerCase();
  if (p.includes("/bulk-unpost") || /\/unpost(?:\/|$)/.test(p)) return "unpost";
  if (
    p.includes("/bulk-post") ||
    p.includes("/post-voucher") ||
    /\/post(?:\/|$)/.test(p)
  ) {
    return "post";
  }
  if (p.includes("/bulk-create") || /\/create(?:\/|$)/.test(p)) return "add";
  if (/\/delete(?:\/|$)/.test(p)) return "delete";
  if (/\/update(?:\/|$)/.test(p) || /\/remarks(?:\/|$)/.test(p)) return "edit";
  if (/\/status(?:\/|$)/.test(p) || /\/receive(?:\/|$)/.test(p)) return "status";
  return null;
};

const matchesWriteAction = (permission, action) => {
  const text = String(permission || "").trim();
  switch (action) {
    case "unpost":
      return /^(UnPost|Unpost)\b/i.test(text);
    case "post":
      return (
        /^(Post|Received)\b/i.test(text) && !/^(UnPost|Unpost)\b/i.test(text)
      );
    case "add":
      return /^(Add|Received)\b/i.test(text);
    case "edit":
      return /^(Edit|ChangeStatus|Payment Recipt Edit)\b/i.test(text);
    case "delete":
      return /^Delete\b/i.test(text);
    case "status":
      return /^(ChangeStatus|Cheque Deposit|Chq Cleare|Cheque register|Edit|Received)\b/i.test(
        text,
      );
    default:
      return true;
  }
};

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
  // GET stays any-of (List/View/…)
  if (!WRITE.includes(verb)) return anyOf;

  // Path action wins: /unpost → UnPost* only, /create → Add*, etc.
  const action = inferWriteAction(normalized);
  if (action) {
    const matched = anyOf.filter((permission) =>
      matchesWriteAction(permission, action),
    );
    if (matched.length) return matched;
  }

  // List/View must not authorize writes when action cannot be inferred.
  const writeOnly = anyOf.filter((p) => !LIST_OR_VIEW.test(String(p)));
  return writeOnly.length ? writeOnly : anyOf;
};
