import { cn } from "@utils/cn";

type SeriesCoverProps = {
  className?: string;
  cover?: string;
  title: string;
};

/** Portrait cover. Decorative: the series title is always next to it. */
export default function SeriesCover({
  className,
  cover,
  title,
}: SeriesCoverProps) {
  if (!cover) {
    return (
      <span
        className={cn("series-cover series-cover--fallback", className)}
        aria-hidden="true"
      >
        {title.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={cover}
      alt=""
      loading="lazy"
      decoding="async"
      className={cn("series-cover", className)}
    />
  );
}
