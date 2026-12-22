/** @jest-environment node */
import { devLog } from "./devLog";

jest.mock("./buildMode", () => ({ IS_DEVELOPMENT_BUILD: true }));

it("logs in the service worker, which has no window or localStorage", () => {
  const log = jest.spyOn(console, "info").mockImplementation(() => undefined);
  devLog("background:check-failed", { seriesKey: "dm5:m1" });
  expect(log).toHaveBeenCalledWith("[CS_DEBUG] background:check-failed", {
    seriesKey: "dm5:m1",
  });
  log.mockRestore();
});
