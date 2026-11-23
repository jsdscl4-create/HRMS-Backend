import z from "zod";
import { hasDuplicates } from "../../../../utils/index.js";

// form khali field "" bhejta hai, usay "bheja hi nahi" samjho
const blank = (v) => (v === "" || v === null ? undefined : v);

const objectId = (label) =>
  z
    .string({ message: `${label} is required!` })
    .regex(/^[a-fA-F0-9]{24}$/, `${label} is invalid!`);

const reqStr = (label) =>
  z
    .string({ message: `${label} is required!` })
    .trim()
    .min(1, `${label} is required!`);

const optStr = (label) =>
  z.preprocess(
    blank,
    z.string({ message: `${label} must be text` }).trim().optional(),
  );

const optObjectId = (label) => z.preprocess(blank, objectId(label).optional());

const optEmail = (label) =>
  z.preprocess(
    blank,
    z
      .string({ message: `${label} must be text` })
      .trim()
      .toLowerCase()
      .email(`${label} is invalid`)
      .optional(),
  );

const optNum = (label) =>
  z.preprocess(
    blank,
    z.coerce
      .number({ message: `${label} must be a number` })
      .min(0, `${label} cannot be less than 0`)
      .optional(),
  );

const optDate = (label) =>
  z.preprocess(
    blank,
    z.coerce.date({ message: `${label} is not a valid date` }).optional(),
  );

const distributorShape = {
  DistrbutorName: reqStr("Distributor name"),
  OwnerName: optStr("Owner name"),
  OwnerCnic: optStr("Owner cnic"),
  Type: optStr("Type"),
  PriceList: optObjectId("Price list"),
  OrderBooker: optObjectId("Order booker"),
  ContactPerson1: reqStr("Contact person 1"),
  ContactPerson2: reqStr("Contact person 2"),
  ContactPerson3: reqStr("Contact person 3"),
  Designation: reqStr("Designation"),
  Address1: reqStr("Address 1"),
  Address2: reqStr("Address 2"),
  Address3: reqStr("Address 3"),
  CNICNo: reqStr("CNIC no"),
  Country: reqStr("Country"),
  Province: reqStr("Province"),
  City: reqStr("City"),
  MobilePhoneNo: reqStr("Mobile phone no"),
  MobileNo1: reqStr("Mobile no 1"),
  MobileNo2: optStr("Mobile no 2"),
  CountryCode: reqStr("Country code"),
  PostalCode: reqStr("Postal code"),
  Fax: optStr("Fax"),
  TransportType: optStr("Transport type"),
  Transporter: optObjectId("Transporter"),
  Store: optObjectId("Store"),
  PrimaryEmail: optEmail("Primary email"),
  SecondaryEmail: optEmail("Secondary email"),
  WebSite: optStr("Web site"),
  ShopRegisterDate: optDate("Shop register date"),
  NTN: optStr("NTN"),
  NTNStatus: optStr("NTN status"),
  STN: optStr("STN"),
  STNStatus: optStr("STN status"),
  CreditLimit: optNum("Credit limit"),
  CreditDays: optNum("Credit days"),
  checkCredit: z.coerce.boolean().optional(),
  CompanyType: optStr("Company type"),
  Channel: optStr("Channel"),
  advanceDiscountPolicy: optObjectId("Advance discount policy"),
  BankName: optStr("Bank name"),
  BranchName: optStr("Branch name"),
  BranchCode: optStr("Branch code"),
  BranchCity: optStr("Branch city"),
  BranchAddress: optStr("Branch address"),
  BranchTelNo: optStr("Branch tel no"),
  BusinessAccountNumber: optStr("Business account number"),
  IBAN: optStr("IBAN"),
  LoginID: optStr("Login ID"),
  // service me bcrypt se hash hoke save hota hai
  Password: z.preprocess(
    blank,
    z
      .string({ message: "Password must be text" })
      .min(6, "Password must be at least 6 characters")
      .max(64, "Password is too long")
      .optional(),
  ),
  Status: optStr("Status"),
};

export const createDistributorSchema = z.object(distributorShape).strict();

// bulk: { entries: [{ DistrbutorName, ... }, ...] }
export const bulkCreateDistributorSchema = z
  .object({
    entries: z
      .array(createDistributorSchema, { message: "Entries must be a list" })
      .min(1, "At least 1 entry is required!")
      .max(100, "Maximum 100 entries allowed!"),
  })
  .strict()
  .refine((d) => !hasDuplicates(d.entries.map((e) => e.DistrbutorName)), {
    path: ["entries"],
    message: "Duplicate distributor names in entries!",
  });

// update me jo field bheji wohi badlegi
export const updateDistributorSchema = z
  .object(distributorShape)
  .partial()
  .extend({ distributorId: objectId("Distributor ID") })
  .strict()
  .refine((d) => Object.keys(d).length > 1, {
    message: "At least one field is required",
  });

export const deleteDistributorSchema = z.object({
  distributorId: objectId("Distributor ID"),
});
