import { money } from "../../../../utils/number.js";
import { isReportAccountAllowed } from "../../../../utils/userAccess.js";
import {
  GeneralLedgerRepository,
  normalizeStoreId,
} from "../generalLedger/generalLedger.repository.js";
import { GeneralLedgerContraRepository } from "./generalLedgerContra.repository.js";
import {
  attachContraFields,
  rowMatchesContraFilter,
} from "./generalLedgerContra.rules.js";

const ledgerRepo = new GeneralLedgerRepository();
const contraRepo = new GeneralLedgerContraRepository();

const dayBefore = (day) => {
  const [y, m, d] = String(day).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

const cleanText = (value) => {
  const text = String(value ?? "").trim();
  if (!text || text === "undefined" || text === "null") return "";
  return text;
};

const openingRow = (item, storeNameById) => {
  const store = normalizeStoreId(item.store);
  return {
    Type: "VoucherBefore",
    Account: String(item.Account || ""),
    Debit: money(item.Debit),
    Credit: money(item.Credit),
    store,
    StoreName: storeNameById.get(store) || (store === "0" ? "Head Office" : ""),
    VoucherDate: item.VoucherDate || "",
    VoucherNumber: item.VoucherNumber || "",
    Narration: item.Narration || "",
    ContraAccount: null,
    ContraAccountCode: "",
    ContraAccountName: "",
    ContraCount: 0,
  };
};

/**
 * Legacy-shaped ledger rows for one account, plus contra fields on voucher lines.
 * Opening and before-period sums reuse the current General Ledger repository.
 */
export const generalLedgerContraReportService = async (filters, user) => {
  const startDate = String(filters.startDate || "").trim();
  const endDate = String(filters.endDate || "").trim();
  const accountIds = Array.isArray(filters.accountIds) ? filters.accountIds : [];
  const storeIds = Array.isArray(filters.storeIds) ? filters.storeIds : [];
  const contraAccountId = String(filters.contraAccountId || "").trim();

  if (!accountIds.length) return [];

  const rows = [];

  for (const accountId of accountIds) {
    if (!isReportAccountAllowed(accountId, user)) continue;

    const account = await contraRepo.findAccountById(accountId);
    if (!account || String(account.Stage) !== "4") continue;

    const firstOpening = await ledgerRepo.findOpeningForStart(startDate);
    const fyStart = firstOpening?.DateStart || startDate;
    const before = dayBefore(startDate);

    const [periodRaw, beforeSums] = await Promise.all([
      contraRepo.findPeriodLines({
        startDate,
        endDate,
        accountId,
        storeIds,
      }),
      before && fyStart && fyStart <= before
        ? ledgerRepo.findBeforeSums({
            from: fyStart,
            to: before,
            accountIds: [accountId],
            storeIds,
          })
        : Promise.resolve([]),
    ]);

    const periodWithRefs = await ledgerRepo.withPrAndSlInvoiceRefs(periodRaw || []);
    const storeSet = storeIds.length ? new Set(storeIds.map(String)) : null;

    const yearOpening = (firstOpening?.AccountsData || [])
      .map((item) => ({
        Account: String(item.Account || ""),
        Debit: money(item.Debit),
        Credit: money(item.Credit),
        store: normalizeStoreId(
          item.store != null &&
            String(item.store).trim() !== "" &&
            String(item.store) !== "0"
            ? item.store
            : (item.Store ?? "0"),
        ),
      }))
      .filter((item) => {
        if (item.Account !== String(accountId)) return false;
        if (storeSet && !storeSet.has(item.store)) return false;
        return item.Debit || item.Credit;
      });

    const beforeRows = (beforeSums || [])
      .map((row) => ({
        Account: String(row?._id?.Account || ""),
        store: normalizeStoreId(row?._id?.store),
        Debit: money(row.Debit),
        Credit: money(row.Credit),
        VoucherDate: before,
        VoucherNumber: "BEFORE",
        Narration: "Movement before period",
      }))
      .filter((row) => row.Account === String(accountId) && (row.Debit || row.Credit));

    const contraIds = new Set();
    for (const row of periodWithRefs) {
      for (const line of row.allLines || []) {
        const id = String(line?.Account?._id ?? line?.Account ?? "").trim();
        if (id) contraIds.add(id);
      }
    }

    const charts = await contraRepo.findChartAccountsByIds([...contraIds]);
    const chartById = new Map(
      charts.map((doc) => [
        String(doc._id),
        {
          AccountCode: cleanText(doc.AccountCode),
          AccountName: cleanText(doc.AccountName),
        },
      ]),
    );

    const storeNameIds = new Set();
    for (const row of [...yearOpening, ...beforeRows, ...periodWithRefs]) {
      const sid = normalizeStoreId(row.store);
      if (sid && sid !== "0") storeNameIds.add(sid);
    }
    const stores = await ledgerRepo.findStoresByIds([...storeNameIds]);
    const storeNameById = new Map(
      stores.map((doc) => [String(doc._id), cleanText(doc.StoreName)]),
    );
    storeNameById.set("0", "Head Office");

    for (const item of yearOpening) rows.push(openingRow(item, storeNameById));
    for (const item of beforeRows) rows.push(openingRow(item, storeNameById));

    for (const item of periodWithRefs) {
      const withContra = attachContraFields(item, chartById);
      const store = normalizeStoreId(withContra.store);
      const next = {
        Type: "Voucher",
        Account: String(withContra.Account || accountId),
        VoucherNumber: cleanText(withContra.VoucherNumber),
        VoucherType: cleanText(withContra.VoucherType),
        VoucherDate: cleanText(withContra.VoucherDate),
        Debit: money(withContra.Debit),
        Credit: money(withContra.Credit),
        Narration: cleanText(withContra.Narration),
        Ref: cleanText(withContra.Ref),
        InvoiceRef: cleanText(withContra.InvoiceRef),
        SalesFlowRef: cleanText(withContra.SalesFlowRef),
        ClientRef2: cleanText(withContra.ClientRef2),
        Slip: cleanText(withContra.Slip),
        Chq: cleanText(withContra.Chq),
        ChqNumber: cleanText(withContra.ChqNumber),
        store,
        StoreName:
          storeNameById.get(store) || (store === "0" ? "Head Office" : ""),
        voucherId: String(withContra._id || withContra.id || ""),
        ContraAccount: withContra.ContraAccount,
        ContraAccountCode: withContra.ContraAccountCode || "",
        ContraAccountName: withContra.ContraAccountName || "",
        ContraCount: withContra.ContraCount || 0,
        ContraUnknown: Boolean(withContra.ContraUnknown),
      };
      if (withContra.ContraCount > 1) {
        next.ContraList = withContra.ContraList || [];
        next.ContraMore = withContra.ContraMore || 0;
      }
      if (!rowMatchesContraFilter(next, contraAccountId)) continue;
      rows.push(next);
    }
  }

  return rows;
};
