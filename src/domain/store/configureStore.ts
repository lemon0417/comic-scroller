import type { ReaderAction } from "@domain/actions/reader";
import { getDebugLogger } from "@domain/store/debugLogger";
import {
  configureStore as configureToolkitStore,
  Tuple,
} from "@reduxjs/toolkit";
import { IS_DEVELOPMENT_BUILD } from "@utils/buildMode";
import { createEpicMiddleware } from "redux-observable";

import { createRootEpic } from "../../epics";
import rootReducer, { type RootState } from "../reducers";

type ConfigureStoreOptions = {
  /** Reader site resolved from the page URL; selects the site reader epics. */
  site: string;
  initialState?: Partial<RootState>;
};

export default function configureStore({
  site,
  initialState,
}: ConfigureStoreOptions) {
  const epicMiddleware = createEpicMiddleware<
    ReaderAction,
    ReaderAction,
    RootState
  >();
  const logger = getDebugLogger();
  const store = configureToolkitStore({
    reducer: rootReducer,
    middleware: () =>
      logger ? new Tuple(epicMiddleware, logger) : new Tuple(epicMiddleware),
    preloadedState: initialState,
    devTools: IS_DEVELOPMENT_BUILD,
  });
  epicMiddleware.run(createRootEpic(site));

  if (import.meta.hot) {
    import.meta.hot.accept("../reducers", (module) => {
      if (module && module.default) {
        store.replaceReducer(module.default);
      }
    });
  }
  return store;
}
