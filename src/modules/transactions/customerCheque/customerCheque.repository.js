import mongoose from "mongoose";
import { Customer } from "../../setups/customerSetups/customer/customer.model.js";
import { Store } from "../../setups/userSetups/store/store.model.js";
import UserModel from "../../../model/user.model.js";
import Voucher from "../../../model/voucher.model.js";
import { SalesInvoice } from "../saleInvoice/salesInvoice.model.js";
import { InvoiceOpening } from "../../setups/openings/invoiceOpening/invoiceOpening.model.js";
import { findMaxNumericCode } from "../../../utils/findMaxCode.js";
import { idMatchList, toObjectId } from "../../../utils/objectId.js";
import { money } from "../../../utils/number.js";
import {
  CUSTOMER_CHEQUE_COLLECTIONS,
  CUSTOMER_CHEQUE_WRITE_COLLECTION,
  attachSalesFlowRefToChequeDocs,
  customerMatchIds,
  findChequeDocById,
  maxCustomerChequeCode,
} from "../../../utils/customerChequeLifecycle.js";
import { CustomerChqReceived } from "./customerCheque.model.js";

const db = () => mongoose.connection.db;

const asId = (value) => {
  const oid = toObjectId(value);
  return oid || value;
};

const attachParty = async (docs) => {
  const customerIds = new Map();
  const storeIds = new Map();
  for (const doc of docs) {
    const customerId = String(doc.Customer?._id || doc.Customer || "").trim();
    const storeId = String(doc.Store?._id || doc.Store || "").trim();
    if (customerId) customerIds.set(customerId, customerId);
    if (storeId) storeIds.set(storeId, storeId);
  }

  const customerMatch = idMatchList([...customerIds.keys()]);
  const storeMatch = idMatchList([...storeIds.keys()]);
  const [customers, stores] = await Promise.all([
    customerMatch.length
      ? Customer.collection
          .find({ _id: { $in: customerMatch } })
          .project({ code: 1, CutomerName: 1, CustomorName: 1 })
          .toArray()
      : [],
    storeMatch.length
      ? Store.collection
          .find({ _id: { $in: storeMatch } })
          .project({ code: 1, StoreName: 1 })
          .toArray()
      : [],
  ]);

  const customerMap = new Map(
    customers.map((row) => [String(row._id), row]),
  );
  const storeMap = new Map(stores.map((row) => [String(row._id), row]));

  return docs.map((doc) => {
    const customerId = String(doc.Customer?._id || doc.Customer || "").trim();
    const storeId = String(doc.Store?._id || doc.Store || "").trim();
    return {
      ...doc,
      Code1: doc.Code1 || doc.code || "",
      code: doc.code || doc.Code1 || "",
      Customer: customerMap.get(customerId) || doc.Customer,
      Store: storeMap.get(storeId) || doc.Store,
    };
  });
};

export class CustomerChequeRepository {
  async findSalesInvoiceByRefOrNo(refOrNo, session) {
    const key = String(refOrNo ?? "").trim();
    if (!key) return null;
    const query = {
      $or: [{ SalesFlowRef: key }, { SalesInvoice: key }],
    };
    return SalesInvoice.findOne(query).session(session ?? null);
  }

  async create(data, session) {
    const payload = {
      ...data,
      code: data.code || data.Code1 || "",
      Code1: data.Code1 || data.code || "",
      Customer: asId(data.Customer),
      Store: data.Store ? asId(data.Store) : undefined,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const result = await db()
      .collection(CUSTOMER_CHEQUE_WRITE_COLLECTION)
      .insertOne(payload, { session });
    return { ...payload, _id: result.insertedId };
  }

  async createMany(docs, session) {
    const created = [];
    for (const doc of docs) {
      created.push(await this.create(doc, session));
    }
    return created;
  }

  async findRawById(id) {
    return findChequeDocById(id);
  }

  async updateRaw(collection, id, patch, session) {
    await db()
      .collection(collection)
      .updateOne(
        { _id: asId(id) },
        { $set: { ...patch, updatedAt: new Date() } },
        { session },
      );
  }

  async deleteRaw(collection, id, session) {
    await db()
      .collection(collection)
      .deleteOne({ _id: asId(id) }, { session });
  }

  async findDetailedById(id) {
    const found = await findChequeDocById(id);
    if (!found) return null;
    const [doc] = await attachSalesFlowRefToChequeDocs(
      await attachParty([found.raw]),
    );
    return doc;
  }

  async findDetailedByIds(ids = []) {
    if (!ids.length) return [];
    const docs = [];
    for (const id of ids) {
      const found = await findChequeDocById(id);
      if (found) docs.push(found.raw);
    }
    return attachSalesFlowRefToChequeDocs(await attachParty(docs));
  }

  async findAll() {
    const docs = [];
    for (const name of CUSTOMER_CHEQUE_COLLECTIONS) {
      const rows = await db()
        .collection(name)
        .find({})
        .sort({ ChqDate: -1, _id: -1 })
        .toArray();
      docs.push(...rows);
    }
    docs.sort((a, b) => String(b.ChqDate || "").localeCompare(String(a.ChqDate || "")));
    return attachSalesFlowRefToChequeDocs(await attachParty(docs));
  }

  async findLastCode1() {
    return maxCustomerChequeCode();
  }

  async findUserCloseMonths(userId) {
    const user = await UserModel.findById(userId)
      .select("userCloseMonth")
      .lean();
    return user?.userCloseMonth || [];
  }

  async findLastBrNumberForMonth(prefix, session) {
    return findMaxNumericCode(Voucher, "VoucherNumber", {
      filter: { VoucherType: "BR" },
      prefix,
      session,
    });
  }

  async createVoucher(data, session) {
    const [created] = await Voucher.create([data], { session });
    return created;
  }

  async findOpenInvoicesForCustomer(customerId) {
    const client = customerMatchIds(customerId);
    if (!client.length) return [];

    const sales = await SalesInvoice.collection
      .find({
        Client: { $in: client },
        PostStatus: { $in: [true, "true"] },
        RemainingAmount: { $gt: 0.009 },
      })
      .project({
        SalesInvoice: 1,
        SalesFlowRef: 1,
        RemainingAmount: 1,
        RecivedAmount: 1,
        TotalAmount: 1,
        SalesInvoiceDate: 1,
        Store: 1,
      })
      .sort({ SalesInvoiceDate: -1 })
      .limit(500)
      .toArray();

    const openings = await InvoiceOpening.collection
      .find({ softDelete: { $ne: true } })
      .project({ InvoiceData: 1 })
      .toArray();

    const openingRows = [];
    const wanted = new Set(client.map(String));
    for (const opening of openings) {
      for (const line of opening.InvoiceData || []) {
        const lineClient = String(line.Client || "").trim();
        if (!wanted.has(lineClient)) continue;
        const remaining = money(
          line.RemaingAmount ?? line.RemainingAmount ?? 0,
        );
        if (remaining <= 0.009) continue;
        openingRows.push({
          SalesInvoice: String(line.Invoice || "").trim(),
          SalesFlowRef: "",
          RemainingAmount: remaining,
          RemaingAmount: remaining,
          RecivedAmount: money(line.RecivedAmount),
          TotalAmount: money(line.Amount ?? line.TotalAmount),
          SalesInvoiceDate: String(line.date || line.Date || "").slice(0, 10),
          Store: line.Store || null,
          Type: "Opening",
          source: "Opening",
        });
      }
    }

    return [
      ...openingRows,
      ...sales.map((row) => ({
        ...row,
        Type: "Current",
        source: "Current",
      })),
    ];
  }
}

export { CustomerChqReceived };
