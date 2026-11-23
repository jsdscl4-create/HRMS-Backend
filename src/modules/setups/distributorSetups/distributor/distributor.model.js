import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const text = { type: String, trim: true };
const req = { ...text, required: true };
// dusre model ki _id (populate ke liye)
const ref = (to) => ({ type: mongoose.Schema.Types.ObjectId, ref: to });

const distributorSchema = new mongoose.Schema(
  {
    // ---------- Tab 1: Distributor Information ----------
    // backend se auto generate hota hai (01, 02 ...)
    DistrbutorSystemCode: { ...req, unique: true },
    DistrbutorName: req, // Customer Name

    OwnerName: text,
    OwnerCnic: text,

    Type: { ...text, default: "Customer" },
    PriceList: ref(REFS.priceList),
    OrderBooker: ref(REFS.distributorOrderBooker),

    ContactPerson1: req,
    ContactPerson2: req,
    ContactPerson3: req,
    Designation: req,

    Address1: req,
    Address2: req,
    Address3: req,

    CNICNo: req, // e.g. 42301-68438451-1
    Country: req,
    Province: req,
    City: req,

    MobilePhoneNo: req,
    MobileNo1: req,
    MobileNo2: text,
    CountryCode: req,
    PostalCode: req,
    Fax: text,

    TransportType: { ...text, default: "LTP" }, // TRP Type
    Transporter: ref(REFS.transporter),
    Store: ref(REFS.store),

    PrimaryEmail: { ...text, lowercase: true },
    SecondaryEmail: { ...text, lowercase: true },
    WebSite: text,
    ShopRegisterDate: Date,

    // ---------- Tab 2: Financial / Tax Information ----------
    NTN: text,
    NTNStatus: text,
    STN: text,
    STNStatus: text,
    CreditLimit: { type: Number, min: 0 },
    CreditDays: { type: Number, min: 0 },
    checkCredit: { type: Boolean, default: false },
    CompanyType: text,
    Channel: text,
    advanceDiscountPolicy: ref(REFS.advanceDiscountPolicy),

    // ---------- Tab 3: Banking Information ----------
    BankName: text,
    BranchName: text,
    BranchCode: text,
    BranchCity: text,
    BranchAddress: text,
    BranchTelNo: text,
    BusinessAccountNumber: text,
    IBAN: text,

    // ---------- Login / Status ----------
    LoginID: text,
    // bcrypt hash save hota hai, kabhi wapas nahi bheja jata
    Password: { type: String, select: false },
    Status: { ...text, default: "Active" },

    softDelete: { type: Boolean, default: false },
    createdBy: ref(REFS.user),
    updatedBy: ref(REFS.user),
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.Password;
        return ret;
      },
    },
  },
);

export const Distributor = mongoose.model(REFS.distributor, distributorSchema);
