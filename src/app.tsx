import "@styles/tailwind.css";
import App from "@containers/App";
import configureStore from "@domain/store/configureStore";
import { parseReaderPageSearch } from "@sites/readerRoute";
import { claimReaderTab } from "@utils/navigation";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";

const route = parseReaderPageSearch(window.location.search);

function render() {
  const rootEl = document.getElementById("app");
  if (!rootEl) return;
  const store = configureStore({ site: route.site });
  createRoot(rootEl).render(
    <Provider store={store}>
      <App initialChapter={route.chapter} />
    </Provider>,
  );
}

void claimReaderTab(route.site, route.chapter).then((keep) => {
  if (keep) render();
});
