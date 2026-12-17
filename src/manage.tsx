import "@styles/tailwind.css";
import ManageApp from "@containers/ManageApp";
import configureStore from "@domain/store/configurePopStore";
import { claimManageTab } from "@utils/navigation";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";

function render() {
  const rootEl = document.getElementById("app");
  if (!rootEl) return;
  const store = configureStore();
  createRoot(rootEl).render(
    <Provider store={store}>
      <ManageApp />
    </Provider>,
  );
}

void claimManageTab().then((keep) => {
  if (keep) render();
});
