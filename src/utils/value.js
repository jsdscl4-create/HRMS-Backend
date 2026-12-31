/** Schema setter: "" / null / Head Office ("0") → undefined (keeps other values). */
export const emptyToUndefined = (value) =>
  value === "" || value === null || value === "0" || value === 0
    ? undefined
    : value;
