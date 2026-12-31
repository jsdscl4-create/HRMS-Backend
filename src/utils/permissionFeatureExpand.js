import {
  permissionIdToLabel,
  permissionLabelSet,
} from "../constants/permissionLeaves.constants.js";

const PERMISSION_ALIASES = {
  "Delete Sales": "Delete Sales Invoice",
  "Delete Sale Invoice": "Delete Sales Invoice",
};

const canonical = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (PERMISSION_ALIASES[text]) return PERMISSION_ALIASES[text];
  if (permissionLabelSet.has(text)) return text;
  if (permissionIdToLabel[text]) return permissionIdToLabel[text];
  return text;
};

const permissionLabelToIds = (() => {
  const map = new Map();
  for (const [id, label] of Object.entries(permissionIdToLabel)) {
    const key = String(label || "").trim();
    if (!key) continue;
    const list = map.get(key) || [];
    list.push(id);
    map.set(key, list);
  }
  return map;
})();

/**
 * Feature leaves that alone mean full access to that feature's APIs.
 * Holding the leaf grants the supporting write leaves for auth checks only
 * (does not change the permission tree / UI assignment).
 * List still does NOT grant Add/Edit/Delete for normal CRUD leaves.
 */
export const FEATURE_API_GRANTS = {
  "Sales Invoice Realize": [
    "Add Cash Receipt",
    "Post Cash Receipt",
    "Add Customer Cheque",
    "List Sales",
    "View Sales",
    "List invoice Opening",
    "List Customer",
  ],
  "Realize Payment": [
    "Add Cash Receipt",
    "Post Cash Receipt",
    "Add Customer Cheque",
    "Payment Receipt List",
    "Add Payment Receipt",
    "View Payment Receipt",
    "Edit Payment Receipt",
    "Payment Recipt Edit",
  ],
};

const addLabelAndIds = (out, label) => {
  const key = String(label || "").trim();
  if (!key) return;
  out.add(key);
  for (const id of permissionLabelToIds.get(key) || []) out.add(id);
};

/**
 * Expand held permission tokens to id ↔ label aliases, plus feature API grants.
 * List does NOT grant Add/Edit/Delete — each leaf stands alone except FEATURE_API_GRANTS.
 */
export const expandFeaturePermissions = (values = []) => {
  const out = new Set();
  for (const value of values) {
    if (value == null || typeof value === "object") continue;
    const text = String(value).trim();
    if (!text || /^[a-fA-F0-9]{24}$/.test(text)) continue;
    out.add(text);
    const label = canonical(text);
    if (label) {
      out.add(label);
      for (const id of permissionLabelToIds.get(label) || []) out.add(id);
      for (const grant of FEATURE_API_GRANTS[label] || []) {
        addLabelAndIds(out, grant);
      }
    }
  }
  return out;
};
