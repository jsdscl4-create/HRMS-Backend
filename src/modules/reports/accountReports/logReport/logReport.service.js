import {
  actionCategoryOf,
  logReportRepository as repo,
} from "./logReport.repository.js";
import { reportScopeBlocksAll } from "../../../../utils/reportScope.js";

const isoOf = (value) => {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString();
};

export const logReportService = async (query) => {
  if (reportScopeBlocksAll(query)) {
    return {
      meta: {
        startDate: query.startDate,
        endDate: query.endDate,
        page: query.page || 1,
        limit: query.limit || 0,
        total: 0,
        totalPages: 0,
        sort: query.sort || "createdAt:desc",
      },
      stats: {},
      rows: [],
    };
  }
  const result = await repo.queryReport(query);
  const rawRows = result.rows || [];

  const actorIds = rawRows.map((row) => row.userId).filter(Boolean);
  let receiptByRef = new Map();
  let receiptUserIds = [];
  let createActorByReceipt = new Map();

  if (query.enrichReceipts !== false) {
    const refs = rawRows.map((row) => row.RefNumber).filter(Boolean);
    const receiptPack = await repo.loadReceiptsByRefs(refs);
    receiptByRef = receiptPack.byRef;
    receiptUserIds = receiptPack.userIds;

    const receiptNumbers = [];
    for (const row of rawRows) {
      const ref = String(row.RefNumber || "").trim();
      const receipt = receiptByRef.get(ref);
      if (receipt?.ReciptNumber) {
        receiptNumbers.push(String(receipt.ReciptNumber));
      }
      if (ref) receiptNumbers.push(ref);
    }
    createActorByReceipt = await repo.loadReceiptActorsByRef(receiptNumbers);
    for (const uid of createActorByReceipt.values()) {
      if (uid) receiptUserIds.push(uid);
    }
  }

  const userMap = await repo.loadUsersByIds([...actorIds, ...receiptUserIds]);

  const rows = rawRows.map((row) => {
    const refNumber = String(row.RefNumber || "").trim();
    const receipt = receiptByRef.get(refNumber) || null;
    const receiptNumber = receipt
      ? String(receipt.ReciptNumber || "")
      : "";
    const receiptUserId =
      (receipt && String(receipt.userId || receipt.createdBy || "")) ||
      createActorByReceipt.get(receiptNumber) ||
      createActorByReceipt.get(refNumber) ||
      "";
    const action = String(row.action || "");
    const userId = row.userId ? String(row.userId) : "";
    const fromLookup = String(row.createdByName || "").trim();
    const fromMap = userId ? userMap.get(userId) || "" : "";
    const createdByName = fromLookup || fromMap;
    const out = {
      id: String(row._id),
      refNumber,
      page: String(row.Page || ""),
      action,
      actionCategory: actionCategoryOf(action),
      createdAt: isoOf(row.createdAt),
      userId,
      createdByName,
      createdBy: createdByName,
      receiptNumber,
      receiptDate: receipt ? String(receipt.ReciptDate || "") : "",
      receiptEnteredById: receiptUserId,
      receiptEnteredByName: receiptUserId
        ? userMap.get(receiptUserId) || ""
        : "",
      responseStatus:
        row.responseStatus == null ? null : Number(row.responseStatus),
    };
    if (query.includePayload) out.payload = row.payload ?? null;
    return out;
  });

  return {
    meta: {
      startDate: query.startDate,
      endDate: query.endDate,
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: result.totalPages,
      sort: query.sort || "createdAt:desc",
    },
    stats: result.stats,
    rows,
  };
};

export const logReportFilterOptionsService = async () => {
  const pages = await repo.distinctPages();
  return {
    pages: pages.map((page) => ({ value: page, label: page })),
    actions: [
      { value: "create", label: "Create" },
      { value: "update", label: "Update" },
      { value: "delete", label: "Delete" },
      { value: "post", label: "Post" },
      { value: "reject", label: "Reject" },
    ],
  };
};
