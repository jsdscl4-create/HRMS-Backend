import mongoose from "mongoose";
const { Schema } = mongoose;

export const REFS = {
  user: "users",
  location: "locations",
  store: "stores",
  vendor: "vendors",
  section: "sections",
  subsection: "subsections",
  chartOfAccount: "chartofaccounts",
};

const objectId = (ref) => ({ type: Schema.Types.ObjectId, ref });
const refList = (ref, required = false) => ({
  type: [objectId(ref)],
  required,
  index: true,
});

const userSchema = new Schema(
  {
    firstname: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      unique: true,
    },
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
    isBoss: { type: Schema.Types.Mixed },
    selectRole: { type: String, trim: true },
    Roles: { type: [Schema.Types.Mixed], default: [] },
    permissionsAssigned: { type: Boolean, default: false },
    userType: { type: String, required: true, trim: true },

    Location: refList(REFS.location, true),
    Store: refList(REFS.store, true),
    Vendor: refList(REFS.vendor, true),
    Section: refList(REFS.section, true),
    Subsection: refList(REFS.subsection),
    ChartOfAccounts: refList(REFS.chartOfAccount, true),
    userCloseMonth: { type: [Schema.Types.Mixed], default: [] },
    refreshToken: { type: String, select: false }, // hashed token
    refreshTokenExpiresAt: { type: Date, select: false },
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
userSchema.index({ userType: 1 }, { firstname: 1 });

const UserModel = mongoose.model("users", userSchema);
export default UserModel;
