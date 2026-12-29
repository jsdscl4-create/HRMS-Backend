import { AppError } from "../errors/AppError.js";

export const errorHandler = (err, req, res, _next) => {
    let statusCode = err instanceof AppError ? err.statusCode : 500;
    if (!Number.isInteger(statusCode) || statusCode < 100 || statusCode > 599) {
        statusCode = 500;
    }
    let message = err.message || "Internal Server Error";

    // Mongoose / JWT / Zod ke aam errors
    if (err.name === "ValidationError") statusCode = 400;
    if (err.name === "CastError") {
        statusCode = 400;
        const where = err.path ? ` (${err.path})` : "";
        message = `Invalid id${where}`;
        console.error(
            "[CastError]",
            err.path,
            err.kind,
            err.value,
            err.message,
        );
    }
    if (err.code === 11000) {
        statusCode = 409;
        const keys = Object.keys(err.keyValue || {});
        const keyLabel = keys.join(", ") || "value";
        message = `Duplicate value: ${keyLabel}`;
        const errors = {};
        keys.forEach((key) => {
            // Opening modules use date uniqueness; other models use their own unique fields
            errors[key] =
                key === "date" || key === "OpeningDate" || key === "year"
                    ? "An opening for this date already exists"
                    : `Duplicate ${key}`;
        });
        return res.status(statusCode).json({
            success: false,
            message,
            errors,
            ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
        });
    }
    if (err.name === "ZodError") {
        statusCode = 400;
        message = err.issues?.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ");
    }
    if (err.type === "entity.too.large" || err.status === 413) {
        statusCode = 413;
        message = "Request body is too large";
    }

    if (statusCode === 500) console.error(err);

    res.status(statusCode).json({
        success: false,
        message,
        ...(Array.isArray(err.errors) ? { errors: err.errors } : {}),
        ...(Array.isArray(err.reasons) ? { reasons: err.reasons } : {}),
        ...(Array.isArray(err.details) ? { details: err.details } : {}),
        ...(Array.isArray(err.skipped) ? { skipped: err.skipped } : {}),
        ...(err.pending !== undefined ? { pending: err.pending } : {}),
        ...(err.daysUsed !== undefined ? { daysUsed: err.daysUsed } : {}),
        ...(Array.isArray(err.invalidInvoices)
            ? { invalidInvoices: err.invalidInvoices }
            : {}),
        ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
    });
};

export const notFound = (req, _res, next) => {
    next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};