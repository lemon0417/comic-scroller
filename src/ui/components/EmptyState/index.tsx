import { cn } from "@utils/cn";
import type { HTMLAttributes, ReactNode } from "react";

type EmptyStateProps = HTMLAttributes<HTMLDivElement> & {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
};

export default function EmptyState({
  title = "暫無資料",
  description,
  action,
  className,
  ...rest
}: EmptyStateProps) {
  return (
    <div className={cn("ds-empty", className)} role="status" {...rest}>
      <h2 className="ds-empty-title">{title}</h2>
      {description ? <div className="ds-empty-desc">{description}</div> : null}
      {action ? <div className="ds-empty-action">{action}</div> : null}
    </div>
  );
}
