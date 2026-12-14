import Button, { ButtonLink } from "@components/Button";
import { Toast } from "@components/Toast";
import type { ExtensionReleaseNotice } from "@domain/extensionRelease";
import { openExternalUrl } from "@utils/navigation";
import type { MouseEvent } from "react";

type ReleaseNoticeToastDensity = "manage" | "popup";

type ReleaseNoticeToastProps = {
  density: ReleaseNoticeToastDensity;
  notice: ExtensionReleaseNotice;
  onDismiss: (version: string) => void;
};

function openReleaseUrl(event: MouseEvent<HTMLAnchorElement>, url: string) {
  event.preventDefault();
  openExternalUrl(url);
}

/** Stays open until the user picks "later"; the dismissal is stored per version. */
export default function ReleaseNoticeToast({
  density,
  notice,
  onDismiss,
}: ReleaseNoticeToastProps) {
  const instructionsUrl = notice.instructionsUrl || notice.releaseUrl;
  const isPopup = density === "popup";

  return (
    <Toast
      tone="info"
      title={
        isPopup
          ? `Comic Scroller ${notice.latestVersion} 已發布，請手動更新擴充套件。`
          : `Comic Scroller ${notice.latestVersion} 已發布`
      }
      description={
        isPopup
          ? undefined
          : "目前需手動更新，請前往更新說明或 GitHub Release 重新安裝最新版。"
      }
      actions={
        <>
          <ButtonLink
            variant="secondary"
            href={instructionsUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => openReleaseUrl(event, instructionsUrl)}
          >
            更新說明
          </ButtonLink>
          {isPopup ? null : (
            <ButtonLink
              variant="link"
              href={notice.releaseUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(event) => openReleaseUrl(event, notice.releaseUrl)}
            >
              GitHub Release
            </ButtonLink>
          )}
          <Button
            variant="link"
            onClick={() => onDismiss(notice.latestVersion)}
          >
            {isPopup ? "稍後" : "稍後提醒"}
          </Button>
        </>
      }
    />
  );
}

export type { ReleaseNoticeToastDensity, ReleaseNoticeToastProps };
