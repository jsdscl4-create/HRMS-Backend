import { sundryDebtorBalanceType } from "../../../../constants/SundryDebtorBalance.constants.js";
import { Voucher } from "../../../../model/voucher.model.js";
import { oidList } from "../../../../utils/reportLookups.js";
import { ClientOpening } from "../../../setups/openings/clientOpening/clientOpening.model.js";
import { City } from "../../../setups/distributorSetups/city/city.model.js";
import { Group } from "../../../setups/distributorSetups/group/group.model.js";
import { Region } from "../../../setups/distributorSetups/region/region.model.js";
import { Zone } from "../../../setups/distributorSetups/zone/zone.model.js";
import { Distributor } from "../../../setups/distributorSetups/distributor/distributor.model.js";
import { DistributorOrderBooker } from "../../../setups/distributorSetups/distributorOrderBooker/distributorOrderBooker.model.js";
import { DistributorZsm } from "../../../setups/distributorSetups/distributorZsm/distributorZsm.model.js";

const text = (value) => String(value ?? "").trim();

const money = (value) => {
  const number = Number(String(value ?? "0").replace(/,/g, ""));
  return Number.isFinite(number) ? number : 0;
};

/** Legacy: new Date(startDate); setDate(-1); toISOString().slice(0,10) */
export const dayBefore = (startDate) => {
  const date = new Date(startDate);
  date.setDate(date.getDate() - 1);
  return date.toISOString().slice(0, 10);
};

const moneyExpr = (field) => ({
  $convert: {
    input: {
      $replaceAll: {
        input: {
          $toString: { $ifNull: [field, "0"] },
        },
        find: ",",
        replacement: "",
      },
    },
    to: "double",
    onError: 0,
    onNull: 0,
  },
});

const voucherLineStages = (dateFrom, dateTo, clientValues, type) => {
  const match = {
    VoucherDate: { $gte: dateFrom, $lte: dateTo },
  };
  const clientMatch = {
    "VoucharData.Client": { $exists: true, $nin: [null, ""] },
  };
  if (clientValues?.length) {
    clientMatch["VoucharData.Client"] = { $in: clientValues };
  }

  return [
    { $match: match },
    { $unwind: "$VoucharData" },
    { $match: clientMatch },
    {
      $project: {
        _id: 0,
        Client: "$VoucharData.Client",
        Debit: moneyExpr("$VoucharData.Debit"),
        Credit: moneyExpr("$VoucharData.Credit"),
        Type: type,
      },
    },
  ];
};

let indexesReady = false;

export class SundryDebtorBalanceRepository {
  async ensureIndexes() {
    if (indexesReady) return;
    try {
      await Promise.all([
        Voucher.collection.createIndex({ VoucherDate: 1 }),
        Voucher.collection.createIndex({
          VoucherDate: 1,
          "VoucharData.Client": 1,
        }),
        ClientOpening.collection.createIndex({ DateStart: 1, DateEnd: 1 }),
      ]);
    } catch {
      // Index create may race or already exist with different options.
    }
    indexesReady = true;
  }

  async findOpeningYear(startDate) {
    const [row] = await ClientOpening.collection
      .find({
        DateStart: { $lte: startDate },
        DateEnd: { $gte: startDate },
        softDelete: { $ne: true },
      })
      .project({ DateStart: 1, DateEnd: 1, ClientData: 1 })
      .limit(1)
      .toArray();
    return row || null;
  }

  async loadDistributorDocs(distributorIds = []) {
    const filter = { softDelete: { $ne: true } };
    if (distributorIds.length) {
      filter._id = { $in: oidList(distributorIds) };
    }
    return Distributor.collection
      .find(filter, {
        projection: {
          DistrbutorName: 1,
          OldCode: 1,
          oldCode: 1,
          code: 1,
          DistrbutorSystemCode: 1,
          City: 1,
          Group: 1,
          OrderBooker: 1,
          Region: 1,
          Zone: 1,
        },
      })
      .toArray();
  }

