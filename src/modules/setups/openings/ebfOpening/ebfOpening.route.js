import { labels } from "../../../../labels/index.js";
import { createEmployeeOpeningModule } from "../employeeOpening/employeeOpening.factory.js";

const { routes } = createEmployeeOpeningModule({
  modelName: "EBF-Opening",
  collectionName: "EBF-Opening",
  idField: "ebfOpeningId",
  labels: {
    title: "EBF opening",
    created: labels.ebfOpeningCreatedSuccessfully,
    appended: labels.ebfOpeningAppendedSuccessfully,
    updated: labels.ebfOpeningUpdatedSuccessfully,
    deleted: labels.ebfOpeningDeletedSuccessfully,
    notFound: labels.ebfOpeningNotFound,
    fetched: labels.ebfOpeningFetchedSuccessfully,
  },
});

export default routes;
