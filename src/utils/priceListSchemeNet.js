import { toKarachiYmd, karachiTodayYmd } from "./date.js";

const amountOrZero = (value) => {
  if (value === "" || value == null) return 0;
  const next = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(next) ? next : 0;
};

const isFilled = (value) => value !== "" && value != null;

const isSchemeOff = (value) =>
  value === false || value === "false" || value === 0 || value === "0";

const claimableOf = (line) => line?.ClaimableScheme ?? line?.ClaimableSpecialTO;

const unclaimableOf = (line) =>
  line?.UnclaimableScheme ?? line?.UnClaimableSpecialTO;

const schemeYmd = (value) => {
  if (value == null || value === "") return "";
  return toKarachiYmd(value);
};

/**
 * Scheme = claimable + unclaimable when either claim is filled.
 * A missing claim side counts as 0. Both empty keeps the manual Scheme.
 */
export const resolvedSchemeAmount = (line = {}) => {
  if (isSchemeOff(line?.IsSchemeRS)) return 0;
  const claimable = claimableOf(line);
  const unclaimable = unclaimableOf(line);
  if (isFilled(claimable) || isFilled(unclaimable)) {
    return amountOrZero(claimable) + amountOrZero(unclaimable);
  }
  return amountOrZero(line?.Scheme ?? line?.SpecialTO);
};

export const schemeDateStatus = (
  start,
  end,
  today = karachiTodayYmd(),
) => {
  const startDay = schemeYmd(start);
  const endDay = schemeYmd(end);
  if (!startDay || !endDay) return "none";
  if (today < startDay) return "upcoming";
  if (today > endDay) return "expired";
  return "active";
};

/**
 * Amount is TPSale − T0. Scheme is subtracted once only while the dates
 * are active. Expired or not-started schemes leave net at amount.
 */
export const priceListLineNet = (line = {}, { today = karachiTodayYmd() } = {}) => {
  const amount =
    amountOrZero(line?.TPSale) -
    amountOrZero(line?.T0 ?? line?.TO ?? line?.To);
  const scheme = resolvedSchemeAmount(line);
  const status = schemeDateStatus(
    line?.SchemeStartDate,
    line?.SchemeEndDate,
    today,
  );
  const signed = status === "active" ? amount - scheme : amount;
  const discount = amountOrZero(
    line?.["Discount%"] ?? line?.DisPer ?? line?.discountPercent,
  );
  const net = signed * (1 - discount / 100);
  return Number.isFinite(net) ? Number(net.toFixed(2)) : 0;
};

const writeIfPresent = (line, keys, value) => {
  keys.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(line, key)) line[key] = value;
  });
};

/** Persist Scheme as the claim sum (when claims are filled) and the dated Net. */
export const withComputedSchemeNet = (
  line = {},
  { headerStart = "", headerEnd = "", today = karachiTodayYmd() } = {},
) => {
  const next = { ...(line || {}) };
  const start =
    String(next.SchemeStartDate ?? "").trim() || String(headerStart ?? "").trim();
  const end =
    String(next.SchemeEndDate ?? "").trim() || String(headerEnd ?? "").trim();
  if (start) next.SchemeStartDate = start;
  if (end) next.SchemeEndDate = end;

  const scheme = resolvedSchemeAmount(next);
  next.Scheme = scheme;
  writeIfPresent(next, ["SpecialTO"], scheme);

  const net = priceListLineNet(next, { today });
  next.Net = net;
  writeIfPresent(next, ["NetSale"], net);
  return next;
};

export const withComputedPriceList = (record, { today = karachiTodayYmd() } = {}) => {
  if (!record) return record;
  const headerStart = record.SchemeDateFrom;
  const headerEnd = record.SchemeDateTo;
  return {
    ...record,
    PriceListData: (record.PriceListData || []).map((line) =>
      withComputedSchemeNet(
        line?.toObject?.({ depopulate: true }) ?? { ...(line || {}) },
        { headerStart, headerEnd, today },
      ),
    ),
  };
};
