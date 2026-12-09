import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const PERM = "Distributor Stock Flow Report";

const main = async () => {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017/JafferSons";
  await mongoose.connect(uri);
  const Role = mongoose.connection.collection("roles");

  const all = await Role.updateMany(
    {},
    { $addToSet: { permissions: PERM } },
  );
  console.log(
    `All roles: matched=${all.matchedCount} modified=${all.modifiedCount}`,
  );

  const sample = await Role.findOne({}, { projection: { permissions: 1 } });
  const has = Array.isArray(sample?.permissions)
    ? sample.permissions.includes(PERM)
    : false;
  console.log(`Sample role has "${PERM}": ${has}`);

  await mongoose.disconnect();
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
