import { cn } from "@utils/cn";
import { forwardRef, type ReactNode } from "react";

type IconButtonProps = {
  children?: ReactNode;
  onClickHandler?: () => void;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
};

const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    { children, onClickHandler, ariaLabel, className, disabled = false },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type="button"
        className={cn("ds-icon-button", className)}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={disabled ? undefined : onClickHandler}
      >
        {children}
      </button>
    );
  },
);

export default IconButton;
