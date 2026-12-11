import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { money } from "../../../../utils/number.js";
import {
  StoreWiseClientLedgerRepository,
  dayBefore,
  sameStoreId,
  textOf,
  toMatchIds,
} from "./storeWiseClientLedger.repository.js";

const repo = new StoreWiseClientLedgerRepository();

const asNum = (value) => {
  const n = Number(
    typeof value === "string" ? String(value).replace(/,/g, "").trim() : value,
  );
  return Number.isFinite(n) ? n : 0;
};

const clientCodeOf = (client) =>
  textOf(client?.SalesFlowRef) || textOf(client?.code);

const clientIdOf = (value) => textOf(value?._id ?? value);

export const storeWiseClientLedgerService = async (body = {}) => {
  const {
    startDate,
    endDate,
    storeId = "",
    view = "Detail",
    printedBy = "",
  } = body;

  if (!storeId || !startDate || !endDate) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.storeWiseClientLedgerRequiredFields,
    );
  }

  await repo.ensureIndexes();

  const [store, openingDoc] = await Promise.all([
    repo.findStore(storeId),
    repo.findOpeningForStart(startDate),
  ]);

  if (!store) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.storeWiseClientLedgerStoreNotFound,
    );
  }

  // Opening first so store-tagged ClientData lines seed the party list.
  const customers = await repo.findCustomersByStore(storeId, openingDoc);

  const clients = new Map(
    customers.map((item) => [String(item._id), item]),
  );
  const clientIds = [...clients.keys()];

  if (!clientIds.length) {
    return {
      rows: [],
      view,
      meta: {
        startDate,
        endDate,
        storeId,
        storeName: textOf(store.StoreName),
        view,
        printedBy,
        reportTitle:
          view === "Summary"
            ? labels.storeWiseClientLedgerSummary
            : labels.storeWiseClientLedgerDetail,
        companyName: labels.companyName || "Pearl Dynamic",
        generatedAt: new Date().toISOString(),
        rowCount: 0,
      },
    };
  }

  const clientMatchIds = toMatchIds(clientIds);
  const yearStart = openingDoc?.DateStart || startDate;
  const before = dayBefore(startDate);
  const openingByClient = new Map();

  const addOpening = (client, debit, credit) => {
    const id = clientIdOf(client);
    if (!id || !clients.has(id)) return;
    const current = openingByClient.get(id) || { debit: 0, credit: 0 };
    current.debit = money(current.debit + asNum(debit));
    current.credit = money(current.credit + asNum(credit));
    openingByClient.set(id, current);
  };

  const orderedClients = [...clients.values()].sort((a, b) =>
    String(a.CutomerName || "").localeCompare(String(b.CutomerName || "")),
  );

  let rows = [];

  // Only opening lines tagged with this store (ClientData.store).
  (openingDoc?.ClientData || []).forEach((item) => {
    if (!sameStoreId(item?.store, storeId)) return;
    addOpening(item.Client, item.Debit, item.Credit);
  });

  if (view === "Summary") {
    // Parallel narrow scans: before-period → opening fold, period → debit/credit.
    const [beforeRows, periodRows] = await Promise.all([
      yearStart <= before
        ? repo.sumBeforeByClient({
            yearStart,
            before,
            clientMatchIds,
          })
        : Promise.resolve([]),
      repo.sumPeriodByClient({
        startDate,
        endDate,
        clientMatchIds,
      }),
    ]);

    beforeRows.forEach((item) =>
      addOpening(item._id, item.debit, item.credit),
    );
    const periodByClient = new Map(
      periodRows.map((item) => [String(item._id || ""), item]),
    );

    rows = orderedClients
      .map((client) => {
        const id = String(client._id);
        const openingParts = openingByClient.get(id) || {
          debit: 0,
          credit: 0,
        };
        const period = periodByClient.get(id) || { debit: 0, credit: 0 };
        const opening = money(openingParts.debit - openingParts.credit);
        const debit = money(period.debit);
        const credit = money(period.credit);
        return {
          client: textOf(client.CutomerName),
          code: clientCodeOf(client),
          opening,
          debit,
          credit,
          closing: money(opening + debit - credit),
        };
      })
      .filter((row) => row.opening || row.debit || row.credit);
  } else {
    if (yearStart <= before) {
      const beforeRows = await repo.sumBeforeByClient({
        yearStart,
        before,
        clientMatchIds,
      });
      beforeRows.forEach((item) =>
        addOpening(item._id, item.debit, item.credit),
      );
    }

    const periodRows = await repo.findPeriodLines({
      startDate,
      endDate,
      clientMatchIds,
    });

    const periodByClient = new Map();
    periodRows.forEach((row) => {
      const id = String(row.client || "");
      if (!periodByClient.has(id)) periodByClient.set(id, []);
      periodByClient.get(id).push(row);
    });

    orderedClients.forEach((client) => {
      const id = String(client._id);
      const openingParts = openingByClient.get(id) || { debit: 0, credit: 0 };
      const lines = periodByClient.get(id) || [];
      const opening = money(openingParts.debit - openingParts.credit);
      if (!opening && lines.length === 0) return;

      let balance = opening;
      const name = textOf(client.CutomerName);
      const code = clientCodeOf(client);

      rows.push({
        client: name,
        code,
        date: before,
        voucherNo: "",
        ref: "",
        narration: "Opening Balance",
        debit: 0,
        credit: 0,
        balance,
      });

      lines.forEach((line) => {
        const debit = money(line.debit);
        const credit = money(line.credit);
        balance = money(balance + debit - credit);
        rows.push({
          client: name,
          code,
          date: textOf(line.date),
          voucherNo: textOf(line.voucherNo),
          ref: textOf(line.ref),
          narration: textOf(line.narration),
          debit,
          credit,
          balance,
          status:
            line.status === false || line.status === "false"
              ? "UnPost"
              : "Post",
        });
      });
    });
  }

  return {
    rows,
    view,
    meta: {
      startDate,
      endDate,
      storeId,
      storeName: textOf(store.StoreName),
      view,
      printedBy,
      reportTitle:
        view === "Summary"
          ? labels.storeWiseClientLedgerSummary
          : labels.storeWiseClientLedgerDetail,
      companyName: labels.companyName || "Pearl Dynamic",
      generatedAt: new Date().toISOString(),
      rowCount: rows.length,
      openingAsOn: before,
    },
  };
};
