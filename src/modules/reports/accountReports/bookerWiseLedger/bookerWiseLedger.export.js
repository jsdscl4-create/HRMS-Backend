import ExcelJS from "exceljs";

const FILE_NAME = "Booker_Wise_Ledger";

const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
  json: "application/json; charset=utf-8",
};

const wait = (res) =>
  res.writableNeedDrain
    ? new Promise((resolve) => res.once("drain", resolve))
    : null;

const csvCell = (value) => {
  const textValue = String(value ?? "");
  return /[",\r\n]/.test(textValue)
    ? `"${textValue.replace(/"/g, '""')}"`
    : textValue;
};

const jsonWriter = (res) => {
  let meta = null;
  const clients = [];
  return {
    async writeMeta(value) {
      meta = value;
    },
    async write(batch) {
      clients.push(...batch);
    },
    async end() {
      res.end(
        JSON.stringify({
          meta,
          clients,
          clientTotal: clients.length,
        }),
      );
    },
  };
};

const csvWriter = (res) => {
  res.write("\uFEFF");
  res.write(
    "Client,City,Opening,Debit,Credit,Closing,TxnCount,Date,VoucherNo,Ref,Description,DebitAmt,CreditAmt,Balance\r\n",
  );
  return {
    async writeMeta() {},
    async write(batch) {
      for (const client of batch) {
        if (!client.transactions?.length) {
          res.write(
            `${[
              client.clientName,
              client.city,
              client.openingBalance,
              client.totalDebit,
              client.totalCredit,
              client.closingBalance,
              client.transactionCount,
              "",
              "",
              "",
              "",
              "",
              "",
              "",
            ]
              .map(csvCell)
              .join(",")}\r\n`,
          );
          continue;
        }
        for (const row of client.transactions) {
          res.write(
            `${[
              client.clientName,
              client.city,
              client.openingBalance,
              client.totalDebit,
              client.totalCredit,
              client.closingBalance,
              client.transactionCount,
              row.date,
              row.voucherNo,
              row.refNo,
              row.narration,
              row.debit,
              row.credit,
              row.balance,
            ]
              .map(csvCell)
              .join(",")}\r\n`,
          );
        }
      }
      await wait(res);
    },
    async end() {
      res.end();
    },
  };
};

const safeSheetName = (name, index) => {
  const base = String(name || `Client ${index + 1}`)
    .replace(/[\\/*?[\]:]/g, " ")
    .slice(0, 28)
    .trim();
  return `${base || "Client"}`.slice(0, 31);
};

const xlsxWriter = (res) => {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: res,
    useStyles: true,
    useSharedStrings: false,
  });
  const summary = workbook.addWorksheet("Summary", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  summary.columns = [
    { header: "Client", key: "clientName", width: 32 },
    { header: "City", key: "city", width: 18 },
    { header: "Opening", key: "openingBalance", width: 14 },
    { header: "Debit", key: "totalDebit", width: 14 },
    { header: "Credit", key: "totalCredit", width: 14 },
    { header: "Closing", key: "closingBalance", width: 14 },
    { header: "TxnCount", key: "transactionCount", width: 12 },
  ];
  summary.getRow(1).font = { bold: true };
  summary.getRow(1).commit();

  const usedNames = new Set(["Summary"]);

  return {
    async writeMeta() {},
    async write(batch) {
      for (const [index, client] of batch.entries()) {
        summary
          .addRow({
            clientName: client.clientName,
            city: client.city,
            openingBalance: client.openingBalance,
            totalDebit: client.totalDebit,
            totalCredit: client.totalCredit,
            closingBalance: client.closingBalance,
            transactionCount: client.transactionCount,
          })
          .commit();

        let sheetName = safeSheetName(client.clientName, index);
        let suffix = 1;
        while (usedNames.has(sheetName)) {
          sheetName = `${safeSheetName(client.clientName, index).slice(0, 28)}_${suffix}`;
          suffix += 1;
        }
        usedNames.add(sheetName);

        const sheet = workbook.addWorksheet(sheetName, {
          views: [{ state: "frozen", ySplit: 1 }],
        });
        sheet.columns = [
          { header: "DATE", key: "date", width: 14 },
          { header: "VOUCHER NO.", key: "voucherNo", width: 14 },
          { header: "REF NO.", key: "refNo", width: 16 },
          { header: "DESCRIPTION", key: "narration", width: 36 },
          { header: "DEBIT", key: "debit", width: 14 },
          { header: "CREDIT", key: "credit", width: 14 },
          { header: "BALANCE", key: "balance", width: 14 },
        ];
        sheet.getRow(1).font = { bold: true };
        sheet.getRow(1).commit();

        for (const row of client.transactions || []) {
          sheet
            .addRow({
              date: row.date,
              voucherNo: row.voucherNo,
              refNo: row.refNo,
              narration: row.narration,
              debit: row.debit || "",
              credit: row.credit || "",
              balance: row.balance,
            })
            .commit();
        }
        const total = sheet.addRow({
          date: "TOTAL",
          debit: client.totalDebit,
          credit: client.totalCredit,
          balance: client.closingBalance,
        });
        total.font = { bold: true };
        total.commit();
        sheet.commit();
      }
    },
    async end() {
      summary.commit();
      await workbook.commit();
    },
  };
};

const writers = { xlsx: xlsxWriter, csv: csvWriter, json: jsonWriter };

export const createBookerWiseLedgerWriter = (format, res) => {
  res.status(200);
  res.setHeader("Content-Type", MIME[format]);
  if (format !== "json") {
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${FILE_NAME}.${format}"`,
    );
  }
  res.setHeader("Cache-Control", "no-store");
  return writers[format](res);
};
