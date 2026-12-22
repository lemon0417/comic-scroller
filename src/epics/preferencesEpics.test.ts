import {
  hydrateFollowingView,
  type PopupAction,
  requestPopupData,
  setFollowingView,
} from "@domain/actions/popup";
import {
  hydrateReaderBackground,
  type ReaderAction,
  setReaderBackground,
} from "@domain/actions/reader";
import {
  FOLLOWING_VIEW_KEY,
  READER_BACKGROUND_KEY,
} from "@infra/services/uiPreferences";
import { Subject } from "rxjs";

import preferencesEpic from "./popup/preferencesEpic";
import readerPreferencesEpic from "./readerPreferencesEpic";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("display preference epics", () => {
  let get: jest.Mock;
  let set: jest.Mock;

  beforeEach(() => {
    get = jest.fn().mockResolvedValue({});
    set = jest.fn().mockResolvedValue(undefined);
    (global as any).chrome = { storage: { local: { get, set } } };
  });

  function runReader() {
    const action$ = new Subject<ReaderAction>();
    const outputs: ReaderAction[] = [];
    readerPreferencesEpic(action$, { value: {} as never }).subscribe((action) =>
      outputs.push(action),
    );
    return { action$, outputs };
  }

  function runPopup() {
    const action$ = new Subject<PopupAction>();
    const outputs: PopupAction[] = [];
    preferencesEpic(action$, { value: {} as never }).subscribe((action) =>
      outputs.push(action),
    );
    return { action$, outputs };
  }

  it("loads the saved reading background", async () => {
    get.mockResolvedValue({ [READER_BACKGROUND_KEY]: "black" });
    const { outputs } = runReader();
    await flush();
    expect(outputs).toEqual([hydrateReaderBackground("black")]);
  });

  it("falls back to the default for unknown or unreadable values", async () => {
    get.mockResolvedValue({ [READER_BACKGROUND_KEY]: "pink" });
    const unknown = runReader();
    await flush();
    expect(unknown.outputs).toEqual([hydrateReaderBackground("gray")]);

    get.mockRejectedValue(new Error("blocked"));
    const unreadable = runReader();
    await flush();
    expect(unreadable.outputs).toEqual([]);
  });

  it("keeps a choice made before the saved value arrives", async () => {
    get.mockResolvedValue({ [READER_BACKGROUND_KEY]: "black" });
    const { action$, outputs } = runReader();
    action$.next(setReaderBackground("white"));
    await flush();
    expect(outputs).toEqual([]);
    expect(set).toHaveBeenCalledWith({ [READER_BACKGROUND_KEY]: "white" });
  });

  it("keeps saving after a failed write", async () => {
    set.mockRejectedValueOnce(new Error("quota"));
    const { action$ } = runReader();
    action$.next(setReaderBackground("white"));
    action$.next(setReaderBackground("black"));
    await flush();
    expect(set).toHaveBeenLastCalledWith({ [READER_BACKGROUND_KEY]: "black" });
  });

  it("loads the following layout for the manage page only", async () => {
    get.mockResolvedValue({ [FOLLOWING_VIEW_KEY]: "list" });
    const { action$, outputs } = runPopup();
    action$.next(requestPopupData("popup"));
    await flush();
    expect(get).not.toHaveBeenCalled();
    action$.next(requestPopupData("manage"));
    await flush();
    expect(outputs).toEqual([hydrateFollowingView("list")]);
  });

  it("saves the following layout", async () => {
    const { action$ } = runPopup();
    action$.next(setFollowingView("list"));
    await flush();
    expect(set).toHaveBeenCalledWith({ [FOLLOWING_VIEW_KEY]: "list" });
  });
});
