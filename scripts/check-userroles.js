import mongoose from "mongoose";
import "dotenv/config";

await mongoose.connect(process.env.MONGO_URI);
const db = mongoose.connection.db;

const urCount = await db.collection("userroles").countDocuments();
console.log("userroles count", urCount);
const urSample = await db.collection("userroles").find({}).limit(3).toArray();
console.log("userroles sample", JSON.stringify(urSample, null, 2).slice(0, 2000));

const restrictedUser = await db.collection("users").findOne({
  _id: new mongoose.Types.ObjectId("6aeb126e407ef45a8aca0896"),
});
console.log(
  "restricted user",
  restrictedUser
    ? {
        firstname: restrictedUser.firstname,
        lastname: restrictedUser.lastname,
        userType: restrictedUser.userType,
        email: restrictedUser.email,
      }
    : null,
);

const allUsers = await db
  .collection("users")
  .find({}, { projection: { firstname: 1, userType: 1 } })
  .sort({ firstname: 1 })
  .toArray();
console.log(
  "all users",
  allUsers.map((u) => `${u.firstname} (type=${u.userType})`).join("\n"),
);

await mongoose.disconnect();
