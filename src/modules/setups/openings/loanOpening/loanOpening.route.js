import { labels } from "../../../../labels/index.js";
import { createEmployeeOpeningModule } from "../employeeOpening/employeeOpening.factory.js";

const { routes } = createEmployeeOpeningModule({
  modelName: "Loan-Opening",
  collectionName: "Loan-Opening",
  idField: "loanOpeningId",
  labels: {
    title: "Loan opening",
    created: labels.loanOpeningCreatedSuccessfully,
    appended: labels.loanOpeningAppendedSuccessfully,
    updated: labels.loanOpeningUpdatedSuccessfully,
    deleted: labels.loanOpeningDeletedSuccessfully,
    notFound: labels.loanOpeningNotFound,
    fetched: labels.loanOpeningFetchedSuccessfully,
  },
});

export default routes;
