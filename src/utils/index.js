import crypto from "node:crypto";
const FLAG_TO_TYPE = {
  hasEBF: "EBF",
  hasBadDebt: "BAD_DEBT",
  hasLoan: "LOAN",
  hasAdvance: "ADVANCE",
};
export const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
export const hashToken = (t) =>
  crypto.createHash("sha256").update(t).digest("hex");

export const entitlement = (def) => ({
  type: Number,
  default: def,
  min: 0,
  max: 366,
});

export const checkTaxSlabs = (slabs = []) => {
  if (slabs.length === 0) {
    return "At least one tax slab is required when income tax is enabled";
  }

  const sorted = [...slabs].sort((a, b) => a.from - b.from);

  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    const hasTo = s.to !== null && s.to !== undefined;

    if (hasTo && s.to <= s.from)
      return `Slab ${i + 1}: 'to' must be greater than 'from'`;

    const next = sorted[i + 1];
    if (next) {
      if (!hasTo) return "Only the last slab can have no upper limit";
      if (next.from < s.to)
        return `Slabs overlap: ${s.from}-${s.to} and ${next.from}`;
    }
  }
  return null;
};

export const buildOpeningBalances = (employee, sent = [], userId) => {
  const year = new Date().getFullYear();
  const byType = new Map(sent.map((ob) => [ob.type, ob]));

  return Object.entries(FLAG_TO_TYPE)
    .filter(([flag]) => employee.otherInfo?.[flag])
    .map(([, type]) => ({
      yearFrom: year,
      yearTo: year,
      amount: 0,
      ...byType.get(type),
      type,
      employeeId: employee._id,
      createdBy: userId,
    }));
};

export const cleanName = (value) =>
  String(value ?? "").trim().replace(/\s+/g, " ");

// bulk entries me ek hi naam do dafa na ho (Ali / ali same maane jayenge)
export const hasDuplicates = (names = []) =>
  new Set(names.map((n) => String(n).trim().toLowerCase())).size !==
  names.length;