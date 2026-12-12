import { Suspense, type ReactNode } from "react";
import CustomerNavigationProgress from "./customer-navigation-progress";

export default function CustomersLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <CustomerNavigationProgress />
      </Suspense>
      {children}
    </>
  );
}
