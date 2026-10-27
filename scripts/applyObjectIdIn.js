import fs from "node:fs";
import path from "node:path";

const root = path.resolve("src/modules");

const walk = (dir, files = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (entry.name.endsWith(".repository.js")) files.push(full);
  }
  return files;
};

const ensureImport = (text, file) => {
  if (text.includes("utils/objectId.js")) return text;
  const rel = path
    .relative(path.dirname(file), path.resolve("src/utils/objectId.js"))
    .replaceAll("\\", "/");
  const importPath = rel.startsWith(".") ? rel : `./${rel}`;
  const importLine = `import { objectIdIn, toObjectId, toObjectIds } from "${importPath}";\n`;
  if (text.includes('import mongoose from "mongoose";')) {
    return text.replace(
      'import mongoose from "mongoose";\n',
      `import mongoose from "mongoose";\n${importLine}`,
    );
  }
  return `${importLine}${text}`;
};

const patchFindByIdsBlock = (text) => {
  // async findByIds(ids) { ... _id: mongoose.trusted({ $in: ids }) ...
  return text.replace(
    /(async\s+findByIds\s*\(\s*ids\s*\)\s*\{)([\s\S]*?)(_id:\s*)mongoose\.trusted\(\{\s*\$in:\s*ids\s*\}\)/g,
    (_, start, middle, idKey) => {
      if (middle.includes("objectIdIn(ids)")) return `${start}${middle}${idKey}mongoose.trusted({ $in: ids })`;
      return `${start}
    const idFilter = objectIdIn(ids);
    if (!idFilter) return [];
${middle}${idKey}idFilter`;
    },
  );
};

const files = walk(root);
let changed = 0;

for (const file of files) {
  let text = fs.readFileSync(file, "utf8");
  const original = text;

  const needs =
    text.includes("mongoose.trusted({ $in: ids })") ||
    text.includes("mongoose.trusted({ $in: objectIds })") ||
    text.includes("_id: { $in: ids }") ||
    text.includes("new mongoose.Types.ObjectId(id)");

  if (!needs) continue;

  text = ensureImport(text, file);
  text = patchFindByIdsBlock(text);

  // Generic replacements (after findByIds-specific patch)
  text = text.replace(
    /_id:\s*mongoose\.trusted\(\{\s*\$in:\s*ids\s*\}\)/g,
    "_id: objectIdIn(ids) ?? undefined",
  );
  text = text.replace(
    /_id:\s*mongoose\.trusted\(\{\s*\$in:\s*objectIds\s*\}\)/g,
    "_id: objectIdIn(objectIds) ?? undefined",
  );
  text = text.replace(
    /_id:\s*\{\s*\$in:\s*ids\s*\}/g,
    "_id: objectIdIn(ids) ?? undefined",
  );

  // saleInvoiceReturn style: ids.map((id) => new mongoose.Types.ObjectId(id))
  text = text.replace(
    /const objectIds = ids\.map\(\(id\) => new mongoose\.Types\.ObjectId\(id\)\);/g,
    "const objectIds = toObjectIds(ids);\n  if (!objectIds.length) return docs;",
  );

  if (text !== original) {
    fs.writeFileSync(file, text);
    changed += 1;
    console.log("updated", path.relative(process.cwd(), file));
  }
}

console.log(`done, files changed: ${changed}`);
