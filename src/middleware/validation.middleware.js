export const validationPipe = (schema) => {
  return (req, res, next) => {
    console.log("req", JSON.stringify(req.body));
    const result = schema.safeParse(req.body || req.query);
    if (!result.success) {
      return res.status(400).json({
        message: "Bad Request",
        errors: result.error.flatten().fieldErrors,
      });
    }
    req.body = result.data;
    next();
  };
};
