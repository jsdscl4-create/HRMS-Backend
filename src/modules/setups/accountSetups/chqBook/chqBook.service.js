import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { ChqBookRepository } from "./chqBook.repository.js";

const chqBookRepository = new ChqBookRepository();

export const CHEQUE_STATUS_UNUSED = "unUsed";
export const CHEQUE_STATUS_USED = "Used";
export const CHEQUE_STATUS_DESTROY = "Destroy";

const sameCheque = (left, right) => String(left) === String(right);

const loadBank = async (bankId) => {
  const bank = await chqBookRepository.findBankById(bankId);
  if (!bank || bank.softDelete) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.chqBookBankNotFound);
  }
  return bank;
};

const loadBook = async (chqBookId) => {
  const book = await chqBookRepository.findById(chqBookId);
  if (!book) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.chqBookNotFound);
  }
  return book;
};

const buildUnusedCheques = (startValue, endValue) => {
  const start = Number(startValue);
  const end = Number(endValue);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return [];
  }
  const cheques = [];
  for (let number = start; number <= end; number += 1) {
    cheques.push({ chq: String(number), status: "unUsed" });
  }
  return cheques;
};

export const createChqBookService = async (data, userId) => {
  const bank = await loadBank(data.Bank);
  const cheques = buildUnusedCheques(data.CheuquesStart, data.CheuquesEnd);
  if (!cheques.length) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Cheque end cannot be before start!",
    );
  }
  const created = await chqBookRepository.create({
    Bank: bank._id,
    Prefix: data.Prefix,
    CheuquesStart: data.CheuquesStart,
    CheuquesEnd: data.CheuquesEnd,
    Cheuques: [cheques],
    Status: data.Status || "Chq Book Create",
    userId,
  });
  return await chqBookRepository.findDetailedById(created._id);
};

export const updateChqBookService = async (data, userId) => {
  const { chqBookId } = data;
  await loadBook(chqBookId);
  const bank = await loadBank(data.Bank);
  await chqBookRepository.updateById({
    _id: chqBookId,
    Bank: bank._id,
    Prefix: data.Prefix,
    CheuquesStart: data.CheuquesStart,
    CheuquesEnd: data.CheuquesEnd,
    Status: data.Status,
    userId,
  });
  return await chqBookRepository.findDetailedById(chqBookId);
};

export const deleteChqBookService = async (data, userId) => {
  const { chqBookId } = data;
  await loadBook(chqBookId);
  await chqBookRepository.deleteById({ _id: chqBookId, userId });
  return await chqBookRepository.findDetailedById(chqBookId);
};

export const addChqBookChequesService = async (data, userId) => {
  const { chqBookId, Cheuques, Status } = data;
  const book = await loadBook(chqBookId);
  if (book.Status === "Chq Book Create") {
    throw new AppError(HTTP_STATUS.CONFLICT, labels.chqBookAlreadyCreated);
  }
  await chqBookRepository.addCheques({
    _id: chqBookId,
    Cheuques,
    Status,
    userId,
  });
  return await chqBookRepository.findDetailedById(chqBookId);
};

/**
 * Update status for one or more cheque numbers in a book.
 * @param {{ chqBookId: string, chqNumber: Array<string|number>, Status: string, userId: string, session?: import("mongoose").ClientSession, requireUnused?: boolean }} data
 */
export const applyChqBookChequeStatus = async (data) => {
  const {
    chqBookId,
    chqNumber,
    Status,
    userId,
    session,
    requireUnused = false,
  } = data;
  if (!chqBookId || !Array.isArray(chqNumber) || !chqNumber.length) return null;

  const book = session
    ? await chqBookRepository.findByIdForUpdate(chqBookId, session)
    : await loadBook(chqBookId);
  if (!book) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.chqBookNotFound);
  }

  let updated = false;
  const plain = typeof book.toObject === "function" ? book.toObject() : book;
  const cheques = (plain.Cheuques || []).map((group) => {
    if (!Array.isArray(group)) return group;
    return group.map((cheque) => {
      const matches = chqNumber.some((number) =>
        sameCheque(number, cheque?.chq),
      );
      if (!matches) return cheque;
      const current = String(cheque?.status ?? "").trim();
      if (
        requireUnused &&
        current &&
        current !== CHEQUE_STATUS_UNUSED
      ) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          labels.chqBookChequeAlreadyUsed,
        );
      }
      updated = true;
      return { ...cheque, status: Status };
    });
  });

  if (!updated) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.chqBookChequeNotFound);
  }

  const firstGroup = Array.isArray(cheques[0]) ? cheques[0] : null;
  const unusedLeft =
    firstGroup?.filter((cheque) => cheque?.status === CHEQUE_STATUS_UNUSED)
      .length ?? null;
  const nextStatus =
    firstGroup && unusedLeft === 0 ? "Chq Book Closed" : plain.Status;

  await chqBookRepository.updateCheques({
    _id: chqBookId,
    Cheuques: cheques,
    Status: nextStatus,
    userId,
    session,
  });
  return session ? null : await chqBookRepository.findDetailedById(chqBookId);
};

export const updateChqBookChequeStatusService = async (data, userId) => {
  const { chqBookId, chqNumber, Status } = data;
  return applyChqBookChequeStatus({
    chqBookId,
    chqNumber,
    Status,
    userId,
  });
};

export const chqBookListService = async () => {
  return await chqBookRepository.findAll();
};

export const openChqBookListService = async () => {
  return await chqBookRepository.findOpen();
};

export const lastChqBookService = async (data) => {
  await loadBank(data.Bank);
  return await chqBookRepository.findLastByBank(data.Bank);
};
