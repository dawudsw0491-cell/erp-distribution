import MasterDataLoading from "@/components/layout/master-data-loading";

type CustomerLoadingProps = { label?: string };

export default function CustomerLoading({ label = "data pelanggan" }: CustomerLoadingProps) {
  return <MasterDataLoading label={label} />;
}
