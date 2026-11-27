import {
  permissionIdToLabel,
  permissionLabelSet,
} from "../constants/permissionLeaves.constants.js";

const canonical = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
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
 * Expand held permission tokens to id ↔ label aliases only.
 * List does NOT grant Add/Edit/Delete — each leaf stands alone.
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
    }
  }
  return out;
};
