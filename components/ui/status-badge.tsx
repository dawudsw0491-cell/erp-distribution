import type { ReactNode } from "react";

type StatusBadgeProps = {
  status: string;
  label: ReactNode;
  className?: string;
};

const STATUS_TONES: Record<string, string> = {
  active: "border-[#00A85A] text-[#008447]",
  aktif: "border-[#00A85A] text-[#008447]",
  available: "border-[#00A85A] text-[#008447]",
  reserved: "border-[#397FC1] text-[#2466A5]",
  in_transit: "border-[#397FC1] text-[#2466A5]",
  sold: "border-[#8A9BAC] text-[#526579]",
  damaged: "border-[#F04452] text-[#D92336]",
  repair: "border-[#D99A25] text-[#9A650D]",
  received: "border-[#00A85A] text-[#008447]",
  posted: "border-[#00A85A] text-[#008447]",
  approved: "border-[#00A85A] text-[#008447]",
  completed: "border-[#00A85A] text-[#008447]",
  delivered: "border-[#00A85A] text-[#008447]",
  paid: "border-[#00A85A] text-[#008447]",
  lunas: "border-[#00A85A] text-[#008447]",
  returned: "border-[#8B70C1] text-[#6D4AA0]",
  partially_returned: "border-[#8B70C1] text-[#6D4AA0]",
  confirmed: "border-[#397FC1] text-[#2466A5]",
  counting: "border-[#397FC1] text-[#2466A5]",
  in_transit: "border-[#397FC1] text-[#2466A5]",
  draft: "border-[#8A9BAC] text-[#526579]",
  pending: "border-[#D99A25] text-[#9A650D]",
  issued: "border-[#D99A25] text-[#9A650D]",
  review: "border-[#D99A25] text-[#9A650D]",
  submitted: "border-[#D99A25] text-[#9A650D]",
  partially_received: "border-[#D99A25] text-[#9A650D]",
  partially_delivered: "border-[#D99A25] text-[#9A650D]",
  pending_auth_delete: "border-[#D99A25] text-[#9A650D]",
  pending_approval: "border-[#D99A25] text-[#9A650D]",
  partially_paid: "border-[#D99A25] text-[#9A650D]",
  partial: "border-[#D99A25] text-[#9A650D]",
  quarantine: "border-[#D99A25] text-[#9A650D]",
  inactive: "border-[#8A9BAC] text-[#526579]",
  archived: "border-[#8A9BAC] text-[#526579]",
  nonaktif: "border-[#8A9BAC] text-[#526579]",
  cancelled: "border-[#F04452] text-[#D92336]",
  canceled: "border-[#F04452] text-[#D92336]",
  dibatalkan: "border-[#F04452] text-[#D92336]",
  rejected: "border-[#F04452] text-[#D92336]",
  ditolak: "border-[#F04452] text-[#D92336]",
  failed: "border-[#F04452] text-[#D92336]",
  void: "border-[#F04452] text-[#D92336]",
  not_created: "border-[#8A9BAC] text-[#526579]",
};

export default function StatusBadge({ status, label, className = "" }: StatusBadgeProps) {
  const tone = STATUS_TONES[status.toLowerCase()] ?? "border-[#8A9BAC] text-[#526579]";

  return (
    <span
      data-status-badge={status}
      className={`inline-flex min-h-[22px] min-w-[68px] items-center justify-center whitespace-nowrap rounded-md border bg-white px-2.5 py-[3px] text-center text-[10px] font-semibold leading-tight shadow-none ${tone} ${className}`.trim()}
    >
      {label}
    </span>
  );
}
