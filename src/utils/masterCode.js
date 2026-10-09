// Order booker masterCode = vendor ka code + order booker ka code
// e.g. vendor "02" + order booker "05" => "0205"
export const buildMasterCode = (vendorCode, orderBookerCode) =>
  `${vendorCode}${orderBookerCode}`;
