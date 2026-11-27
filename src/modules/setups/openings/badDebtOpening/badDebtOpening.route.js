import { labels } from "../../../../labels/index.js";
import { createEmployeeOpeningModule } from "../employeeOpening/employeeOpening.factory.js";

const { routes } = createEmployeeOpeningModule({
  modelName: "HrBadDebt",
  collectionName: "HrBadDebt",
  idField: "badDebtOpeningId",
  labels: {
    title: "Bad debt opening",
    created: labels.badDebtOpeningCreatedSuccessfully,
    appended: labels.badDebtOpeningAppendedSuccessfully,
    updated: labels.badDebtOpeningUpdatedSuccessfully,
    deleted: labels.badDebtOpeningDeletedSuccessfully,
    notFound: labels.badDebtOpeningNotFound,
    fetched: labels.badDebtOpeningFetchedSuccessfully,
  },
});

export default routes;
