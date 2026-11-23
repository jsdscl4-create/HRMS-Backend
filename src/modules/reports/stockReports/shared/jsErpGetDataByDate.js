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

/** Dump calls can be heavy; never leave the FE spinner hanging forever. */
const JS_ERP_DUMP_TIMEOUT_MS = Number(
  process.env.JS_ERP_DUMP_TIMEOUT_MS || 90_000,
);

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

let controllerMod = null;
let jsErpReady = null;

const ensureJsErpController = async () => {
  if (controllerMod) return controllerMod;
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

    controllerMod = await import(pathToFileURL(controllerPath).href);
    return controllerMod;
  })();

  return jsErpReady;
};

export const ensureJsErpGetDataByDate = async () => {
  const mod = await ensureJsErpController();
  if (typeof mod.getSalesInvoiceByDate !== "function") {
    throw new Error("getSalesInvoiceByDate export missing");
  }
  return mod.getSalesInvoiceByDate;
};

const withTimeout = (promise, ms, label) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error(
          `${label} timed out after ${Math.round(ms / 1000)}s. Narrow the date range and try again.`,
        ),
      );
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

const callJsErpHandler = async (fn, query) =>
  new Promise((resolve, reject) => {
    const req = { query };
    const res = {
      json: (data) => resolve(data),
      status: (code) => ({
        json: (body) =>
          reject(
            Object.assign(new Error(`JS-ERP InventoryReport status ${code}`), {
              body,
            }),
          ),
      }),
    };
    Promise.resolve(fn(req, res)).catch(reject);
  });

/** Call GetDataByDate with Express-like req/res shim. Returns raw row array. */
export const callGetDataByDate = async (query) => {
  const fn = await ensureJsErpGetDataByDate();
  return withTimeout(
    callJsErpHandler(fn, query),
    JS_ERP_DUMP_TIMEOUT_MS,
    "GetDataByDate",
  );
};

/** Product-scoped dump (old GetDataByDateProduct). */
export const callGetDataByDateProduct = async (query) => {
  const mod = await ensureJsErpController();
  if (typeof mod.getSalesInvoiceByDateByProduct !== "function") {
    throw new Error("getSalesInvoiceByDateByProduct export missing");
  }
  return withTimeout(
    callJsErpHandler(mod.getSalesInvoiceByDateByProduct, {
      ...query,
      product: String(query.product || ""),
    }),
    JS_ERP_DUMP_TIMEOUT_MS,
    "GetDataByDateProduct",
  );
};

/** Year-end remaining stock dump (old getSalesInvoiceByDateFrYearEnd). */
export const callGetDataByDateFrYearEnd = async (query) => {
  const mod = await ensureJsErpController();
  if (typeof mod.getSalesInvoiceByDateFrYearEnd !== "function") {
    throw new Error("getSalesInvoiceByDateFrYearEnd export missing");
  }
  return withTimeout(
    callJsErpHandler(mod.getSalesInvoiceByDateFrYearEnd, query),
    Number(process.env.JS_ERP_YEAREND_TIMEOUT_MS || 180_000),
    "GetDataByDateFrYearEnd",
  );
};
