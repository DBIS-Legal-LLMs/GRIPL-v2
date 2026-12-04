"use client"

import React, { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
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
                    <ThemeToggle className="shrink-0" />
                </header>
                {children}
            </SidebarInset>
        </SidebarProvider>
    );
}
