import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { getNextCode } from "../../../../utils/nextCode.js";
import { toObjectId } from "../../../../utils/objectId.js";
import {
  priceListLineNet,
  withComputedPriceList,
  withComputedSchemeNet,
} from "../../../../utils/priceListSchemeNet.js";
import { PriceListRepository } from "./priceList.repository.js";

const priceListRepository = new PriceListRepository();

const productIdOf = (line) =>
  String(
    line?.Product?._id ??
      line?.Product ??
      line?.product?._id ??
      line?.product ??
      "",
  ).trim();

const plainLine = (line) =>
  line?.toObject?.({ depopulate: true }) ?? { ...(line || {}) };

const amountOrZero = (value) => {
  const next = Number(value);
  return Number.isFinite(next) ? next : 0;
};

const lineT0 = (line) => line?.T0 ?? line?.TO ?? line?.To;

const lineDiscount = (line) =>
  line?.["Discount%"] ?? line?.DisPer ?? line?.discountPercent;

const lineNet = (line, headerStart = "", headerEnd = "") =>
  priceListLineNet({
    ...line,
    SchemeStartDate:
      String(line?.SchemeStartDate ?? "").trim() || String(headerStart ?? "").trim(),
    SchemeEndDate:
      String(line?.SchemeEndDate ?? "").trim() || String(headerEnd ?? "").trim(),
  });

const writeStoredAmount = (line, keys, value) => {
  const present = keys.filter((key) =>
    Object.prototype.hasOwnProperty.call(line, key),
  );
  (present.length ? present : [keys[0]]).forEach((key) => {
    line[key] = value;
  });
};

const withCreateDefaults = (data) => {
  const fallbackStart =
    String(data.SchemeDateFrom ?? "").trim() ||
    String(data.PriceListDate ?? "").trim();
  const fallbackEnd =
    String(data.SchemeDateTo ?? "").trim() ||
    String(data.PriceListDate ?? "").trim();
  return {
    ...data,
    PriceListData: (data.PriceListData || []).map((line) =>
      withComputedSchemeNet(
        {
          ...line,
          Scheme: line.Scheme ?? 0,
          SchemeStartDate:
            String(line.SchemeStartDate ?? "").trim() || fallbackStart,
          SchemeEndDate: String(line.SchemeEndDate ?? "").trim() || fallbackEnd,
        },
        { headerStart: fallbackStart, headerEnd: fallbackEnd },
      ),
    ),
  };
};

const preserveExistingScheme = (record, data) => {
  const unusedExisting = (record.PriceListData || []).map((line) => plainLine(line));

  const fallbackDate = String(data.PriceListDate ?? record.PriceListDate ?? "").trim();
  const PriceListData = (data.PriceListData || []).map((line) => {
    const productId = productIdOf(line);
    const existingIndex = unusedExisting.findIndex(
      (existingLine) => productIdOf(existingLine) === productId,
    );
    const existing =
      existingIndex >= 0 ? unusedExisting.splice(existingIndex, 1)[0] : null;
    if (!existing) {
      const next = {
        Product: toObjectId(line.Product) ?? line.Product,
        TPSale: line.TPSale,
        T0: line.T0,
        "Discount%": line["Discount%"],
        Scheme: 0,
        SchemeStartDate:
          String(record.SchemeDateFrom ?? "").trim() || fallbackDate,
        SchemeEndDate: String(record.SchemeDateTo ?? "").trim() || fallbackDate,
        IsSchemeRS: true,
        isSchemeBox: false,
        schemeBox: 0,
        onBox: 0,
      };
      next.Net = lineNet(next, record.SchemeDateFrom, record.SchemeDateTo);
      return next;
    }

    const next = { ...existing };
    if (amountOrZero(existing.TPSale) !== amountOrZero(line.TPSale)) {
      next.TPSale = line.TPSale;
    }
    if (amountOrZero(lineT0(existing)) !== amountOrZero(line.T0)) {
      writeStoredAmount(next, ["T0", "TO", "To"], line.T0);
    }
    if (
      amountOrZero(lineDiscount(existing)) !== amountOrZero(line["Discount%"])
    ) {
      writeStoredAmount(
        next,
        ["Discount%", "DisPer", "discountPercent"],
        line["Discount%"],
      );
    }
    writeStoredAmount(
      next,
      ["Net", "NetSale"],
      lineNet(next, record.SchemeDateFrom, record.SchemeDateTo),
    );
    return next;
  });

  return {
    PriceListDate: data.PriceListDate,
    PriceListName: data.PriceListName,
    PriceListStatus: data.PriceListStatus,
    PriceListData,
    SchemeDateFrom: record.SchemeDateFrom,
    SchemeDateTo: record.SchemeDateTo,
  };
};

export const createPriceListService = async (data, userId) => {
  const lastNumber = await priceListRepository.findLastNumber();
  const { preserveScheme: _preserveScheme, ...fields } = withCreateDefaults(data);
  return withComputedPriceList(
    await priceListRepository.create(
      { ...fields, PriceListNumber: getNextCode(lastNumber) },
      userId,
    ),
  );
};

export const updatePriceListService = async (data, userId) => {
  const { priceListId, preserveScheme, ...fields } = data;
  const record = preserveScheme
    ? await priceListRepository.findStoredById(priceListId)
    : await priceListRepository.findById(priceListId);
  if (!record) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.priceListNotFound);
  }
  if (preserveScheme) {
    return withComputedPriceList(
      await priceListRepository.updateStoredById(
        priceListId,
        preserveExistingScheme(record, fields),
        userId,
      ),
    );
  }
  return withComputedPriceList(
    await priceListRepository.updateById(
      priceListId,
      withCreateDefaults(fields),
      userId,
    ),
  );
};

export const priceListListService = async () => {
  return await priceListRepository.findAll();
};

export const priceListOptionsService = async () => {
  return await priceListRepository.findOptions();
};

export const priceListByIdsService = async (ids) => {
  const records = await priceListRepository.findDetailedByIds(ids);
  return (records || []).map((record) => withComputedPriceList(record));
};
