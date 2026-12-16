type MasterDataLoadingProps = {
  label?: string;
  standalone?: boolean;
};

export default function MasterDataLoading({
  label = "data",
  standalone = false,
}: MasterDataLoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Memuat ${label}`}
      data-hexa-loading="true"
      className={`hexa-global-loading-screen${standalone ? " hexa-global-loading-screen--standalone" : ""}`}
    >
      <div className="hexa-global-loading-track" aria-hidden="true">
        <span />
      </div>
    </div>
  );
}
