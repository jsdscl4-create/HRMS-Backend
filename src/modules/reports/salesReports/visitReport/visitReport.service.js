import { HTTP_STATUS } from "../../../../constants/httpStatus.js";
import { AppError } from "../../../../errors/AppError.js";
import { labels } from "../../../../labels/index.js";
import { VisitReportRepository, textOf } from "./visitReport.repository.js";
import { reportScopeBlocksAll } from "../../../../utils/reportScope.js";

const repo = new VisitReportRepository();

export const isPhoneOrder = (order) =>
  order?.orderThroughPhone === true ||
  String(order?.orderThroughPhone || "")
    .trim()
    .toLowerCase() === "true";

export const isVisitRecord = (order) =>
  order?.Visit === true ||
  String(order?.Visit || "")
    .trim()
    .toLowerCase() === "true";

export const hasOrderLines = (order) =>
  Array.isArray(order?.OrderData) && order.OrderData.length > 0;

const activityOf = ({ phone, visit, ordered }) => {
  if (phone) return "Phone Order";
  if (visit && ordered) return "Visit + Order";
  if (visit) return "Visit";
  if (ordered) return "Order";
  return "Other";
};

export const visitReportService = async (body = {}) => {
  const {
    startDate,
    endDate,
    orderBookerId = "",
    printedBy = "",
  } = body;
  if (reportScopeBlocksAll(body)) {
    return {
      status: true,
      orderBooker: { id: orderBookerId, name: "" },
      startDate,
      endDate,
      printedBy,
      summary: {
        visits: 0,
        orders: 0,
        phoneOrders: 0,
        totalRecords: 0,
        imagesCount: 0,
        pendingAddress: 0,
      },
      data: [],
      meta: {
        reportTitle: labels.visitReport,
        companyName: labels.companyName || "Pearl Dynamic",
        generatedAt: new Date().toISOString(),
        printedBy,
      },
    };
  }

  if (!orderBookerId || !startDate || !endDate) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      labels.visitReportRequiredFields,
    );
  }

  const booker = await repo.findBooker(orderBookerId);
  if (!booker) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.visitReportBookerNotFound);
  }

  const orders = await repo.findOrders({
    orderBookerId,
    startDate,
    endDate,
  });

  const missingNameIds = [
    ...new Set(
      orders
        .filter((order) => !textOf(order.DistrbutorName) && order.Distrbutor)
        .map((order) => String(order.Distrbutor)),
    ),
  ];
  const nameById = await repo.findDistributorNames(missingNameIds);

  let visits = 0;
  let placedOrders = 0;
  let phoneOrders = 0;
  let imagesCount = 0;
  let pendingAddress = 0;

  const data = orders.map((order) => {
    const visit = isVisitRecord(order);
    const ordered = hasOrderLines(order);
    const phone = isPhoneOrder(order);
    const images = Array.isArray(order.Images)
      ? order.Images.filter((img) => img?.uri).map((img) => ({
          uri: textOf(img.uri),
          filename: textOf(img.filename),
          type: textOf(img.type),
        }))
      : [];
    const latitude = textOf(order.latitude || order.location?.latitude);
    const longitude = textOf(order.longitude || order.location?.longitude);
    const address = textOf(order.Address);
    const clientId = textOf(order.Distrbutor);

    if (visit) visits += 1;
    if (ordered) placedOrders += 1;
    if (phone) phoneOrders += 1;
    imagesCount += images.length;
    if (!address && latitude && longitude) pendingAddress += 1;

    return {
      _id: String(order._id || ""),
      OrderCode: textOf(order.OrderCode),
      OrderDate: textOf(order.OrderDate || order.SaleOrderDate),
      Distrbutor: clientId,
      DistrbutorName:
        textOf(order.DistrbutorName) || nameById.get(clientId) || clientId,
      Remarks: textOf(order.Remarks),
      TotalAmount: Number(order.TotalAmount) || 0,
      PostStatus: textOf(order.PostStatus),
      Visit: visit,
      orderThroughPhone: phone,
      hasOrder: ordered,
      activity: activityOf({ phone, visit, ordered }),
      lineCount: ordered ? order.OrderData.length : 0,
      latitude,
      longitude,
      Address: address,
      AddressExtracted: textOf(order.AddressExtracted),
      Images: images,
    };
  });

  return {
    status: true,
    orderBooker: {
      id: orderBookerId,
      name: textOf(booker.OrderBookerName),
    },
    startDate,
    endDate,
    printedBy,
    summary: {
      visits,
      orders: placedOrders,
      phoneOrders,
      totalRecords: data.length,
      imagesCount,
      pendingAddress,
    },
    data,
    meta: {
      reportTitle: labels.visitReport,
      companyName: labels.companyName || "Pearl Dynamic",
      generatedAt: new Date().toISOString(),
      printedBy,
    },
  };
};

export const updateVisitAddressService = async (id, body = {}) => {
  const Address = textOf(body.Address || body.location);
  if (!id) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.visitReportOrderIdRequired);
  }
  if (!Address) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, labels.visitReportAddressRequired);
  }

  const updated = await repo.updateAddress(id, {
    Address,
    AddressExtracted: textOf(body.AddressExtracted || body.extracted) || "Ok",
  });

  if (!updated) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, labels.visitReportOrderNotFound);
  }

  return {
    status: true,
    data: {
      Address: textOf(updated.Address),
      AddressExtracted: textOf(updated.AddressExtracted),
      latitude: textOf(updated.latitude || updated.location?.latitude),
      longitude: textOf(updated.longitude || updated.location?.longitude),
    },
  };
};
