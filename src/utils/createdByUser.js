import UserModel from "../model/user.model.js";
import { idHex } from "./objectId.js";

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

export const userDisplayName = (user) => {
  if (user == null || user === "") return "";
  if (typeof user === "string" || typeof user === "number") {
    const text = String(user).trim();
    if (!text || OBJECT_ID.test(text)) return "";
    return text;
  }
  if (typeof user !== "object") return "";

  const first = String(user.firstname ?? user.firstName ?? "").trim();
  const last = String(user.lastname ?? user.lastName ?? "").trim();
  return (
    [first, last].filter(Boolean).join(" ") ||
    String(user.name ?? user.username ?? user.email ?? "").trim()
  );
};

const createdByIdOf = (doc) =>
  idHex(doc?.createdBy) || idHex(doc?.createBy) || idHex(doc?.CreatedBy) || "";

/** Populate left an id or empty ref; load the creator and keep the name on the voucher. */
export const attachCreatedByUser = async (doc) => {
  if (!doc || typeof doc !== "object") return doc;

  const existingName =
    userDisplayName(doc.createdBy) ||
    userDisplayName(doc.createBy) ||
    String(doc.createdByName ?? "").trim();
  if (existingName) {
    doc.createdByName = existingName;
    return doc;
  }

  const userId = createdByIdOf(doc);
  if (!userId) return doc;

  const user = await UserModel.findById(userId)
    .select("firstname lastname")
    .lean();
  if (!user) return doc;

  const name = userDisplayName(user);
  doc.createdBy = {
    _id: user._id,
    firstname: user.firstname || "",
    lastname: user.lastname || "",
  };
  if (name) doc.createdByName = name;
  return doc;
};

export const attachCreatedByUsers = async (docs) => {
  if (docs == null) return docs;
  if (!Array.isArray(docs)) return attachCreatedByUser(docs);
  await Promise.all(docs.map((doc) => attachCreatedByUser(doc)));
  return docs;
};
