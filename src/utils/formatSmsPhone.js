/**
 * Normalize a local/international phone to E.164 for TextBee.
 * Default country code 92 (Pakistan) when number starts with 0 or has no +.
 */
export const formatSmsPhone = (raw, countryCode) => {
  if (raw == null) return "";
  const input = String(raw).trim();
  if (!input) return "";

  const cc = String(
    countryCode || process.env.SMS_DEFAULT_COUNTRY_CODE || "92",
  ).replace(/\D/g, "");

  let digits = input.replace(/\D/g, "");
  if (!digits) return "";

  // 03001234567 → 923001234567
  if (digits.startsWith("0") && cc) {
    digits = `${cc}${digits.slice(1)}`;
  }

  // Already has country code without +
  if (!digits.startsWith(cc) && digits.length <= 10 && cc) {
    digits = `${cc}${digits}`;
  }

  // E.164 is 11–15 digits. Shorter values are not a usable mobile.
  if (digits.length < 11 || digits.length > 15) return "";

  return `+${digits}`;
};
