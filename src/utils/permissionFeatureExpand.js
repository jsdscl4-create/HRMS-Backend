import {
  permissionIdToLabel,
  permissionLabelSet,
  permissionLeaves,
} from "../constants/permissionLeaves.constants.js";

const CRUD_PREFIX = /^(Add|Edit|Delete|List|View|Post|UnPost)\s+/i;

const featureKeyOf = (label) => {
  const text = String(label ?? "").trim();
  if (!text) return "";
  const stripped = text.replace(CRUD_PREFIX, "").trim();
  return stripped || text;
};

/** Feature groups: leaves that share the same feature key expand together. */
const buildFeatureGroups = () => {
  const byKey = new Map();
  for (const leaf of permissionLeaves) {
    const label = String(leaf?.label ?? "").trim();
    if (!label) continue;
    const key = featureKeyOf(label);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(leaf);
  }
  return [...byKey.values()].filter((group) => group.length > 0);
};

const featureGroups = buildFeatureGroups();

const leafToGroupKeys = new Map();
for (const group of featureGroups) {
  const keys = new Set();
  for (const leaf of group) {
    if (leaf.id) keys.add(String(leaf.id));
    if (leaf.label) keys.add(String(leaf.label));
  }
  for (const leaf of group) {
    if (leaf.id) leafToGroupKeys.set(String(leaf.id), keys);
    if (leaf.label) leafToGroupKeys.set(String(leaf.label), keys);
  }
}

const canonical = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (permissionLabelSet.has(text)) return text;
  if (permissionIdToLabel[text]) return permissionIdToLabel[text];
  return text;
};

/**
 * Expand held permission tokens to include sibling leaves of the same feature
 * (e.g. List Vendor → Add/Edit/Delete/View Vendor).
 */
export const expandFeaturePermissions = (values = []) => {
  const out = new Set();
  for (const value of values) {
    if (value == null || typeof value === "object") continue;
    const text = String(value).trim();
    if (!text || /^[a-fA-F0-9]{24}$/.test(text)) continue;
    out.add(text);
    const label = canonical(text);
    if (label) out.add(label);
    const group =
      leafToGroupKeys.get(text) ||
      (label ? leafToGroupKeys.get(label) : null);
    if (group) {
      for (const key of group) out.add(key);
    }
  }
  return out;
};
