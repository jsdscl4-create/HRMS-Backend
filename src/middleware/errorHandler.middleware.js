import { AppError } from "../errors/AppError.js";

export const errorHandler = (err, req, res, _next) => {
    let statusCode = err instanceof AppError ? err.statusCode : 500;
    let message = err.message || "Internal Server Error";

    // Mongoose / JWT / Zod ke aam errors
    if (err.name === "ValidationError") statusCode = 400;
    if (err.name === "CastError") { statusCode = 400; message = "Invalid id"; }
    if (err.code === 11000) {
        statusCode = 409;
        message = `Duplicate value: ${Object.keys(err.keyValue || {}).join(", ")}`;
    }
    if (err.name === "ZodError") {
        statusCode = 400;
        message = err.issues?.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ");
    }

    if (statusCode === 500) console.error(err);

    res.status(statusCode).json({
        success: false,
        message,
        ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
    });
};

export const notFound = (req, _res, next) => {
    next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};