import Button, { type ButtonVariant } from "@components/Button";
import SeriesCover from "@components/SeriesCover";
import { cn } from "@utils/cn";
import type { ReactNode } from "react";

type RowAction = {
  label: string;
  onClick?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
};

type SeriesRowProps = {
  className?: string;
  title: string;
  titleHref?: string;
  cover?: string;
  summary: string;
  detail?: string;
  /** Something that needs attention. */
  problem?: string;
  note?: string;
  actions?: RowAction[];
  children?: ReactNode;
};

export default function SeriesRow({
  className,
  title,
  titleHref,
  cover,
  summary,
  detail,
  problem,
  note,
  actions = [],
  children,
}: SeriesRowProps) {
  return (
    <article className={cn("series-row", className)}>
      <SeriesCover className="series-row__cover" cover={cover} title={title} />
      <div className="series-row__copy">
        <h2 className="series-row__title">
          {titleHref ? (
            <a
              className="series-row__title-link"
              href={titleHref}
              target="_blank"
              rel="noreferrer"
            >
              {title}
            </a>
          ) : (
            title
          )}
        </h2>
        <div className="series-row__summary">{summary}</div>
        {detail ? <div className="series-row__detail">{detail}</div> : null}
        {problem ? <div className="series-row__problem">{problem}</div> : null}
        {note ? <div className="series-row__summary">{note}</div> : null}
        {children}
      </div>
      {actions.length > 0 ? (
        <div className="series-row__actions">
          {actions.map((action) => (
            <Button
              key={action.label}
              variant={action.variant}
              disabled={action.disabled}
              onClick={action.onClick}
            >
              {action.label}
            </Button>
          ))}
        </div>
      ) : null}
    </article>
  );
}