  async aggregateVoucherLines({ startDate, endDate, clientValues, opening }) {
    const periodPromise = Voucher.aggregate(
      voucherLineStages(
        startDate,
        endDate,
        clientValues,
        sundryDebtorBalanceType.voucher,
      ),
      { allowDiskUse: true },
    );

    if (!opening?.DateStart) {
      const period = await periodPromise;
      return { period, before: [], openingRows: [] };
    }

    const beforeDate = dayBefore(startDate);
    const beforePromise =
      opening.DateStart <= beforeDate
        ? Voucher.aggregate(
            voucherLineStages(
              opening.DateStart,
              beforeDate,
              clientValues,
              sundryDebtorBalanceType.voucherBefore,
            ),
            { allowDiskUse: true },
          )
        : Promise.resolve([]);

    const [period, before] = await Promise.all([periodPromise, beforePromise]);

    const allowed = clientValues?.length
      ? new Set(clientValues.map((id) => String(id)))
      : null;

    const openingRows = (opening.ClientData || [])
      .filter((item) => {
        const clientId = text(item?.Client);
        if (!clientId) return false;
        if (!allowed) return true;
        return allowed.has(clientId);
      })
      .map((item) => ({
        Client: item.Client,
        Debit: money(item.Debit),
        Credit: money(item.Credit),
        Type: sundryDebtorBalanceType.voucherBefore,
      }));

    return { period, before, openingRows };
  }

  groupBalances(lines = []) {
    const groups = new Map();
    for (const line of lines) {
      const clientId = text(line?.Client);
      if (!clientId) continue;
      let row = groups.get(clientId);
      if (!row) {
        row = {
          clientId,
          Opening: 0,
          OpeningDebit: 0,
          OpeningCredit: 0,
          totalDebit: 0,
          totalCredit: 0,
          voucherCount: 0,
        };
        groups.set(clientId, row);
      }
      const debit = money(line.Debit);
      const credit = money(line.Credit);
      if (line.Type === sundryDebtorBalanceType.voucherBefore) {
        row.OpeningDebit += debit;
        row.OpeningCredit += credit;
      } else {
        row.totalDebit += debit;
        row.totalCredit += credit;
        row.voucherCount += 1;
      }
    }

    for (const row of groups.values()) {
      row.opening = row.Opening + row.OpeningDebit - row.OpeningCredit;
      row.netBalance =
        row.Opening +
        row.OpeningDebit +
        row.totalDebit -
        row.totalCredit -
        row.OpeningCredit;
    }
    return groups;
  }

