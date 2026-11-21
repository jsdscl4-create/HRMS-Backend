import mongoose from "mongoose";
import { REFS } from "../../../../model/user.model.js";

const { Schema } = mongoose;

/** Legacy ERP activity log writers → Mongo collection `activitylogs` (model name `activitylog`). */
const activityLogSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: REFS.user },
    action: { type: String, trim: true, default: "" },
    Page: { type: String, trim: true, default: "" },
    payload: { type: Schema.Types.Mixed },
    responseStatus: { type: Number },
    RefNumber: { type: String, trim: true, default: "" },
    createdAt: { type: Date, default: Date.now },
  },
  {
    collection: "activitylogs",
    versionKey: false,
    strict: false,
  },
);

activityLogSchema.index({ createdAt: -1 });
activityLogSchema.index({ userId: 1, createdAt: -1 });
activityLogSchema.index({ RefNumber: 1 });
activityLogSchema.index({ Page: 1, createdAt: -1 });

export const ActivityLog =
  mongoose.models.activitylog ||
  mongoose.model("activitylog", activityLogSchema);

export default ActivityLog;
