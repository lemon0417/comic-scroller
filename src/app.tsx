import "@styles/tailwind.css";

import App from "@containers/App";
import configureStore from "@domain/store/configureStore";
import { parseReaderPageSearch } from "@sites/readerRoute";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";

const route = parseReaderPageSearch(window.location.search);
const store = configureStore({ site: route.site });
const rootEl = document.getElementById("app");

if (rootEl) {
  const root = createRoot(rootEl);
  root.render(
    <Provider store={store}>
      <App initialChapter={route.chapter} />
    </Provider>,
  );
}
