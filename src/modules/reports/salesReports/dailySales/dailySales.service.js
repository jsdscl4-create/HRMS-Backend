import { DistrbutorInvoice } from "../../../distributor/saleInvoice/saleInvoice.model.js";
import { InvoiceOpening } from "../../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { SalesInvoice } from "../../../transactions/saleInvoice/salesInvoice.model.js";
import { idMatchList } from "../../../../utils/objectId.js";

const storeIdsOf = (store) =>
  store
    ? String(store)
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

const applyStore = (match, store, storeIds) => {
  if (store && store !== "All") {
    match.Store = storeIds.length ? { $in: idMatchList(storeIds) } : undefined;
  }
  return match;
};

const findPostedSales = (startDate, endDate, store, storeIds) => {
  const match = applyStore(
    {
      SalesInvoiceDate: {
        $gte: startDate,
        $lte: endDate,
      },
      PostStatus: true,
    },
    store,
    storeIds,
  );
  return SalesInvoice.collection.find(match).toArray();
};

const findPostedDistributor = (startDate, endDate, store, storeIds) => {
  const match = applyStore(
    {
      InvoiceDate: {
        $gte: startDate,
        $lte: endDate,
      },
      PostStatus: "true",
    },
    store,
    storeIds,
  );
  return DistrbutorInvoice.collection.find(match).toArray();
};

const currentOrderBookerRows = (sales, distributor, OrderBooker) => {
  if (OrderBooker !== "All") {
    const OrderBookerArray = [...OrderBooker?.split(",")];
    return sales.filter((item) => {
      return (
        !OrderBooker ||
        OrderBookerArray.includes(item?.OrderBookerTo) ||
        OrderBookerArray.includes(item?.OrderBookerFrom) ||
        OrderBookerArray.includes(item?.OrderBooker)
      );
    });
  }
  return sales.concat(distributor);
};

const openingLines = async (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const OpeningInvoices = await InvoiceOpening.find().lean();
  const Opening = (OpeningInvoices[0]?.InvoiceData || []).filter((item) => {
    const d = new Date(item.date);
    return d >= start && d <= end;
  });
  return Opening.filter(
    (item) => Number(item?.Amount) !== Number(item.RecivedAmount),
  ).map((val) => ({
    ...val,
    PostStatus: true,
  }));
};

/**
 * Old getOnlyInvoiceAging1.
 * onlyCurrunt=true: posted sales, then distributor when OrderBooker is All.
 * Otherwise: unpaid opening lines, then unpaid sales. No distributor.
 */
export const dailySalesService = async (query = {}) => {
  const { startDate, endDate, Store, onlyCurrunt, OrderBooker, store } =
    query;
  const storeArray = storeIdsOf(store);

  const [sales, distributor] = await Promise.all([
    findPostedSales(startDate, endDate, store, storeArray),
    findPostedDistributor(startDate, endDate, store, storeArray),
  ]);

  if (onlyCurrunt == "true") {
    return currentOrderBookerRows(sales, distributor, OrderBooker);
  }

  const opening = await openingLines(startDate, endDate);
  const totaldata = opening.concat(sales);
  let allData = totaldata.filter(
    (item) => item?.TotalAmount !== item?.RecivedAmount,
  );
  if (Store && Store !== "") {
    allData = totaldata.filter((item) =>
      storeArray.includes(item?.Store?.toString()),
    );
  }
  return allData;
};
