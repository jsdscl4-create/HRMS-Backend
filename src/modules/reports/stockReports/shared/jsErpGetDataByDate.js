/**
 * Bridge to JS-ERP getSalesInvoiceByDate (GetDataByDate).
 * Keeps StoreArray / Post / Fresh / collapseRows behavior identical to old app.
 */
import { existsSync } from "fs";
import { createRequire } from "module";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const resolveJsErpBackend = () => {
  if (process.env.JS_ERP_BACKEND_PATH) {
    return path.resolve(process.env.JS_ERP_BACKEND_PATH);
  }
  const candidates = [
    path.resolve(__dirname, "../../../../../JS-ERP/backend"),
    path.resolve(process.cwd(), "../JS-ERP/backend"),
    path.resolve(process.cwd(), "../../JS-ERP/backend"),
  ];
  return candidates.find((p) =>
    existsSync(path.join(p, "Controllar/InventoryReportControllar.js")),
  );
};

let getSalesInvoiceByDateFn = null;
let jsErpReady = null;

export const ensureJsErpGetDataByDate = async () => {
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

/** Call GetDataByDate with Express-like req/res shim. Returns raw row array. */
export const callGetDataByDate = async (query) => {
  const fn = await ensureJsErpGetDataByDate();
  return new Promise((resolve, reject) => {
    const req = { query };
    const res = {
      json: (data) => resolve(data),
      status: (code) => ({
        json: (body) =>
          reject(
            Object.assign(new Error(`GetDataByDate status ${code}`), {
              body,
            }),
          ),
      }),
    };
    Promise.resolve(fn(req, res)).catch(reject);
  });
};
