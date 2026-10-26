export class AppError extends Error {
  constructor(statusCode, message, extras = {}) {
    super(message);
    this.statusCode = statusCode;
    this.message = message;
    if (extras && typeof extras === "object") {
      Object.assign(this, extras);
    }

    Error.captureStackTrace(this, this.constructor);
  }
}
