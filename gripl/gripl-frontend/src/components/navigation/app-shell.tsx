"use client"

import React, { ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Settings } from "lucide-react";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import AppSidebar from "@/components/navigation/app-sidebar";
import AppBreadCrumbs from "@/components/navigation/app-breadcrumbs";
import { ThemeToggle } from "@/components/ui/theme-toggle";

interface AppShellProps {
    children: ReactNode;
}

export default function AppShell({ children }: AppShellProps) {
    const pathname = usePathname();
    const isLoginPage = pathname === "/login" || pathname?.startsWith("/login/");

    if (isLoginPage) {
        return (
            <main className="relative h-screen w-full">
                {children}
            </main>
        );
    }

    return (
        <SidebarProvider className="h-full w-full">
            <AppSidebar />
            <SidebarInset className="h-full w-full">
                <header className="h-14 flex-shrink-0 px-4 flex flex-row items-center justify-between gap-4 bg-background border-b border-border sticky top-0 z-10 shadow-sm">
                    <div className="flex flex-row items-center gap-3 min-w-0">
                        <SidebarTrigger className="shrink-0"/>
                        <div className="hidden sm:block min-w-0">
                            <AppBreadCrumbs />
                        </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        {/* prefetch=false: same reason as the sidebar links — a prefetch
                            fetched pre-login would cache the middleware's login redirect. */}
                        <Button variant="outline" size="icon" asChild className="text-muted-foreground">
                            <Link href="/settings" prefetch={false} title="Account settings" aria-label="Account settings">
                                <Settings className="h-5 w-5"/>
                            </Link>
                        </Button>
                        <ThemeToggle/>
                    </div>
                </header>
                {children}
            </SidebarInset>
        </SidebarProvider>
    );
}
