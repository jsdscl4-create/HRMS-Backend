import "dotenv/config";
import mongoose from "mongoose";
import { PriceList } from "../src/modules/setups/distributorSetups/priceList/priceList.model.js";
import { Sku } from "../src/modules/setups/productSetup/sku/sku.model.js";
import { getNextCode } from "../src/utils/nextCode.js";

const TEMP_PREFIX = "[TEMP]";

const sampleLists = [
  {
    PriceListName: `${TEMP_PREFIX} Sind Open`,
    PriceListStatus: "Active",
    SchemeDateFrom: "2026-08-05",
    SchemeDateTo: "2026-12-31",
  },
  {
    PriceListName: `${TEMP_PREFIX} Karachi Distributor`,
    PriceListStatus: "Active",
    SchemeDateFrom: "2026-08-05",
    SchemeDateTo: "2026-12-31",
  },
  {
    PriceListName: `${TEMP_PREFIX} LAHORE (DISTRIBUTORS)`,
    PriceListStatus: "Active",
    SchemeDateFrom: "2026-01-01",
    SchemeDateTo: "2026-12-31",
  },
  {
    PriceListName: `${TEMP_PREFIX} Retailer`,
    PriceListStatus: "Active",
    SchemeDateFrom: "2026-03-01",
    SchemeDateTo: "2026-09-30",
  },
  {
    PriceListName: `${TEMP_PREFIX} WHOLE SALER PRICE`,
    PriceListStatus: "InActive",
    SchemeDateFrom: "2026-01-15",
    SchemeDateTo: "2026-06-30",
  },
];

const buildLines = (products, listIndex) =>
  products.map((product, productIndex) => {
    const tpSale = 100 + listIndex * 20 + productIndex * 8;
    const claimable = (listIndex + 1) * 10 + productIndex * 2;
    const unclaimable = productIndex % 2 === 0 ? 2 : 0;
    const scheme = productIndex === 0 ? 10 : productIndex * 3;
    const discount = 5 + listIndex + productIndex;

    return {
      Product: product._id,
      TPSale: tpSale,
      T0: 0,
      ClaimableScheme: claimable,
      UnclaimableScheme: unclaimable,
      SchemeStartDate: "2026-08-05",
      SchemeEndDate: "2026-12-31",
      Scheme: scheme,
      "Discount%": discount,
      Net: Number(
        (
          (tpSale - claimable - unclaimable - scheme) *
          (1 - discount / 100)
        ).toFixed(2),
      ),
    };
  });

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI);

  const products = await Sku.find({ softDelete: { $ne: true } })
    .select("ProductName code")
    .limit(5)
    .lean();

  if (!products.length) {
    console.error("No products found. Create SKUs first, then re-run this script.");
    await mongoose.disconnect();
    process.exit(1);
  }

  console.log(`Using ${products.length} products for temp price lists.`);

  // Remove previous temp rows so re-runs stay clean
  const deleted = await PriceList.deleteMany({
    PriceListName: { $regex: `^\\${TEMP_PREFIX}` },
  });
  console.log(`Removed old temp price lists: ${deleted.deletedCount}`);

  const last = await PriceList.findOne({}, { PriceListNumber: 1 })
    .sort({ _id: -1 })
    .lean();
  let lastNumber = last?.PriceListNumber;

  const created = [];
  for (let index = 0; index < sampleLists.length; index += 1) {
    lastNumber = getNextCode(lastNumber);
    const payload = {
      ...sampleLists[index],
      PriceListNumber: lastNumber,
      PriceListDate: "2026-08-05",
      PriceListData: buildLines(products, index),
    };
    const doc = await PriceList.create(payload);
    created.push(`${doc.PriceListName} (${doc.PriceListNumber})`);
  }

  console.log("Created temp price lists:");
  created.forEach((name) => console.log(` - ${name}`));
  console.log("Done. Refresh Scheme / Price List pages to see them.");

  await mongoose.disconnect();
};

run().catch(async (error) => {
  console.error(error);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
