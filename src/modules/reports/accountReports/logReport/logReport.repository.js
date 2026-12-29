import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";
import { idMatchList } from "../../../../utils/objectId.js";
import { PaymentReceived } from "../../../transactions/paymentReceived/paymentReceived.model.js";
import { ActivityLog } from "./activityLog.model.js";

export const toMatchIds = (ids = []) => {
  const out = [];
  for (const id of ids) {
    const str = String(id || "").trim();
    if (!str) continue;
    out.push(str);
    if (mongoose.Types.ObjectId.isValid(str) && str.length === 24) {
      try {
        out.push(new mongoose.Types.ObjectId(str));
      } catch {
        /* skip */
      }
    }
  }
  return out;
};

const escapeRegex = (value) =>
  String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const actionCategoryOf = (action = "") => {
  const text = String(action || "").toLowerCase();
  if (["create", "add"].some((t) => text.includes(t))) return "create";
  if (["update", "edit"].some((t) => text.includes(t))) return "update";
  if (["delete", "remove"].some((t) => text.includes(t))) return "delete";
  if (text.includes("post")) return "post";
  if (text.includes("reject")) return "reject";
  return "other";
};

const parseSort = (sort = "createdAt:desc") => {
  const [fieldRaw, dirRaw] = String(sort || "createdAt:desc").split(":");
  const allowed = new Set([
    "createdAt",
    "RefNumber",
    "Page",
    "action",
    "responseStatus",
  ]);
  const field = allowed.has(fieldRaw) ? fieldRaw : "createdAt";
  const dir = String(dirRaw || "desc").toLowerCase() === "asc" ? 1 : -1;
  return { [field]: dir };
};

/** Local calendar day bounds — parity with old getLogReport setHours. */
const startOfDay = (yyyyMmDd) => {
  const [y, m, d] = String(yyyyMmDd)
    .split("-")
    .map((n) => Number(n));
  return new Date(y, m - 1, d, 0, 0, 0, 0);
};

const endOfDay = (yyyyMmDd) => {
  const [y, m, d] = String(yyyyMmDd)
    .split("-")
    .map((n) => Number(n));
  return new Date(y, m - 1, d, 23, 59, 59, 999);
};

const userNameOf = (user) => {
  if (!user) return "";
  return [user.firstname, user.lastname].filter(Boolean).join(" ").trim();
};

class LogReportRepository {
  constructor() {
    this._indexed = false;
  }

  async ensureIndexes() {
    if (this._indexed) return;
    this._indexed = true;
    try {
      await Promise.all([
        ActivityLog.collection.createIndex({ createdAt: -1 }),
        ActivityLog.collection.createIndex({ userId: 1, createdAt: -1 }),
        ActivityLog.collection.createIndex({ RefNumber: 1 }),
        ActivityLog.collection.createIndex({ Page: 1, createdAt: -1 }),
        PaymentReceived.collection.createIndex({ ReciptNumber: 1 }),
        PaymentReceived.collection.createIndex({ Voucher: 1 }),
      ]);
    } catch {
      /* best-effort */
    }
  }

  buildMatch({
    startDate,
    endDate,
    userIds = [],
    actions = [],
    pageModule = "",
    q = "",
  }) {
    const match = {
      createdAt: {
        $gte: startOfDay(startDate),
        $lte: endOfDay(endDate),
      },
    };

    if (userIds.length) {
      match.userId = { $in: toMatchIds(userIds) };
    }

    if (pageModule) {
      match.Page = {
        $regex: `^${escapeRegex(pageModule)}$`,
        $options: "i",
      };
    }

    if (actions.length) {
      match.$and = match.$and || [];
      match.$and.push({
        $or: actions.map((action) => ({
          action: { $regex: escapeRegex(action), $options: "i" },
        })),
      });
    }

    if (q) {
      const rx = { $regex: escapeRegex(q), $options: "i" };
      match.$and = match.$and || [];
      match.$and.push({
        $or: [{ RefNumber: rx }, { Page: rx }, { action: rx }],
      });
    }

    return match;
  }

  async queryReport(filters) {
    await this.ensureIndexes();
    const match = this.buildMatch(filters);
    const sort = parseSort(filters.sort);
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.max(1, Number(filters.limit) || 50);
    const skip = (page - 1) * limit;
    const includePayload = filters.includePayload === true;

    const rowProject = {
      _id: 1,
      userId: 1,
      action: 1,
      Page: 1,
      RefNumber: 1,
      responseStatus: 1,
      createdAt: 1,
      createdByName: {
        $trim: {
          input: {
            $concat: [
              {
                $ifNull: [{ $arrayElemAt: ["$_actor.firstname", 0] }, ""],
              },
              " ",
              {
                $ifNull: [{ $arrayElemAt: ["$_actor.lastname", 0] }, ""],
              },
            ],
          },
        },
      },
    };
    if (includePayload) rowProject.payload = 1;

    const pipeline = [
      { $match: match },
      {
        $facet: {
          rows: [
            { $sort: sort },
            { $skip: skip },
            { $limit: limit },
            {
              $lookup: {
                from: "users",
                localField: "userId",
                foreignField: "_id",
                as: "_actor",
              },
            },
            { $project: rowProject },
          ],
          total: [{ $count: "count" }],
          byAction: [
            {
              $group: {
                _id: { $toLower: { $ifNull: ["$action", ""] } },
                count: { $sum: 1 },
              },
            },
          ],
        },
      },
    ];

    const [facet] = await ActivityLog.aggregate(pipeline).allowDiskUse(true);
    const rows = facet?.rows || [];
    const total = Number(facet?.total?.[0]?.count || 0);
    const byAction = facet?.byAction || [];

    const stats = {
      total,
      creates: 0,
      updates: 0,
      deletes: 0,
      posts: 0,
      rejects: 0,
    };
    for (const row of byAction) {
      const category = actionCategoryOf(row._id);
      const count = Number(row.count) || 0;
      if (category === "create") stats.creates += count;
      else if (category === "update") stats.updates += count;
      else if (category === "delete") stats.deletes += count;
      else if (category === "post") stats.posts += count;
      else if (category === "reject") stats.rejects += count;
    }

    return {
      rows,
      total,
      page,
      limit,
      totalPages: total ? Math.ceil(total / limit) : 0,
      stats,
    };
  }

