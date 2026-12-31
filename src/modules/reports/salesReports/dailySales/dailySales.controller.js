import { dailySalesService } from "./dailySales.service.js";

export const dailySalesController = async (req, res) => {
  try {
    const data = await dailySalesService(req.query);
    res.status(200).send({ data });
  } catch (err) {
    console.error("Error in getOnlyInvoiceAging:", err);
    res.status(400).send(err);
  }
};
