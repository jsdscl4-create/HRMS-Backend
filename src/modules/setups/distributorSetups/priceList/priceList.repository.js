import { notDeleted } from "../../../../utils/notDeleted.js";
import { idOf, objectIdIn, toObjectId } from "../../../../utils/objectId.js";
import { Sku } from "../../productSetup/sku/sku.model.js";
import { PriceList } from "./priceList.model.js";
import { voucherAmountExpr } from "../../../../utils/voucherAmount.js";

const objectIdHex = /^[a-fA-F0-9]{24}$/;

const lineProductId = (row) => idOf(row?.Product ?? row?.product);

const isPopulatedProduct = (product) =>
  Boolean(
    product &&
      typeof product === "object" &&
      (product.ProductName != null ||
        product.code != null ||
        product.CodeRef != null) &&
      (product.salesFlowRef != null || product.SalesFlowRef != null),
  );

const rowNeedsProductHydrate = (row) => {
  const product = row?.Product ?? row?.product;
  if (!product) return false;
  return !isPopulatedProduct(product);
};

const numExpr = (field) => voucherAmountExpr(`$$line.${field}`);

const hydrateProducts = async (records) => {
  const list = (Array.isArray(records) ? records : [records]).filter(Boolean);
  const ids = [
    ...new Set(
      list.flatMap((record) =>
        (record.PriceListData || [])
          .map((row) => lineProductId(row))
          .filter((id) => objectIdHex.test(id)),
      ),
    ),
  ];
  if (!ids.length) return records;

  const products = await Sku.find({
    _id: objectIdIn(ids) ?? undefined,
  })
    .select("ProductName code CodeRef salesFlowRef")
    .lean();
  const productMap = new Map(products.map((doc) => [String(doc._id), doc]));

  const attach = (record) => ({
    ...record,
    PriceListData: (record.PriceListData || []).map((row) => {
      const productId = lineProductId(row);
      const product =
        productMap.get(productId) || row.Product || row.product || null;
      return {
        ...row,
        Product: product,
      };
    }),
  });

  return Array.isArray(records) ? list.map(attach) : attach(list[0]);
};

const withCreator = (query) =>
  query
    .populate("createdBy", "firstname")
    .populate("updatedBy", "firstname")
    .populate("PriceListData.Product", "ProductName code CodeRef salesFlowRef");

export class PriceListRepository {
  async create(data, userId) {
    const created = await PriceList.create({ ...data, createdBy: userId });
    return await this.findDetailedById(created._id);
  }

  async findById(_id) {
    const id = toObjectId(_id);
    if (!id) return null;
    return await PriceList.findOne({ _id: id, ...notDeleted });
  }

  /** Raw document so scheme keys stay exactly as stored, without schema defaults. */
  async findStoredById(_id) {
    const id = toObjectId(_id);
    if (!id) return null;
    const record = await PriceList.collection.findOne({ _id: id });
    if (!record || record.softDelete === true) return null;
    return record;
  }

  async findDetailedById(_id) {
    const id = toObjectId(_id);
    if (!id) return null;
    const record = await withCreator(
      PriceList.findOne({ _id: id, ...notDeleted }),
    ).lean();
    if (!record) return null;
    const needsHydrate = (record.PriceListData || []).some(rowNeedsProductHydrate);
    return needsHydrate ? await hydrateProducts(record) : record;
  }

  async findDetailedByIds(ids) {
    const objectIds = objectIdIn(ids);
    if (!objectIds) return [];
    const records = await withCreator(
      PriceList.find({ _id: objectIds, ...notDeleted }).sort({ createdAt: -1 }),
    ).lean();
    const needsHydrate = records.some((record) =>
      (record.PriceListData || []).some(rowNeedsProductHydrate),
    );
    return needsHydrate ? await hydrateProducts(records) : records;
  }

  async findLastNumber() {
    const last = await PriceList.findOne({}, { PriceListNumber: 1 })
      .sort({ _id: -1 })
      .lean();
    return last?.PriceListNumber;
  }

  async updateById(_id, data, userId) {
    const id = toObjectId(_id);
    if (!id) return null;
    await PriceList.findByIdAndUpdate(
      id,
      { ...data, updatedBy: userId },
      { returnDocument: 'after' },
    );
    return await this.findDetailedById(id);
  }

  /** Writes stored lines as-is so missing scheme keys are not filled with defaults. */
  async updateStoredById(_id, data, userId) {
    const id = toObjectId(_id);
    if (!id) return null;
    const updatedBy = toObjectId(userId);
    await PriceList.collection.updateOne(
      { _id: id, softDelete: { $ne: true } },
      {
        $set: {
          ...data,
          ...(updatedBy ? { updatedBy } : {}),
          updatedAt: new Date(),
        },
      },
    );
    return await this.findDetailedById(id);
  }

  /** Headers only — Active lists for dropdowns on large DBs. */
  async findOptions() {
    return await PriceList.find({
      ...notDeleted,
      PriceListStatus: "Active",
    })
      .select(
        "PriceListNumber PriceListName PriceListStatus PriceListDate SchemeDateFrom SchemeDateTo isBoss createdAt",
      )
      .sort({ createdAt: -1 })
      .lean();
  }

  /**
   * List/scheme table summary — never ships PriceListData lines.
   */
  async findAll() {
    return await PriceList.aggregate([
      { $match: { softDelete: { $ne: true } } },
      { $sort: { createdAt: -1 } },
      {
        $project: {
          PriceListNumber: 1,
          PriceListDate: 1,
          PriceListName: 1,
          PriceListStatus: 1,
          SchemeDateFrom: 1,
          SchemeDateTo: 1,
          createdAt: 1,
          NoOfProducts: { $size: { $ifNull: ["$PriceListData", []] } },
          ClaimableSchemeTotal: {
            $sum: {
              $map: {
                input: { $ifNull: ["$PriceListData", []] },
                as: "line",
                in: numExpr("ClaimableScheme"),
              },
            },
          },
          UnclaimableSchemeTotal: {
            $sum: {
              $map: {
                input: { $ifNull: ["$PriceListData", []] },
                as: "line",
                in: numExpr("UnclaimableScheme"),
              },
            },
          },
          SchemesCount: {
            $size: {
              $filter: {
                input: { $ifNull: ["$PriceListData", []] },
                as: "line",
                cond: {
                  $or: [
                    { $gt: [numExpr("ClaimableScheme"), 0] },
                    { $gt: [numExpr("UnclaimableScheme"), 0] },
                    { $gt: [numExpr("Scheme"), 0] },
                    {
                      $gt: [
                        {
                          $strLenCP: {
                            $trim: {
                              input: {
                                $toString: {
                                  $ifNull: ["$$line.SchemeStartDate", ""],
                                },
                              },
                            },
                          },
                        },
                        0,
                      ],
                    },
                    {
                      $gt: [
                        {
                          $strLenCP: {
                            $trim: {
                              input: {
                                $toString: {
                                  $ifNull: ["$$line.SchemeEndDate", ""],
                                },
                              },
                            },
                          },
                        },
                        0,
                      ],
                    },
                  ],
                },
              },
            },
          },
          FirstSchemeStartDate: {
            $arrayElemAt: ["$PriceListData.SchemeStartDate", 0],
          },
          FirstSchemeEndDate: {
            $arrayElemAt: ["$PriceListData.SchemeEndDate", 0],
          },
        },
      },
    ]);
  }
}
