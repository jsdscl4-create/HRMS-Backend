import mongoose from "mongoose";

const escapeRegex = (value) =>
  String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Highest numeric code in a collection field (not newest `_id` / string sort).
 * Prevents short codes like "0102" from winning over "01000003".
 *
 * @returns {Promise<string|null>} digits for getNextCode, or full code when `prefix` is set
 */
export const findMaxNumericCode = async (
  Model,
  field,
  { filter = {}, session = null, prefix = "" } = {},
) => {
  if (!Model || !field) return null;

  const prefixText = String(prefix || "");
  const match = { ...filter };

  if (prefixText) {
    match[field] = mongoose.trusted({
      $regex: `^${escapeRegex(prefixText)}`,
    });
  } else if (match[field] == null) {
    match[field] = mongoose.trusted({ $exists: true, $nin: [null, ""] });
  }

  const prefixLen = prefixText.length;
  const digitsExpr = prefixText
    ? {
        $substrCP: [
          "$codeStr",
          prefixLen,
          { $subtract: [{ $strLenCP: "$codeStr" }, prefixLen] },
        ],
      }
    : {
        $ifNull: [
          {
            $getField: {
              field: "match",
              input: { $regexFind: { input: "$codeStr", regex: "[0-9]+" } },
            },
          },
          "0",
        ],
      };

  const pipeline = [
    { $match: match },
    {
      $project: {
        code: `$${field}`,
        codeStr: { $toString: `$${field}` },
      },
    },
    { $addFields: { digits: digitsExpr } },
    {
      $addFields: {
        num: {
          $convert: {
            input: "$digits",
            to: "long",
            onError: 0,
            onNull: 0,
          },
        },
        width: { $strLenCP: { $ifNull: ["$digits", ""] } },
      },
    },
    { $match: { num: { $gt: 0 } } },
    { $sort: { num: -1, width: -1 } },
    { $limit: 1 },
    { $project: { _id: 0, code: 1, digits: 1 } },
  ];

  let query = Model.aggregate(pipeline);
  if (session) query = query.session(session);
  const rows = await query;
  if (!rows?.length) return null;

  return prefixText ? String(rows[0].code ?? "") : String(rows[0].digits ?? "");
};
