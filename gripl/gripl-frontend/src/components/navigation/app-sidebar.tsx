"use client"

import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu, SidebarMenuButton,
    SidebarMenuItem
} from "@/components/ui/sidebar";
import Link from "next/link";
import {ChartBarDecreasing, LibraryBig, LogIn, LogOut, Settings, Sparkles, Tag, User, Workflow} from "lucide-react";
import React, {ReactNode, useEffect, useState} from "react";
import Image from "next/image";
import {Label} from "@/components/ui/label";
import {useAnalysisEndpoint} from "@/components/providers/analysis-endpoint-provider";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {useAuth} from "@/context/auth-context";
import {isPrivilegedGriplRole} from "@/lib/gripl-role";
import {confirmLeave} from "@/lib/unsaved-changes";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Page {
    href: string;
    label: string;
    icon: ReactNode;
}

export default function AppSidebar() {
    const {
        selectedEndpoint,
        setSelectedEndpoint,
        availableEndpoints,
        backendEndpoint,
    } = useAnalysisEndpoint();

    const { logout, token, username, griplRole } = useAuth();

    // The same image runs on dev and prod, so the environment comes from the host name
    // (gripl-dev.* is dev, localhost is local, anything else is prod). Set after mount to
    // keep the server-rendered and the first client render identical.
    const [environment, setEnvironment] = useState("");
    useEffect(() => {
        const host = window.location.hostname;
        setEnvironment(
            host === "localhost" || host === "127.0.0.1" ? "local" : host.includes("-dev") ? "dev" : "prod"
        );
    }, []);

    // GRIPL-v2#40: Labeling/Evaluation are admin/researcher only — dpo and
    // end-user only see Sandbox. Real enforcement is server-side
    // (gripl-backend's requireGriplRole); this just keeps the nav honest.
    const canManageDatasets = isPrivilegedGriplRole(griplRole);

    const pages = [
        {
            href: "/process-analysis",
            label: "Process Analysis",
            icon: <Workflow />
        },
        ...(canManageDatasets ? [
            {
                href: "/labeling",
                label: "Labeling",
                icon: <Tag />
            }
        ] : []),
        ...(canManageDatasets ? [
            {
                href: "/prompts",
                label: "Prompt Library",
                icon: <LibraryBig />
            }
        ] : []),
        ...(canManageDatasets ? [
            {
                href: "/evaluation",
                label: "Evaluation",
                icon: <ChartBarDecreasing />
            }
        ] : []),
        // Not role-gated: CustomAnalysisEndpointController has no
        // requireGriplRole check yet (GRIPL-v2#40 follow-up) — the nav here
        // matches that, rather than inventing a restriction the backend
        // doesn't actually enforce.
        {
            href: "/custom-endpoints",
            label: "Custom Endpoints",
            icon: <Sparkles />
        },
        
    ] as Page[]

    return <Sidebar>
        <SidebarHeader className="flex flex-row justify-start items-center gap-2 px-3 pt-4 pb-2">
            <Link href="/" className="cursor-pointer">
                <Image src="/logo.png" alt="GRIPL App Icon" width={120} height={40} className="w-28 h-auto" />
            </Link>
        </SidebarHeader>
        <SidebarContent className="px-3 py-2">
            <SidebarMenu>
                { pages.map((page) => {
                    return <SidebarMenuItem key={page.href}>
                        <SidebarMenuButton asChild>
                            {/* prefetch=false: the sidebar renders before auth state
                                resolves (AuthProvider's token starts null), so an
                                auto-prefetched Link fetched pre-login gets the
                                middleware's "no token -> /login" redirect cached by
                                the client router — and keeps serving that stale
                                redirect after the user actually logs in, since
                                nothing invalidates it. Fetch on click instead. */}
                            <Link href={page.href} prefetch={false}>
                                { page.icon }
                                <p>{page.label}</p>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                })}
            </SidebarMenu>
        </SidebarContent>
        <SidebarFooter className="px-3 pt-3 pb-4 border-t space-y-3">
            <div className="space-y-2">
                <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-sidebar-foreground/80">Analysis Endpoint</Label>
                    <div className="w-full max-w-full overflow-hidden">
                        <Select value={selectedEndpoint} onValueChange={setSelectedEndpoint}>
                            <SelectTrigger className="h-8 w-full overflow-hidden text-xs text-left">
                                <SelectValue placeholder="Select endpoint" />
                            </SelectTrigger>
                            <SelectContent className="w-[250px] max-w-[250px]">
                                {availableEndpoints.map((endpoint) => (
                                    <SelectItem key={endpoint.endpoint} value={endpoint.endpoint} className="max-w-[242px] text-left">
                                        <span className="block w-full truncate text-left">{endpoint.name}</span>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                <p className="text-[10px] text-muted-foreground break-all leading-tight">{backendEndpoint}</p>
            </div>

            {/* Auth row — independent of the analysis-endpoint controls above.
                Logged out: a link to log in / register. Logged in: the username,
                opening a menu with Log out. */}
            <SidebarMenu>
                <SidebarMenuItem>
                    {token ? (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <SidebarMenuButton>
                                    <User />
                                    <p className="truncate">{username ?? "Account"}</p>
                                </SidebarMenuButton>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent side="top" align="start" className="w-[--radix-popper-anchor-width]">
                                <DropdownMenuLabel className="truncate">{username ?? "Signed in"}</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem asChild>
                                    <Link href="/settings">
                                        <Settings />
                                        Account Settings
                                    </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => confirmLeave(logout)}>
                                    <LogOut />
                                    Log out
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    ) : (
                        <SidebarMenuButton asChild>
                            <Link href="/login">
                                <LogIn />
                                <p>Log in / Register</p>
                            </Link>
                        </SidebarMenuButton>
                    )}
                </SidebarMenuItem>
            </SidebarMenu>
            <p className="px-2 text-[10px] text-muted-foreground/70 pt-2 border-t">
                GRIPL {environment ? `${environment}-` : ""}{process.env.NEXT_PUBLIC_APP_VERSION ?? "dev"}
            </p>
        </SidebarFooter>
    </Sidebar>
}
