import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const text = { type: String, trim: true };
// dusre model ki _id (populate ke liye)
const ref = (to, required = true) => ({ type: mongoose.Schema.Types.ObjectId, ref: to, required });

const customerSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    CutomerName: { ...text, required: true },
    // Legacy typo field on some cutomers rows (e.g. "Al Shafa Store")
    CustomorName: text,
    phone: text,
    email: { ...text, lowercase: true },
    SalesFlowRef: text,
    Address: text,
    NTN: text,
    STN: text,
    Fax: text,
    WebSite: text,
    ShopOwner: text,
    ShopRegisterDate: text,
    Terrotory: ref(REFS.territory, true),
    Vendor: { type: [ref(REFS.vendor)], required: true },
    Locality: ref(REFS.locality, true),
    ChannelType: ref(REFS.channelType, true),
    Chanel: ref(REFS.channel, true),
    SubChannel: ref(REFS.subChannel, true),
    AdvanceTaxApply: text,
    Filler: text,
    Registered: text,
    Status: text,
    TTS: text,
    TradeActivity: text,
    VDS: text,
    Tradeoffer: text,
    JBP: text,
    OwnerCnic: text,
    PriceList: text,
    Store: ref(REFS.store),
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  // Legacy DB collection name is misspelled "cutomers" (not "customers").
  { timestamps: true, collection: "cutomers" },
);

export const Customer = mongoose.model("customers", customerSchema);
