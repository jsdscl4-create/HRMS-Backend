const sndBaseUrl = () =>
  String(process.env.SND_API_URL || "https://api.pdl1.online/").replace(
    /\/?$/,
    "/",
  );

/** POST JSON to SND. No ERP token. */
export const sndPost = async (path, body = {}) => {
  const url = `${sndBaseUrl()}${String(path || "").replace(/^\//, "")}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const message =
      (data && typeof data === "object" && (data.message || data.error)) ||
      (typeof data === "string" && data) ||
      `SND request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
};
