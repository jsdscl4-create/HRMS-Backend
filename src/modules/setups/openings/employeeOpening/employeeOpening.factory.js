import { Router } from "express";
import mongoose from "mongoose";
import z from "zod";
import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { REFS } from "../../../../model/user.model.js";
import { authMiddleware } from "../../../../middleware/auth.middleware.js";
import { validationPipe } from "../../../../middleware/validation.middleware.js";
import { catchAsync } from "../../../../utils/catchAsync.js";
import { idOf } from "../../../../utils/objectId.js";
import { sendResponse } from "../../../../utils/sendResponse.js";

const objectId = (requiredMessage, invalidMessage = "Invalid id!") =>
  z
    .string({ message: requiredMessage })
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, invalidMessage);

const dateRangeRule = (data, ctx) => {
  const start = new Date(data.DateStart);
  const end = new Date(data.DateEnd);
  if (
    Number.isFinite(start.getTime()) &&
    Number.isFinite(end.getTime()) &&
    end <= start
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["DateEnd"],
      message: "DateEnd must be greater than DateStart!",
    });
  }
};

/**
 * Factory for EBF / Loan / Bad Debt opening modules (same shape, different collection).
 */
export const createEmployeeOpeningModule = ({
  modelName,
  collectionName,
  idField,
  labels: text,
}) => {
  const employeeLineSchema = new mongoose.Schema(
    {
      _id: { type: mongoose.Schema.Types.ObjectId },
      empId: { type: mongoose.Schema.Types.ObjectId },
      employeeId: { type: mongoose.Schema.Types.ObjectId },
      employeeName: { type: String, trim: true, default: "" },
      openingBalance: { type: Number, default: 0 },
    },
    { _id: false, id: false },
  );

  const openingSchema = new mongoose.Schema(
    {
      DateStart: { type: String, required: true, trim: true },
      DateEnd: { type: String, required: true, trim: true },
      EmployeesData: { type: [employeeLineSchema], default: [] },
      Status: { type: String, required: true, trim: true },
      softDelete: { type: Boolean, default: false },
      createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
    },
    { timestamps: true, collection: collectionName },
  );

  openingSchema.index({ DateStart: 1, DateEnd: 1 });

  const OpeningModel =
    mongoose.models[modelName] ||
    mongoose.model(modelName, openingSchema);

  const notDeleted = { softDelete: mongoose.trusted({ $ne: true }) };

  const withCreator = (query) => query.populate("createdBy", "firstname");

  const repository = {
    create: async (data) =>
      OpeningModel.create({
        DateStart: data?.DateStart,
        DateEnd: data?.DateEnd,
        EmployeesData: data?.EmployeesData,
        Status: data?.Status,
        createdBy: data?.userId,
      }),
    findById: async (_id) => OpeningModel.findById(_id),
    findDetailedById: async (_id) =>
      withCreator(OpeningModel.findById(_id)).lean(),
    findActiveByDateRange: async (DateStart, DateEnd) =>
      OpeningModel.findOne({ DateStart, DateEnd, ...notDeleted }),
    appendEmployees: async (data) =>
      OpeningModel.findByIdAndUpdate(
        data?._id,
        {
          $push: { EmployeesData: { $each: data?.EmployeesData || [] } },
          $set: { createdBy: data?.userId },
        },
        { returnDocument: 'after' },
      ),
    updateById: async (data) =>
      OpeningModel.findByIdAndUpdate(
        data?._id,
        {
          DateStart: data?.DateStart,
          DateEnd: data?.DateEnd,
          EmployeesData: data?.EmployeesData,
          Status: data?.Status,
          createdBy: data?.userId,
        },
        { returnDocument: 'after' },
      ),
    deleteById: async (data) =>
      OpeningModel.findByIdAndUpdate(
        data?._id,
        { softDelete: true, createdBy: data?.userId },
        { returnDocument: 'after' },
      ),
    findAll: async () =>
      withCreator(OpeningModel.find(notDeleted).sort({ _id: -1 })).lean(),
  };

  const buildEmployeeLines = (rows = []) =>
    rows
      .map((item) => {
        const accountId = idOf(item?._id);
        if (!accountId) return null;
        const empId = idOf(item?.empId || item?.employeeId);
        return {
          _id: accountId,
          empId: empId || undefined,
          employeeId: empId || undefined,
          employeeName: String(item?.employeeName ?? "").trim(),
          openingBalance: Number(item?.openingBalance || 0),
        };
      })
      .filter(Boolean);

  const loadRecord = async (openingId) => {
    const record = await repository.findById(openingId);
    if (!record) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, text.notFound);
    }
    return record;
  };

  const createService = async (data, userId) => {
    const lines = buildEmployeeLines(data.EmployeesData);
    const existing = await repository.findActiveByDateRange(
      data.DateStart,
      data.DateEnd,
    );

    if (existing) {
      await repository.appendEmployees({
        _id: existing._id,
        EmployeesData: lines,
        userId,
      });
      const record = await repository.findDetailedById(existing._id);
      return { record, created: false };
    }

    const created = await repository.create({
      ...data,
      EmployeesData: lines,
      userId,
    });
    const record = await repository.findDetailedById(created._id);
    return { record, created: true };
  };

  const updateService = async (data, userId) => {
    const openingId = data[idField];
    await loadRecord(openingId);
    await repository.updateById({
      ...data,
      EmployeesData: buildEmployeeLines(data.EmployeesData),
      _id: openingId,
      userId,
    });
    return repository.findDetailedById(openingId);
  };

  const deleteService = async (data, userId) => {
    const openingId = data[idField];
    await loadRecord(openingId);
    await repository.deleteById({ _id: openingId, userId });
    return repository.findDetailedById(openingId);
  };

  const listService = async () => repository.findAll();

  const detailService = async (openingId) => {
    const record = await repository.findDetailedById(openingId);
    if (!record) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, text.notFound);
    }
    return record;
  };

  const employeeLineZod = z
    .object({
      _id: objectId("Employee account is required!"),
      empId: objectId("Employee id is required!").optional(),
      employeeId: objectId("Employee id is required!").optional(),
      employeeName: z.string().trim().optional(),
      openingBalance: z.coerce.number(),
    })
    .passthrough();

  const openingBody = {
    DateStart: z.string().trim().min(1, "DateStart is required!"),
    DateEnd: z.string().trim().min(1, "DateEnd is required!"),
    EmployeesData: z
      .array(employeeLineZod, { message: "EmployeesData is required!" })
      .min(1, "EmployeesData is required!"),
    Status: z.string().trim().min(1, "Status is required!"),
  };

  const createSchema = z.object(openingBody).superRefine(dateRangeRule);
  const updateSchema = z
    .object({
      [idField]: objectId(`${text.title} id is required!`),
      ...openingBody,
    })
    .superRefine(dateRangeRule);
  const deleteSchema = z.object({
    [idField]: objectId(`${text.title} id is required!`),
  });

  const createController = catchAsync(async (req, res) => {
    const result = await createService(req.body, req.user?.userId);
    sendResponse(res, result.created ? HTTP_STATUS.CREATED : HTTP_STATUS.OK, {
      success: true,
      message: result.created ? text.created : text.appended,
      data: result.record,
    });
  });

  const updateController = catchAsync(async (req, res) => {
    const record = await updateService(req.body, req.user?.userId);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: text.updated,
      data: record,
    });
  });

  const deleteController = catchAsync(async (req, res) => {
    const record = await deleteService(req.body, req.user?.userId);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: text.deleted,
      data: record,
    });
  });

  const listController = catchAsync(async (_req, res) => {
    const records = await listService();
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: text.fetched,
      data: records,
    });
  });

  const detailController = catchAsync(async (req, res) => {
    const record = await detailService(req.params.id);
    sendResponse(res, HTTP_STATUS.OK, {
      success: true,
      message: text.fetched,
      data: record,
    });
  });

  const routes = Router();
  routes.post(
    "/create",
    authMiddleware,
    validationPipe(createSchema),
    createController,
  );
  routes.patch(
    "/update",
    authMiddleware,
    validationPipe(updateSchema),
    updateController,
  );
  routes.patch(
    "/delete",
    authMiddleware,
    validationPipe(deleteSchema),
    deleteController,
  );
  routes.get("/list", authMiddleware, listController);
  routes.get("/:id", authMiddleware, detailController);

  return { routes, OpeningModel };
};
