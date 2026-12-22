import { IS_DEVELOPMENT_BUILD } from "@utils/buildMode";
import { combineEpics } from "redux-observable";

import popupConfigEpic from "./configEpic";
import developerToolsEpic from "./developerToolsEpic";
import preferencesEpic from "./preferencesEpic";
import releaseNoticeEpic from "./releaseNoticeEpic";
import removeCardEpic from "./removeCardEpic";
import popupSyncEpic from "./syncEpic";

const popupEpic = combineEpics(
  removeCardEpic,
  popupConfigEpic,
  popupSyncEpic,
  releaseNoticeEpic,
  preferencesEpic,
  ...(IS_DEVELOPMENT_BUILD ? [developerToolsEpic] : []),
);

export default popupEpic;
