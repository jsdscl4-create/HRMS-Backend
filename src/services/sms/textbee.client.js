const TEXTBEE_BASE = "https://api.textbee.dev/api/v1/gateway/devices";

const getConfig = () => {
  const apiKey = process.env.TEXTBEE_API_KEY?.trim();
  const deviceId = process.env.TEXTBEE_DEVICE_ID?.trim();
  if (!apiKey || !deviceId) {
    const err = new Error(
      "TEXTBEE_API_KEY and TEXTBEE_DEVICE_ID are required to send SMS",
    );
    err.code = "TEXTBEE_CONFIG_MISSING";
    throw err;
  }
  return { apiKey, deviceId };
};

/**
 * Send SMS via TextBee.dev gateway.
 * @param {{ recipients: string[], message: string }} params
 */
export const sendSms = async ({ recipients, message }) => {
  const { apiKey, deviceId } = getConfig();
  const list = (recipients || []).filter(Boolean);
  if (!list.length) {
    const err = new Error("At least one SMS recipient is required");
    err.code = "TEXTBEE_NO_RECIPIENT";
    throw err;
  }
  if (!message || !String(message).trim()) {
    const err = new Error("SMS message is required");
    err.code = "TEXTBEE_EMPTY_MESSAGE";
    throw err;
  }

  const url = `${TEXTBEE_BASE}/${deviceId}/send-sms`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      recipients: list,
      message: String(message).trim(),
    }),
  });

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    const err = new Error(
      `TextBee SMS failed (${response.status}): ${text || response.statusText}`,
    );
    err.status = response.status;
    err.body = data;
    err.code = [400, 401, 403, 404, 422].includes(response.status)
      ? "TEXTBEE_UNRECOVERABLE"
      : "TEXTBEE_HTTP_ERROR";
    throw err;
  }

  return data;
};
