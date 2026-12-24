"use client";

import { usePathname } from "next/navigation";
import { DesktopHeader } from "@/components/layout/DesktopHeader";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { ToastHost } from "@/components/ui/Toast";
import type { ReactNode } from "react";
import { AuthGate } from "@/components/auth/AuthGate";
import { findActivePage } from "@/components/layout/navigation";
import { MobileNavigation } from "@/components/layout/MobileNavigation";
import { OfflineQueueStatus } from "@/components/layout/OfflineQueueStatus";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  return (
    <AuthGate>
      <AppShellContent>{children}</AppShellContent>
    </AuthGate>
  );
}

function AppShellContent({ children }: AppShellProps) {
  const pathname = usePathname();
  const activePage = findActivePage(pathname);
  const title = activePage?.label;

  return (
    <div className="app-shell app-shell--mobile">
      <DesktopHeader activePage={activePage?.key} />
      <MobileTopBar activePage={activePage?.key} title={title} />
      <main className="main-panel" data-page={activePage?.key} aria-label={title}>
        {children}
      </main>
      <OfflineQueueStatus />
      <ToastHost />

      <MobileNavigation activePage={activePage?.key} />
    </div>
  );
}
