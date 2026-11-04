import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "../src");
const notDeletedAbs = path.join(root, "utils/notDeleted.js");

const walk = (dir, files = []) => {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, files);
    else if (ent.name.endsWith(".js")) files.push(p);
  }
  return files;
};

const toImportPath = (fromFile) => {
  let rel = path.relative(path.dirname(fromFile), notDeletedAbs).replace(/\\/g, "/");
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel;
};

const ensureImport = (text, file) => {
  if (!text.includes("notDeleted")) return text;
  if (/import\s*\{\s*notDeleted\s*\}/.test(text)) return text;
  if (/from\s+['"].*notDeleted/.test(text)) return text;
  const importLine = `import { notDeleted } from "${toImportPath(file)}";\n`;
  if (/^import /m.test(text)) {
    return text.replace(/^(import .+;\r?\n)/m, `$1${importLine}`);
  }
  return importLine + text;
};

const files = walk(root).filter((f) =>
  /softDelete:\s*false/.test(fs.readFileSync(f, "utf8")),
);

let changed = 0;
for (const file of files) {
  let text = fs.readFileSync(file, "utf8");
  const original = text;

  text = text.replace(/\{\s*_id,\s*softDelete:\s*false\s*\}/g, "{ _id, ...notDeleted }");
  text = text.replace(
    /\{\s*_id:\s*([^,]+),\s*softDelete:\s*false\s*\}/g,
    "{ _id: $1, ...notDeleted }",
  );
  text = text.replace(
    /\{\s*priceList,\s*softDelete:\s*false\s*\}/g,
    "{ priceList, ...notDeleted }",
  );
  text = text.replace(
    /\{\s*softDelete:\s*false,\s*\$or:\s*([^}]+)\}/g,
    "{ ...notDeleted, $or: $1}",
  );
  text = text.replace(/\.find\(\{\s*softDelete:\s*false\s*\}\)/g, ".find(notDeleted)");
  text = text.replace(
    /partialFilterExpression:\s*\{\s*softDelete:\s*false\s*\}/g,
    "partialFilterExpression: { softDelete: { $ne: true } }",
  );
  // remaining property form inside objects
  text = text.replace(/([,{]\s*)softDelete:\s*false(\s*[,}])/g, "$1...notDeleted$2");

  text = ensureImport(text, file);

  if (text !== original) {
    fs.writeFileSync(file, text);
    changed += 1;
    console.log("updated:", path.relative(root, file));
  }

  const still = text
    .split("\n")
    .filter(
      (l) =>
        /softDelete:\s*false/.test(l) &&
        !l.trim().startsWith("//") &&
        !l.trim().startsWith("*"),
    )
    .map((l) => l.trim());
  if (still.length) {
    console.log("REMAINING:", path.relative(root, file), still);
  }
}

console.log("files changed:", changed);
