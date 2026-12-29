/**
 * Inventory Valuation Summary must consume the same GetDataByDate feed as
 * live JS-ERP. Native dump aggregates match quantities, but Mongo return
 * order and amount conversion can differ, and moving average depends on
 * that order. Load the sibling JS-ERP controller against the same database.
 */
import { existsSync } from "fs";
import { createRequire } from "module";
import path from "path";
import { pathToFileURL, fileURLToPath } from "url";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const resolveJsErpBackend = () => {
  if (process.env.JS_ERP_BACKEND_PATH) {
    return path.resolve(process.env.JS_ERP_BACKEND_PATH);
  }
  const candidates = [
    path.resolve(__dirname, "../../../../../../JS-ERP/backend"),
    path.resolve(process.cwd(), "../JS-ERP/backend"),
    path.resolve(process.cwd(), "../../JS-ERP/backend"),
  ];
  return candidates.find((candidate) =>
    existsSync(path.join(candidate, "Controllar/InventoryReportControllar.js")),
  );
};

let getSalesInvoiceByDateFn = null;
let jsErpReady = null;

const ensureLiveGetDataByDate = async () => {
  if (getSalesInvoiceByDateFn) return getSalesInvoiceByDateFn;
  if (jsErpReady) return jsErpReady;

  jsErpReady = (async () => {
    const backendRoot = resolveJsErpBackend();
    if (!backendRoot) {
      throw new Error(
        "JS-ERP backend not found for GetDataByDate. Set JS_ERP_BACKEND_PATH.",
      );
    }

    const controllerPath = path.join(
      backendRoot,
      "Controllar/InventoryReportControllar.js",
    );
    const requireFromController = createRequire(controllerPath);
    const jsErpMongoose = requireFromController("mongoose");
    if (jsErpMongoose.connection.readyState !== 1) {
      const uri =
        process.env.MONGODB_URI ||
        process.env.MONGO_URI ||
        process.env.DB_URL ||
        mongoose.connection?.client?.s?.url;
      if (!uri) {
        throw new Error("No MongoDB URI for JS-ERP GetDataByDate");
      }
      await jsErpMongoose.connect(uri);
    }

    const mod = await import(pathToFileURL(controllerPath).href);
    getSalesInvoiceByDateFn = mod.getSalesInvoiceByDate;
    if (typeof getSalesInvoiceByDateFn !== "function") {
      throw new Error("getSalesInvoiceByDate export missing");
    }
    return getSalesInvoiceByDateFn;
  })();

  return jsErpReady;
};

/** Live JS-ERP GetDataByDate. Returns the raw row array. */
export const callLiveGetDataByDate = async (query) => {
  const fn = await ensureLiveGetDataByDate();
  return new Promise((resolve, reject) => {
    const req = { query };
    const res = {
      json: (data) => resolve(data),
      status: (code) => ({
        json: (body) =>
          reject(
            Object.assign(new Error(`GetDataByDate status ${code}`), { body }),
          ),
      }),
      send: (data) => resolve(data),
    };
    Promise.resolve(fn(req, res)).catch(reject);
  });
};
