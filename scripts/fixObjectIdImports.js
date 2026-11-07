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

for (const file of walk(root)) {
  let text = fs.readFileSync(file, "utf8");
  const usesHelper =
    text.includes("objectIdIn") ||
    text.includes("toObjectIds") ||
    /\btoObjectId\s*\(/.test(text);
  if (!usesHelper) continue;
  if (text.includes("utils/objectId.js")) {
    console.log("ok", path.relative(process.cwd(), file));
    continue;
  }

  const rel = path
    .relative(path.dirname(file), path.resolve("src/utils/objectId.js"))
    .replaceAll("\\", "/");
  const importPath = rel.startsWith(".") ? rel : `./${rel}`;
  const line = `import { objectIdIn, toObjectId, toObjectIds } from "${importPath}";\n`;

  if (/import mongoose from ["']mongoose["'];/.test(text)) {
    text = text.replace(
      /import mongoose from ["']mongoose["'];\r?\n/,
      (match) => `${match}${line}`,
    );
  } else {
    text = `${line}${text}`;
  }

  fs.writeFileSync(file, text);
  console.log("fixed", path.relative(process.cwd(), file));
}
