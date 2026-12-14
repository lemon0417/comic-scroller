import type { PopupAction } from "@domain/actions/popup";
import { getDebugLogger } from "@domain/store/debugLogger";
import popupEpic from "@epics/popup";
import type { PopupRootState } from "@epics/types";
import {
  configureStore as configureToolkitStore,
  Tuple,
} from "@reduxjs/toolkit";
import { IS_DEVELOPMENT_BUILD } from "@utils/buildMode";
import { createEpicMiddleware } from "redux-observable";

import rootReducer from "../reducers/popup";

export default function configureStore(initialState?: Partial<PopupRootState>) {
  const epicMiddleware = createEpicMiddleware<
    PopupAction,
    PopupAction,
    PopupRootState
  >();
  const logger = getDebugLogger();
  const store = configureToolkitStore({
    reducer: rootReducer,
    middleware: () =>
      logger ? new Tuple(epicMiddleware, logger) : new Tuple(epicMiddleware),
    preloadedState: initialState,
    devTools: IS_DEVELOPMENT_BUILD,
  });

  epicMiddleware.run(popupEpic);

  if (import.meta.hot) {
    import.meta.hot.accept("../reducers/popup", (module) => {
      if (module && module.default) {
        store.replaceReducer(module.default);
      }
    });
  }
  return store;
}
