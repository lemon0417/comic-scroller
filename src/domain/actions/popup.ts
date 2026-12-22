import type { DeveloperToolsAction } from "@domain/actions/developerTools";
import type { ExtensionReleaseNotice } from "@domain/extensionRelease";
import type {
  LibrarySyncStatus,
  PopupFeedSnapshot,
  SiteKey,
} from "@domain/library";
import type { HydrationSource, Notice } from "@domain/reducers/popupState";
import type { FollowingView } from "@domain/uiPreferences";

export type RemoveCardPayload = {
  category: "update" | "subscribe" | "history";
  index: number | string;
  comicsID: string;
  chapterID?: string;
  clearSeriesData?: boolean;
  site?: SiteKey;
};

export type PopupDataView = "popup" | "manage";

export const REQUEST_REMOVE_CARD = "REQUEST_REMOVE_CARD";
export const REQUEST_POPUP_DATA = "REQUEST_POPUP_DATA";
export const REQUEST_IMPORT_CONFIG = "REQUEST_IMPORT_CONFIG";
export const REQUEST_RESET_CONFIG = "REQUEST_RESET_CONFIG";
export const REQUEST_CLEANUP_UNSUBSCRIBED_SERIES =
  "REQUEST_CLEANUP_UNSUBSCRIBED_SERIES";
export const REQUEST_DISMISS_ALL_UPDATES = "REQUEST_DISMISS_ALL_UPDATES";
export const REQUEST_EXPORT_CONFIG = "REQUEST_EXPORT_CONFIG";
export const REQUEST_DISMISS_EXTENSION_RELEASE_NOTICE =
  "REQUEST_DISMISS_EXTENSION_RELEASE_NOTICE";
export const REQUEST_SET_LIBRARY_SYNC_ENABLED =
  "REQUEST_SET_LIBRARY_SYNC_ENABLED";
export const REQUEST_SYNC_LIBRARY_NOW = "REQUEST_SYNC_LIBRARY_NOW";
export const HYDRATE_POPUP_FEED = "HYDRATE_POPUP_FEED";
export const SET_EXPORT_CONFIG = "SET_EXPORT_CONFIG";
export const SET_POPUP_NOTICE = "SET_POPUP_NOTICE";
export const SET_EXTENSION_RELEASE_NOTICE = "SET_EXTENSION_RELEASE_NOTICE";
export const SET_LIBRARY_SYNC_STATUS = "SET_LIBRARY_SYNC_STATUS";
export const CLEAR_EXPORT_CONFIG = "CLEAR_EXPORT_CONFIG";
export const CLEAR_POPUP_NOTICE = "CLEAR_POPUP_NOTICE";
export const FINISH_LIBRARY_REMOVAL = "FINISH_LIBRARY_REMOVAL";
export const SET_FOLLOWING_VIEW = "SET_FOLLOWING_VIEW";
export const HYDRATE_FOLLOWING_VIEW = "HYDRATE_FOLLOWING_VIEW";
export const POPUP_UPDATE_LIMIT = 50;

export function requestRemoveCard(payload: RemoveCardPayload) {
  return { type: REQUEST_REMOVE_CARD, payload } as const;
}

export function requestPopupData(view?: PopupDataView): {
  readonly type: typeof REQUEST_POPUP_DATA;
  readonly payload?: { readonly view: PopupDataView };
} {
  return view
    ? { type: REQUEST_POPUP_DATA, payload: { view } }
    : { type: REQUEST_POPUP_DATA };
}

export function requestImportConfig(payload: unknown) {
  return { type: REQUEST_IMPORT_CONFIG, payload } as const;
}

export function requestResetConfig() {
  return { type: REQUEST_RESET_CONFIG } as const;
}

export function requestCleanupUnsubscribedSeries() {
  return { type: REQUEST_CLEANUP_UNSUBSCRIBED_SERIES } as const;
}

export function requestDismissAllUpdates() {
  return { type: REQUEST_DISMISS_ALL_UPDATES } as const;
}

export function requestExportConfig() {
  return { type: REQUEST_EXPORT_CONFIG } as const;
}

export function requestSetLibrarySyncEnabled(enabled: boolean) {
  return {
    type: REQUEST_SET_LIBRARY_SYNC_ENABLED,
    payload: { enabled },
  } as const;
}

export function requestSyncLibraryNow() {
  return { type: REQUEST_SYNC_LIBRARY_NOW } as const;
}

export function requestDismissExtensionReleaseNotice(latestVersion: string) {
  return {
    type: REQUEST_DISMISS_EXTENSION_RELEASE_NOTICE,
    payload: { latestVersion },
  } as const;
}

export function hydratePopupFeed(
  data: PopupFeedSnapshot,
  source: HydrationSource = "load",
) {
  return { type: HYDRATE_POPUP_FEED, data, source } as const;
}

export function setExportConfig(url: string, filename: string) {
  return { type: SET_EXPORT_CONFIG, url, filename } as const;
}

export function setPopupNotice(
  message: string,
  tone: Notice["tone"] = "error",
) {
  return { type: SET_POPUP_NOTICE, message, tone } as const;
}

export function setExtensionReleaseNotice(
  notice: ExtensionReleaseNotice | null,
) {
  return { type: SET_EXTENSION_RELEASE_NOTICE, notice } as const;
}

export function setLibrarySyncStatus(syncStatus: LibrarySyncStatus) {
  return { type: SET_LIBRARY_SYNC_STATUS, syncStatus } as const;
}

export function clearExportConfig() {
  return { type: CLEAR_EXPORT_CONFIG } as const;
}

export function clearPopupNotice() {
  return { type: CLEAR_POPUP_NOTICE } as const;
}

export function finishLibraryRemoval() {
  return { type: FINISH_LIBRARY_REMOVAL } as const;
}

/** The user switched the following tab layout; this choice is saved. */
export function setFollowingView(view: FollowingView) {
  return { type: SET_FOLLOWING_VIEW, view } as const;
}

/** Applies the saved layout when the manage page opens. */
export function hydrateFollowingView(view: FollowingView) {
  return { type: HYDRATE_FOLLOWING_VIEW, view } as const;
}

/** Every action the popup / manage store can dispatch (developer tools included). */
export type PopupAction =
  | ReturnType<typeof requestRemoveCard>
  | ReturnType<typeof requestPopupData>
  | ReturnType<typeof requestImportConfig>
  | ReturnType<typeof requestResetConfig>
  | ReturnType<typeof requestCleanupUnsubscribedSeries>
  | ReturnType<typeof requestDismissAllUpdates>
  | ReturnType<typeof requestExportConfig>
  | ReturnType<typeof requestSetLibrarySyncEnabled>
  | ReturnType<typeof requestSyncLibraryNow>
  | ReturnType<typeof requestDismissExtensionReleaseNotice>
  | ReturnType<typeof hydratePopupFeed>
  | ReturnType<typeof setExportConfig>
  | ReturnType<typeof setPopupNotice>
  | ReturnType<typeof setExtensionReleaseNotice>
  | ReturnType<typeof setLibrarySyncStatus>
  | ReturnType<typeof clearExportConfig>
  | ReturnType<typeof clearPopupNotice>
  | ReturnType<typeof finishLibraryRemoval>
  | ReturnType<typeof setFollowingView>
  | ReturnType<typeof hydrateFollowingView>
  | DeveloperToolsAction;
