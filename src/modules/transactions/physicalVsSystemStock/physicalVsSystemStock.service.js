import { HTTP_STATUS } from "../../../constants/httpStatus.js";
import { AppError } from "../../../errors/AppError.js";
import { labels } from "../../../labels/index.js";
import { imagesFromFiles } from "./physicalVsSystemStock.cloudinary.js";
import {
  asStoreList,
  imagesFromBody,
  nextDocumentNumber,
  parseJsonField,
  text,
} from "./physicalVsSystemStock.helpers.js";
import { physicalVsSystemStockRepository as repo } from "./physicalVsSystemStock.repository.js";

const requireCreateFields = (DocumentDate, Location, Store, StockData) => {
  if (!DocumentDate) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.physicalVsSystemStockDateRequired,
    );
  }
  if (!Location) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.physicalVsSystemStockLocationRequired,
    );
  }
  if (!Store.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.physicalVsSystemStockStoreRequired,
    );
  }
  if (!Array.isArray(StockData) || !StockData.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.physicalVsSystemStockStockDataRequired,
    );
  }
};

const normalizeDocumentDate = (value) => text(value).slice(0, 10);

const assertUniqueDocumentDate = async (documentDate, excludeId) => {
  const clash = await repo.findByDocumentDate(documentDate, excludeId);
  if (clash) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.physicalVsSystemStockDateAlreadyExists,
    );
  }
};

export const createPhysicalVsSystemStockService = async (body, files, userId) => {
  const DocumentDate = normalizeDocumentDate(body.DocumentDate);
  const Location = text(body.Location);
  const Remarks = text(body.Remarks);
  const FyStart = text(body.FyStart);
  const CreatedBy = text(body.CreatedBy);
  const Store = asStoreList(body.Store);
  const StockData = parseJsonField(body.StockData);

  requireCreateFields(DocumentDate, Location, Store, StockData);
  await assertUniqueDocumentDate(DocumentDate);

  const uploaded = await imagesFromFiles(files);
  const fromBody = imagesFromBody(body.Images);
  const Images = [...fromBody, ...uploaded];

  const lastNumber = await repo.findLastDocumentNumber();
  const DocumentNumber = nextDocumentNumber(lastNumber);

  return repo.create({
    DocumentNumber,
    DocumentDate,
    FyStart,
    Location,
    Store,
    Remarks,
    StockData,
    Images,
    CreatedBy,
    PostStatus: false,
    createdBy: userId || undefined,
  });
};

export const physicalVsSystemStockListService = async () => repo.findAll();

export const physicalVsSystemStockDetailService = async (id) => {
  const data = await repo.findByIdLean(id);
  if (!data) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.physicalVsSystemStockNotFound,
    );
  }
  return data;
};

export const updatePhysicalVsSystemStockService = async (
  id,
  body,
  files,
  userId,
) => {
  const existing = await repo.findById(id);
  if (!existing) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.physicalVsSystemStockNotFound,
    );
  }
  if (existing.PostStatus === true) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.physicalVsSystemStockPostedCannotEdit,
    );
  }

  const DocumentDate =
    normalizeDocumentDate(body.DocumentDate) ||
    normalizeDocumentDate(existing.DocumentDate);
  const Location = text(body.Location) || existing.Location;
  const Remarks =
    body.Remarks != null ? text(body.Remarks) : existing.Remarks;
  const FyStart =
    body.FyStart != null ? text(body.FyStart) : existing.FyStart;
  const Store =
    body.Store != null ? asStoreList(body.Store) : existing.Store;
  const StockData =
    body.StockData != null
      ? parseJsonField(body.StockData)
      : existing.StockData;

  if (!DocumentDate) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.physicalVsSystemStockDateRequired,
    );
  }
  if (!Array.isArray(StockData) || !StockData.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.physicalVsSystemStockStockDataRequired,
    );
  }
  await assertUniqueDocumentDate(DocumentDate, existing._id);

  const uploaded = await imagesFromFiles(files);
  const keepImages = imagesFromBody(body.KeepImages);
  const Images =
    keepImages.length || uploaded.length
      ? [...keepImages, ...uploaded]
      : existing.Images || [];

  existing.DocumentDate = DocumentDate;
  existing.Location = Location;
  existing.Remarks = Remarks;
  existing.FyStart = FyStart;
  existing.Store = Store;
  existing.StockData = StockData;
  existing.Images = Images;
  if (userId) existing.updatedBy = userId;
  await existing.save();
  return existing;
};

export const deletePhysicalVsSystemStockService = async (id) => {
  const existing = await repo.findById(id);
  if (!existing) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      labels.physicalVsSystemStockNotFound,
    );
  }
  if (existing.PostStatus === true) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.physicalVsSystemStockPostedCannotDelete,
    );
  }
  await repo.deleteById(id);
  return { id };
};
