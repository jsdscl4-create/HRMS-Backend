/** Posted voucher statuses used by GL and the account books that follow it. */
export const POSTED_VOUCHER_STATUSES = [
  true,
  1,
  "1",
  "true",
  "True",
  "TRUE",
  "Post",
  "post",
  "POST",
];

export const postedVoucherMatch = () => ({
  status: { $in: POSTED_VOUCHER_STATUSES },
});
