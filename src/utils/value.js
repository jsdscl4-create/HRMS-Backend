/** Schema setter: "" / null → undefined (keeps other values). */
export const emptyToUndefined = (value) =>
  value === "" || value === null ? undefined : value;
