import { applyReportScope } from "../utils/reportScope.js";

export const validationPipe = (schema) => {
  return (req, res, next) => {
    const result = schema.safeParse(req.body || req.query);
    if (!result.success) {
      return res.status(400).json({
        message: "Bad Request",
        errors: result.error.flatten().fieldErrors,
      });
    }
    req.body = result.data;
    applyReportScope(req);
    next();
  };
};

/** GET routes: validate `req.query`, hand the parsed values to the controller as `req.filters`. */
export const queryValidationPipe = (schema) => {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      return res.status(400).json({
        message: "Bad Request",
        errors: result.error.flatten().fieldErrors,
      });
    }
    req.filters = result.data;
    applyReportScope(req);
    next();
  };
};
