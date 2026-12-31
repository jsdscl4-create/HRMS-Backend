import mongoose from "mongoose";
const { Schema } = mongoose;

export const REFS = {
  totalProduct: "TotalProduct",
  user: "users",
  role: "roles",
  location: "locations",
  store: "stores",
  vendor: "vendors",
  customer: "customers",
  category: "product-categories",
  brand: "product-brands",
  masterSku: "product-masterskus",
  sku: "products",
  chartOfAccount: "chartofaccounts",
  product: "Product",
  // ye naam model register karte waqt wale naam jese hi hone chahiye
  channelType: "Channel-Type",
  channel: "Channel",
  subChannel: "SubChannel",
  locality: "Locality",
  territory: "Terrotory",
  zone: "Zone",
  group: "Group",
  region: "Region",
  city: "City",
  transporter: "Transporter",
  distributorOrderBooker: "Ditributor-OrderBooker",
  distributorZsm: "Ditributor-Zsm",
  distributor: "Distrbutor",
  orderBookerTarget: "Target",
  advanceDiscountPolicy: "AdvanceDiscountPolicy",
  priceList: "PriceList", // abhi PriceList model nahi bana, bante hi populate kar sakte hain
  slab: "Slab",
  purchaseInvoice: "PurchaseInvoice",
  purchaseReturn: "PurchaseReturn",
  productOrderBooker: "Product-OrderBooker",
  salesInvoice: "SalesInvoice",
  salesInvoiceReturn: "SalesInvoiceReturn",
  inventoryTransferIn: "InventoryTransferIn",
  inventoryTransferOut: "InventoryTransferOut",
  stockAdjustment: "StockAdjustment",
  physicalVsSystemStock: "PhysicalVsSystemStock",
  stockReplacement: "StockReplacement",
  damageProduct: "DamageProduct",
  voucher: "Voucher",
  paymentReceived: "PaymentRecived",
  customerChqReceived: "CustomerChqrReciveds",
  distributorSaleOrder: "DistributorSaleOrder",
  orderDc: "OrderDc",
  distributorInvoice: "DistrbutorInvoice",
};

const objectId = (ref) => ({ type: Schema.Types.ObjectId, ref });
const refList = (ref, required = false) => ({
  type: [objectId(ref)],
  required,
  index: true,
});

const userSchema = new Schema(
  {
    // unique index neeche collation ke saath hai (case-insensitive)
    firstname: { type: String, required: true, trim: true, maxlength: 100 },
    lastname: { type: String, trim: true, maxlength: 100 },
    phoneNumber: { type: String, trim: true, maxlength: 20 },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
      set: (v) =>
        typeof v === "string" && v.trim() ? v.trim().toLowerCase() : undefined,
    },
    password: { type: String, required: true, select: false },
    isBoss: { type: Schema.Types.Mixed, default: false },
    isDistributor: { type: Boolean, default: false },
    selectRole: { type: String, trim: true },
    Roles: refList(REFS.role), // ab alag Role model ki _id list
    permissionsAssigned: { type: Boolean, default: false },
    userType: { type: String, required: true, trim: true },

    Location: refList(REFS.location, true),
    Store: refList(REFS.store, true),
    Vendor: refList(REFS.vendor, true),
    City: objectId(REFS.city),
    // Section / Subsection plain strings ki list hain (ObjectId ref nahi)
    Section: {
      type: Array,
      default: [],
    },
    Subsection: {
      type: Array,
    },
    ChartOfAccounts: { ...refList(REFS.chartOfAccount), default: [] },
    userCloseMonth: { type: [Schema.Types.Mixed], default: [] },
    refreshToken: { type: String, select: false }, // hashed token
    refreshTokenExpiresAt: { type: Date, select: false },
    softDelete: { type: Boolean, default: false },
    createdBy: objectId(REFS.user),
    updatedBy: objectId(REFS.user),

    // Legacy string dates (purane code ke liye). Naye code me createdAt/updatedAt use karo.
    createDate: { type: String },
    updateDate: { type: String },
  },
  {
    timestamps: true, // createdAt / updatedAt automatic
    versionKey: false,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.password;
        delete ret.Cpassword;
        return ret;
      },
    },
  },
);

// ---------- Indexes ----------
// Unique email: pehle duplicate emails check/clean kar lo, warna index nahi banega.
userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index({ userType: 1 });
// Unique firstname (Ali / ali same maane jayenge). Purana "firstname_1" index pehle drop karein.
userSchema.index(
  { firstname: 1 },
  {
    unique: true,
    name: "firstname_unique_ci",
    collation: { locale: "en", strength: 2 },
  },
);

const UserModel = mongoose.model(REFS.user, userSchema);
export default UserModel;
