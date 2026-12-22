import { cn } from "@utils/cn";

type SeriesCoverProps = {
  className?: string;
  cover?: string;
  title: string;
};

/**
 * Portrait cover. Decorative: the series title is always next to it. The first
 * character stays behind the image, so a slow or dead URL never looks broken.
 */
export default function SeriesCover({
  className,
  cover,
  title,
}: SeriesCoverProps) {
  return (
    <span className={cn("series-cover", className)} aria-hidden="true">
      {title.slice(0, 1).toUpperCase()}
      {cover ? (
        <img
          key={cover}
          src={cover}
          alt=""
          loading="lazy"
          decoding="async"
          className="series-cover__image"
        />
      ) : null}
    </span>
  );
}
