"use client";

import {
  Columns3,
  LayoutDashboard,
  SlidersHorizontal,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

import { WorkspaceTools } from "@/features/productivity/workspace-tools";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AppShell({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const isDashboard = pathname === "/";
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileToggle = useRef<HTMLButtonElement>(null);

  function closeMobileNavigation() {
    setMobileOpen(false);
    mobileToggle.current?.focus();
  }

  return (
    <div
      className={cn(
        "min-h-dvh md:grid md:grid-cols-[var(--sidebar-width)_minmax(0,1fr)] md:grid-rows-[3.75rem_1fr]",
        collapsed ? "[--sidebar-width:4.5rem]" : "[--sidebar-width:15rem]",
      )}
      onKeyDown={(event) => {
        if (event.key === "Escape" && mobileOpen) closeMobileNavigation();
      }}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-30 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <header className="flex relative z-20 h-15 items-center justify-between border-b bg-card px-3.5 md:col-start-2 md:row-start-1 md:px-6">
        <div className="flex items-center gap-2.5 md:gap-3">
          <Button
            ref={mobileToggle}
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-controls="workspace-sidebar"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            {mobileOpen ? (
              <X aria-hidden="true" />
            ) : (
              <Menu aria-hidden="true" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hidden md:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-controls="workspace-sidebar"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" />
            ) : (
              <PanelLeftClose aria-hidden="true" />
            )}
          </Button>
          <div className="flex items-center gap-2.5 text-sm">
            <Link href="/" className="font-semibold tracking-tight md:hidden">
              FlowBoard
            </Link>
            <span className="hidden text-muted-foreground md:inline">
              Workspace
            </span>
            {isDashboard && (
              <>
                <span
                  className="hidden text-muted-foreground/70 md:inline"
                  aria-hidden="true"
                >
                  /
                </span>
                <span className="hidden font-medium md:inline">Dashboard</span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-0.5 sm:gap-2">
          <WorkspaceTools />
          <Link
            href="/account"
            className="hidden text-sm font-medium hover:underline sm:inline"
          >
            Account
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <aside
        id="workspace-sidebar"
        className={cn(
          "border-b bg-sidebar text-sidebar-foreground md:col-start-1 md:row-span-2 md:row-start-1 md:block md:border-r md:border-b-0",
          mobileOpen ? "block" : "hidden",
        )}
      >
        <Link
          href="/"
          className={cn(
            "hidden h-15 items-center gap-2.5 px-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:flex",
            collapsed && "md:justify-center md:px-0",
          )}
          onClick={() => {
            if (mobileOpen) closeMobileNavigation();
          }}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Columns3 className="size-4.5" aria-hidden="true" />
          </span>
          <span
            className={cn(
              "text-sm font-semibold tracking-tight text-foreground",
              collapsed && "md:sr-only",
            )}
          >
            FlowBoard
          </span>
        </Link>

        <nav aria-label="Workspace" className="px-3 py-3 md:pt-5">
          <p
            className={cn(
              "mb-2 px-2 text-xs font-medium text-muted-foreground",
              collapsed && "md:sr-only",
            )}
          >
            Workspace
          </p>
          <Link
            href="/"
            aria-current={isDashboard ? "page" : undefined}
            title={collapsed ? "Dashboard" : undefined}
            onClick={() => {
              if (mobileOpen) closeMobileNavigation();
            }}
            className={cn(
              "flex h-10 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring",
              isDashboard
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "hover:bg-muted",
              collapsed && "md:justify-center md:px-0",
            )}
          >
            <LayoutDashboard className="size-4 shrink-0" aria-hidden="true" />
            <span className={cn(collapsed && "md:sr-only")}>Dashboard</span>
          </Link>
          <Link
            href="/account"
            aria-label="Account settings"
            title="Account settings"
            aria-current={pathname === "/account" ? "page" : undefined}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "mt-1 flex h-10 items-center gap-2.5 rounded-md px-2.5 text-sm hover:bg-muted",
              pathname === "/account" && "bg-accent text-accent-foreground",
              collapsed && "md:justify-center",
            )}
          >
            <SlidersHorizontal className="size-4" />
            <span className={cn(collapsed && "md:sr-only")}>
              Account settings
            </span>
          </Link>
        </nav>
      </aside>

      <main
        id="main-content"
        tabIndex={-1}
        className="min-w-0 md:col-start-2 md:row-start-2"
      >
        {children}
      </main>
    </div>
  );
}
