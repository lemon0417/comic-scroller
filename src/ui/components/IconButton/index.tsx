import { cn } from "@utils/cn";
import type { ReactNode } from "react";

type IconButtonProps = {
  children?: ReactNode;
  onClickHandler?: () => void;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
};

export default function IconButton({
  children,
  onClickHandler,
  ariaLabel,
  className,
  disabled = false,
}: IconButtonProps) {
  return (
    <button
      type="button"
      className={cn("ds-icon-button", className)}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={disabled ? undefined : onClickHandler}
    >
      {children}
    </button>
  );
}