  async loadLookups(distributors = []) {
    const cityIds = new Set();
    const groupIds = new Set();
    const bookerIds = new Set();

    for (const dist of distributors) {
      const cityId = text(dist.City);
      const groupId = text(dist.Group);
      const bookerId = text(dist.OrderBooker);
      if (cityId) cityIds.add(cityId);
      if (groupId) groupIds.add(groupId);
      if (bookerId) bookerIds.add(bookerId);
    }

    const bookers = bookerIds.size
      ? await DistributorOrderBooker.collection
          .find(
            { _id: { $in: oidList([...bookerIds]) } },
            { projection: { OrderBookerName: 1, ZSM: 1 } },
          )
          .toArray()
      : [];

    const zsmIds = new Set();
    for (const booker of bookers) {
      const zsmId = text(booker.ZSM);
      if (zsmId) zsmIds.add(zsmId);
    }

    const zsms = zsmIds.size
      ? await DistributorZsm.collection
          .find(
            { _id: { $in: oidList([...zsmIds]) } },
            { projection: { ZsmName: 1, Zone: 1 } },
          )
          .toArray()
      : [];

    const zoneIds = new Set();
    for (const zsm of zsms) {
      const zoneId = text(zsm.Zone);
      if (zoneId) zoneIds.add(zoneId);
    }

    const zones = zoneIds.size
      ? await Zone.collection
          .find(
            { _id: { $in: oidList([...zoneIds]) } },
            { projection: { ZoneName: 1, Region: 1 } },
          )
          .toArray()
      : [];

    const regionIds = new Set();
    for (const zone of zones) {
      const regionId = text(zone.Region);
      if (regionId) regionIds.add(regionId);
    }

    const cities = cityIds.size
      ? await City.collection
          .find(
            { _id: { $in: oidList([...cityIds]) } },
            { projection: { CityName: 1, Region: 1 } },
          )
          .toArray()
      : [];

    for (const city of cities) {
      const regionId = text(city.Region);
      if (regionId) regionIds.add(regionId);
    }

    const regions = regionIds.size
      ? await Region.collection
          .find(
            { _id: { $in: oidList([...regionIds]) } },
            { projection: { RegionName: 1, Group: 1 } },
          )
          .toArray()
      : [];

    for (const region of regions) {
      const groupId = text(region.Group);
      if (groupId) groupIds.add(groupId);
    }

    const groups = groupIds.size
      ? await Group.collection
          .find(
            { _id: { $in: oidList([...groupIds]) } },
            { projection: { GroupName: 1, Zone: 1 } },
          )
          .toArray()
      : [];

    const toMap = (docs) =>
      new Map(docs.map((doc) => [String(doc._id), doc]));

    return {
      bookerById: toMap(bookers),
      zsmById: toMap(zsms),
      zoneById: toMap(zones),
      regionById: toMap(regions),
      cityById: toMap(cities),
      groupById: toMap(groups),
    };
  }

  enrichRow(balance, distributor, lookups) {
    const orderBookerId = text(distributor?.OrderBooker);
    const booker = orderBookerId
      ? lookups.bookerById.get(orderBookerId)
      : null;
    const zsmId = text(booker?.ZSM);
    const zsm = zsmId ? lookups.zsmById.get(zsmId) : null;
    const zoneId = text(zsm?.Zone);
    const zone = zoneId ? lookups.zoneById.get(zoneId) : null;
    const displayRegionId = text(zone?.Region);
    const displayRegion = displayRegionId
      ? lookups.regionById.get(displayRegionId)
      : null;

    const cityId = text(distributor?.City);
    const city = cityId ? lookups.cityById.get(cityId) : null;
    const cityRegionId = text(city?.Region);
    const cityRegion = cityRegionId
      ? lookups.regionById.get(cityRegionId)
      : null;

    let groupId = text(distributor?.Group);
    if (!groupId) groupId = text(cityRegion?.Group);
    const group = groupId ? lookups.groupById.get(groupId) : null;

    return {
      accountName: text(distributor?.DistrbutorName),
      oldCode: text(distributor?.OldCode || distributor?.oldCode),
      code: text(distributor?.code),
      distributorCode: text(distributor?.DistrbutorSystemCode),
      Zone: text(zone?.ZoneName),
      Region: text(displayRegion?.RegionName),
      ZSM: text(zsm?.ZsmName) || "-",
      OrderBooker: text(booker?.OrderBookerName),
      Group: text(group?.GroupName),
      City: text(city?.CityName),
      accountCode: balance.clientId,
      opening: balance.opening,
      totalDebit: balance.totalDebit,
      totalCredit: balance.totalCredit,
      netBalance: balance.netBalance,
      voucherCount: balance.voucherCount,
      // filter ids (not sent to UI unless useful)
      _cityId: cityId,
      _groupId: groupId,
      _orderBookerId: orderBookerId,
      _zoneId: zoneId,
      _regionId: displayRegionId,
    };
  }
}

export const stripInternalIds = (row) => {
  const {
    _cityId,
    _groupId,
    _orderBookerId,
    _zoneId,
    _regionId,
    ...publicRow
  } = row;
  return publicRow;
};
