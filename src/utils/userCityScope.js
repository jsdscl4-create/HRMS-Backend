import mongoose from "mongoose";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../errors/AppError.js";
import { labels } from "../labels/index.js";
import { City } from "../modules/setups/distributorSetups/city/city.model.js";
import { Distributor } from "../modules/setups/distributorSetups/distributor/distributor.model.js";
import { Customer } from "../modules/setups/customerSetups/customer/customer.model.js";
import { idHex as idOf, toObjectId } from "./objectId.js";

const text = (value) => String(value ?? "").trim();

/** Assigned city id on the user, or null when the user has no city. */
export const userCityIdOf = (access) => {
  const id = text(idOf(access?.City) || access?.City);
  return id || null;
};

/**
 * Values that may be stored on Distrbutor.City for this city:
 * ObjectId, id string, and CityName (legacy / form labels).
 */
export const cityMatchValues = async (cityId) => {
  const id = text(cityId);
  if (!id) return [];

  const values = [];
  const seen = new Set();
  const push = (value) => {
    if (value == null || value === "") return;
    const key =
      value instanceof mongoose.Types.ObjectId
        ? `o:${String(value)}`
        : `s:${String(value)}`;
    if (seen.has(key)) return;
    seen.add(key);
    values.push(value);
  };

  push(id);
  const oid = toObjectId(id);
  if (oid) push(oid);

  const city = oid
    ? await City.findById(oid).select("CityName").lean()
    : await City.findOne({ CityName: id }).select("CityName _id").lean();
  const name = text(city?.CityName);
  if (name) push(name);
  if (city?._id) {
    push(String(city._id));
    push(city._id);
  }

  return values;
};

/**
 * Distributor ids in the user's city.
 * `null` = user has no city (no filter).
 * `[]` = city is set but no matching customers.
 */
export const distributorIdsForUserCity = async (access) => {
  const cityId = userCityIdOf(access);
  if (!cityId) return null;

  const values = await cityMatchValues(cityId);
  if (!values.length) return [];

  const rows = await Distributor.collection
    .find(
      {
        softDelete: { $ne: true },
        City: { $in: values },
      },
      { projection: { _id: 1 } },
    )
    .toArray();

  return rows.map((row) => row._id);
};

/**
 * Customer + distributor ids in the user's city.
 * `null` = user has no city (no filter).
 */
export const clientIdsForUserCity = async (access) => {
  const cityId = userCityIdOf(access);
  if (!cityId) return null;

  const values = await cityMatchValues(cityId);
  if (!values.length) return [];

  const cityFilter = {
    softDelete: { $ne: true },
    City: { $in: values },
  };
  const projection = { projection: { _id: 1 } };
  const [distributors, customers] = await Promise.all([
    Distributor.collection.find(cityFilter, projection).toArray(),
    Customer.collection.find(cityFilter, projection).toArray(),
  ]);

  return [...distributors, ...customers].map((row) => row._id);
};

export const clientIdSetForUserCity = async (access) => {
  const ids = await clientIdsForUserCity(access);
  if (ids == null) return null;
  return new Set(ids.map((id) => String(id)));
};

export const clientAllowedInUserCity = (clientId, allowedSet) => {
  if (!allowedSet) return true;
  const id = text(idOf(clientId) || clientId);
  return Boolean(id) && allowedSet.has(id);
};

export const distributorMatchesUserCity = async (distributor, access) => {
  const cityId = userCityIdOf(access);
  if (!cityId) return true;

  const distCity = distributor?.City;
  const distCityText = text(idOf(distCity) || distCity);
  if (!distCityText) return false;
  if (distCityText === cityId) return true;

  const values = await cityMatchValues(cityId);
  return values.some((value) => text(value) === distCityText);
};

export const assertDistributorInUserCity = async (distributor, access) => {
  if (await distributorMatchesUserCity(distributor, access)) return;
  throw new AppError(HTTP_STATUS.FORBIDDEN, labels.distributorCityNotAllowed);
};

export const assertClientInUserCity = async (party, access) => {
  if (!userCityIdOf(access)) return;
  const doc = party?.doc ?? party;
  if (await distributorMatchesUserCity(doc, access)) return;
  throw new AppError(HTTP_STATUS.FORBIDDEN, labels.distributorCityNotAllowed);
};

/** Mongo clause for Distrbutor / Distrbutor refs. Empty ids → match nothing. */
export const distributorRefFilter = (distributorIds) => {
  if (distributorIds == null) return {};
  const strings = [
    ...new Set(
      (Array.isArray(distributorIds) ? distributorIds : [])
        .map((value) => text(idOf(value) || value))
        .filter(Boolean),
    ),
  ];
  const oids = strings.map((id) => toObjectId(id)).filter(Boolean);
  return {
    Distrbutor: mongoose.trusted({ $in: [...oids, ...strings] }),
  };
};
