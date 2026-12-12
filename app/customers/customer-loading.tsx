type CustomerLoadingProps = { label?: string };

export default function CustomerLoading({ label = "data pelanggan" }: CustomerLoadingProps) {
  return (
    <div
      className="hexa-customer-loading-screen"
      role="status"
      aria-live="polite"
      aria-label={`Memuat ${label}`}
    >
      <div className="hexa-customer-loading-track" aria-hidden="true">
        <span />
      </div>
    </div>
  );
}
