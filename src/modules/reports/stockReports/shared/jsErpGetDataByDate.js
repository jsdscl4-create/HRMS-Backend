/**
 * Stock movement dump for Inventory Valuation / Year-End.
 * Runs natively on this HRMS backend (same Mongo collections) — no Acpl / external JS-ERP path.
 */
import {
  getSalesInvoiceByDate,
  getSalesInvoiceByDateByProduct,
  getSalesInvoiceByDateFrYearEnd,
} from "./nativeInventoryDump.js";

/** Dump calls can be heavy; never leave the FE spinner hanging forever. */
const JS_ERP_DUMP_TIMEOUT_MS = Number(
  process.env.JS_ERP_DUMP_TIMEOUT_MS || 90_000,
);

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

const callHandler = async (fn, query) =>
  new Promise((resolve, reject) => {
    const req = { query };
    const res = {
      json: (data) => resolve(data),
      status: (code) => ({
        json: (body) =>
          reject(
            Object.assign(new Error(`Inventory dump status ${code}`), {
              body,
            }),
          ),
      }),
      send: (data) => resolve(data),
    };
    Promise.resolve(fn(req, res)).catch(reject);
  });

/** Call GetDataByDate. Returns raw row array. */
export const callGetDataByDate = async (query) =>
  withTimeout(
    callHandler(getSalesInvoiceByDate, query),
    JS_ERP_DUMP_TIMEOUT_MS,
    "GetDataByDate",
  );

/** Product-scoped dump (old GetDataByDateProduct). */
export const callGetDataByDateProduct = async (query) =>
  withTimeout(
    callHandler(getSalesInvoiceByDateByProduct, {
      ...query,
      product: String(query.product || ""),
    }),
    JS_ERP_DUMP_TIMEOUT_MS,
    "GetDataByDateProduct",
  );

/** Year-end remaining stock dump (old getSalesInvoiceByDateFrYearEnd). */
export const callGetDataByDateFrYearEnd = async (query) =>
  withTimeout(
    callHandler(getSalesInvoiceByDateFrYearEnd, query),
    Number(process.env.JS_ERP_YEAREND_TIMEOUT_MS || 180_000),
    "GetDataByDateFrYearEnd",
  );

/** @deprecated Kept for callers that still import the ensure helper. */
export const ensureJsErpGetDataByDate = async () => getSalesInvoiceByDate;
