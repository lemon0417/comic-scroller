type LoadingRowsProps = {
  count?: number;
  variant?: "manage" | "popup";
};

export default function LoadingRows({
  count = 3,
  variant = "manage",
}: LoadingRowsProps) {
  return (
    <div className="loading-series-list" aria-label="載入中">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className={`loading-series-row loading-series-row--${variant} ds-loading-row`}
          aria-hidden="true"
        >
          <div className="loading-series-row__cover ds-skeleton-block" />
          <div className="loading-series-row__copy">
            <div className="ds-skeleton-line w-2/5" />
            <div className="ds-skeleton-line w-3/5" />
          </div>
          {variant === "manage" ? <div className="ds-skeleton-button" /> : null}
        </div>
      ))}
    </div>
  );
}