  async loadUsersByIds(ids = []) {
    const matchIds = toMatchIds(ids);
    if (!matchIds.length) return new Map();
    // Native collection — avoids model registration / soft-delete plugin surprises
    const users = await mongoose.connection.db
      .collection("users")
      .find(
        { _id: { $in: matchIds } },
        { projection: { firstname: 1, lastname: 1 } },
      )
      .toArray();
    const map = new Map();
    for (const user of users) {
      const key = String(user._id);
      map.set(key, userNameOf(user));
    }
    return map;
  }

  /** Legacy receipts often lack createdBy — use PaymentReciept "create" log actor. */
  async loadReceiptActorsByRef(refs = []) {
    const unique = [
      ...new Set(refs.map((r) => String(r || "").trim()).filter(Boolean)),
    ];
    if (!unique.length) return new Map();

    const logs = await ActivityLog.collection
      .find(
        {
          RefNumber: { $in: unique },
          Page: { $regex: /^PaymentReciept$/i },
          action: { $regex: /create|add/i },
          userId: { $ne: null },
        },
        { projection: { RefNumber: 1, userId: 1, createdAt: 1 } },
      )
      .sort({ createdAt: 1 })
      .toArray();

    const map = new Map();
    for (const log of logs) {
      const key = String(log.RefNumber || "").trim();
      if (!key || map.has(key)) continue;
      map.set(key, String(log.userId));
    }
    return map;
  }

  async loadReceiptsByRefs(refs = []) {
    const unique = [...new Set(refs.map((r) => String(r || "").trim()).filter(Boolean))];
    if (!unique.length) return { byRef: new Map(), userIds: [] };

    const oidCandidates = unique.filter(
      (r) => mongoose.Types.ObjectId.isValid(r) && r.length === 24,
    );
    const oidList = oidCandidates.map((r) => new mongoose.Types.ObjectId(r));

    const receipts = await PaymentReceived.collection
      .find(
        {
          $or: [
            { ReciptNumber: { $in: unique } },
            { Voucher: { $in: unique } },
            ...(oidList.length ? [{ Voucher: { $in: oidList } }] : []),
          ],
        },
        {
          projection: {
            ReciptNumber: 1,
            ReciptDate: 1,
            Voucher: 1,
            createdBy: 1,
            userId: 1,
          },
        },
      )
      .toArray();

    // Resolve ObjectId vouchers → VoucherNumber for reverse map
    const voucherOids = [];
    for (const rec of receipts) {
      const v = rec.Voucher;
      if (v && typeof v === "object" && v._bsontype === "ObjectID") {
        voucherOids.push(v);
      } else if (
        v &&
        mongoose.Types.ObjectId.isValid(String(v)) &&
        String(v).length === 24
      ) {
        voucherOids.push(new mongoose.Types.ObjectId(String(v)));
      }
    }

    let voucherNumberById = new Map();
    if (voucherOids.length) {
      try {
        const Voucher = mongoose.model(REFS.voucher);
        const vouchers = await Voucher.find({ _id: { $in: idMatchList(voucherOids) } })
          .select({ VoucherNumber: 1 })
          .lean();
        voucherNumberById = new Map(
          vouchers.map((v) => [String(v._id), String(v.VoucherNumber || "")]),
        );
      } catch {
        voucherNumberById = new Map();
      }
    }

    const byRef = new Map();
    const userIds = [];
    for (const rec of receipts) {
      const enteredBy = rec.userId || rec.createdBy || null;
      if (enteredBy) userIds.push(String(enteredBy));
      const voucherStr = rec.Voucher != null ? String(rec.Voucher) : "";
      const voucherNo = voucherNumberById.get(voucherStr) || "";
      const keys = [
        String(rec.ReciptNumber || "").trim(),
        voucherStr,
        voucherNo,
      ].filter(Boolean);
      for (const key of keys) {
        if (!byRef.has(key)) byRef.set(key, rec);
      }
    }

    return { byRef, userIds };
  }

  async distinctPages() {
    await this.ensureIndexes();
    const pages = await ActivityLog.distinct("Page");
    return (pages || [])
      .map((p) => String(p || "").trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  }
}

export const logReportRepository = new LogReportRepository();
