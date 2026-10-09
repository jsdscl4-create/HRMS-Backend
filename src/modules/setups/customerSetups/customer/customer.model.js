import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const text = { type: String, trim: true };

const customerSchema = new mongoose.Schema(
  {
    // backend se auto generate hota hai (01, 02 ...)
    code: { type: String, required: true, unique: true, trim: true },
    CutomerName: { ...text, required: true },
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
    Terrotory: text,
    Vendor: { type: Array, required: true },
    Locality: text,
    ChannelType: text,
    Chanel: text,
    SubChannel: text,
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
    Store: text,
    softDelete: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: REFS.user },
  },
  { timestamps: true },
);

export const Customer = mongoose.model("customers", customerSchema);
