import { attachCreatedByUsers } from "./createdByUser.js";
import { toObjectId } from "./objectId.js";

const LINE_REF_FIELDS = [
  "Account",
  "store",
  "Client",
  "Distrbutor",
  "vendor",
  "Transporter",
  "transporter",
];

/** Keep a populate-able id; drop "", null, and other invalid refs. */
export const keepPopulateId = (value) => (toObjectId(value) ? value : undefined);

export const keepPopulateIdList = (value) => {
  if (value == null || value === "") return [];
  const list = Array.isArray(value) ? value : [value];
  return list.filter((item) => Boolean(toObjectId(item)));
};

/** Legacy voucher rows store "" on ObjectId refs; populate throws on those. */
export const sanitizeVoucherRefs = (doc) => {
  if (!doc || typeof doc !== "object") return doc;
  if ("VoucherMainAccount" in doc) {
    doc.VoucherMainAccount = keepPopulateId(doc.VoucherMainAccount);
  }
  if ("createdBy" in doc) {
    const createdById = keepPopulateId(doc.createdBy);
    // Keep a stored display name; only drop empty / invalid populate refs.
    if (createdById) doc.createdBy = createdById;
    else if (doc.createdBy == null || doc.createdBy === "") {
      doc.createdBy = undefined;
    }
  }
  if (Array.isArray(doc.VoucharData)) {
    for (const row of doc.VoucharData) {
      if (!row || typeof row !== "object") continue;
      for (const field of LINE_REF_FIELDS) {
        if (field in row) row[field] = keepPopulateId(row[field]);
      }
    }
  }
  return doc;
};

export const populateLean = async (Model, docs, paths) => {
  if (docs == null) return docs;
  const list = Array.isArray(docs) ? docs : [docs];
  list.forEach(sanitizeVoucherRefs);
  const populated = await Model.populate(list, paths);
  const result = Array.isArray(docs) ? populated : (populated[0] ?? null);
  return attachCreatedByUsers(result);
};
