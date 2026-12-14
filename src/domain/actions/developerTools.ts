import type { BackgroundCheckResult } from "@domain/developerTools";

export const REQUEST_INITIALIZE_DEVELOPER_TOOLS =
  "REQUEST_INITIALIZE_DEVELOPER_TOOLS";
export const REQUEST_SET_DEV_LOG_ENABLED = "REQUEST_SET_DEV_LOG_ENABLED";
export const REQUEST_BACKGROUND_CHECK = "REQUEST_BACKGROUND_CHECK";
export const FINISH_DEV_LOG_SETTING = "FINISH_DEV_LOG_SETTING";
export const FINISH_BACKGROUND_CHECK = "FINISH_BACKGROUND_CHECK";

export function requestInitializeDeveloperTools() {
  return { type: REQUEST_INITIALIZE_DEVELOPER_TOOLS } as const;
}

export function requestSetDevLogEnabled(enabled: boolean) {
  return { type: REQUEST_SET_DEV_LOG_ENABLED, enabled } as const;
}

export function requestBackgroundCheck() {
  return { type: REQUEST_BACKGROUND_CHECK } as const;
}

export function finishDevLogSetting(enabled?: boolean, error = "") {
  return { type: FINISH_DEV_LOG_SETTING, enabled, error } as const;
}

export function finishBackgroundCheck(
  result?: BackgroundCheckResult,
  error = "",
) {
  return { type: FINISH_BACKGROUND_CHECK, result, error } as const;
}

/** Every action the developer tools slice handles. */
export type DeveloperToolsAction =
  | ReturnType<typeof requestInitializeDeveloperTools>
  | ReturnType<typeof requestSetDevLogEnabled>
  | ReturnType<typeof requestBackgroundCheck>
  | ReturnType<typeof finishDevLogSetting>
  | ReturnType<typeof finishBackgroundCheck>;
