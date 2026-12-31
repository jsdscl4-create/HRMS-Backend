export const text = (value) => (value == null ? "" : String(value).trim());

export const parseJsonField = (value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (trimmed[0] !== "[" && trimmed[0] !== "{") return value;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
};

export const asStoreList = (value) => {
  const parsed = parseJsonField(value);
  if (Array.isArray(parsed)) return parsed.map((v) => text(v)).filter(Boolean);
  if (typeof parsed === "string" && parsed.includes(",")) {
    return parsed
      .split(",")
      .map((v) => text(v))
      .filter(Boolean);
  }
  const one = text(parsed);
  return one ? [one] : [];
};

const imageRecord = (image, index) => {
  if (typeof image === "string" && image.trim()) {
    const uri = image.trim();
    return {
      filename: uri.split("/").pop()?.split("?")[0] || `photo-${index + 1}.jpg`,
      type: "",
      uri,
    };
  }
  if (image && typeof image === "object" && text(image.uri)) {
    return {
      filename: text(image.filename) || `photo-${index + 1}.jpg`,
      type: text(image.type),
      uri: text(image.uri),
    };
  }
  return null;
};

export const imagesFromBody = (images) => {
  const parsed = parseJsonField(images);
  const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
  return list.map(imageRecord).filter(Boolean);
};

export const nextDocumentNumber = (lastNumber) => {
  if (!lastNumber) return "000001";
  const current = parseInt(lastNumber, 10) || 0;
  return String(current + 1).padStart(6, "0");
};
