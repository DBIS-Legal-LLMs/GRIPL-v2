"use client"

import React, {createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState} from "react";
import {AnalysisEndpoint} from "@/models/evaluation/Config";
import {authenticatedFetch} from "@/lib/authenticated-fetch";
import {useAuth} from "@/context/auth-context";
import {DEFAULT_PROMPT_CHANGED_EVENT, DEFAULT_PROMPT_CHANGED_STORAGE_KEY} from "@/lib/prompt-events";

type AnalysisEndpointMode = "binary" | "multiclass";

interface AnalysisEndpointContextValue {
    mode: AnalysisEndpointMode;
    setMode: (mode: AnalysisEndpointMode) => void;
    selectedEndpoint: string;
    setSelectedEndpoint: (endpoint: string) => void;
    availableEndpoints: AnalysisEndpoint[];
    apiEndpoint: string;
    backendEndpoint: string;
    isMulticlass: boolean;
    selectedPromptMetadata: AnalysisEndpoint["promptMetadata"];
    refreshEndpoints: () => void;
}

const STORAGE_KEY = "gripl.analysis.endpoint.selected";
const DEFAULT_BINARY_ENDPOINT = "/gdpr/analysis/prompt-engineering";
const DEFAULT_MULTICLASS_ENDPOINT = "/gdpr/analysis/multiclass";
const FALLBACK_ENDPOINTS: AnalysisEndpoint[] = [
    { name: "Binary Default Prompt", endpoint: DEFAULT_BINARY_ENDPOINT, responseType: "BINARY" },
    { name: "Multiclass Analysis", endpoint: DEFAULT_MULTICLASS_ENDPOINT, responseType: "MULTICLASS" },
];

const AnalysisEndpointContext = createContext<AnalysisEndpointContextValue | null>(null);

export function AnalysisEndpointProvider({children}: { children: ReactNode }) {
    const [availableEndpoints, setAvailableEndpoints] = useState<AnalysisEndpoint[]>([]);
    const [selectedEndpoint, setSelectedEndpoint] = useState<string>(DEFAULT_BINARY_ENDPOINT);

    const selectedEndpointInfo = availableEndpoints.find((endpoint) => endpoint.endpoint === selectedEndpoint);
    const isMulticlass = selectedEndpointInfo?.responseType === "MULTICLASS";
    const selectedPromptMetadata = selectedEndpointInfo?.promptMetadata ?? null;
    const mode: AnalysisEndpointMode = isMulticlass ? "multiclass" : "binary";

    const setMode = useCallback((nextMode: AnalysisEndpointMode) => {
        const preferred = nextMode === "multiclass"
            ? DEFAULT_MULTICLASS_ENDPOINT
            : DEFAULT_BINARY_ENDPOINT;

        if (availableEndpoints.length === 0) {
            setSelectedEndpoint(preferred);
            return;
        }

        if (nextMode === "multiclass") {
            const multiclassMatch = availableEndpoints.find((endpoint) =>
                endpoint.responseType === "MULTICLASS"
            );
            setSelectedEndpoint(multiclassMatch?.endpoint ?? preferred);
            return;
        }

        const promptMatch = availableEndpoints.find((endpoint) =>
            endpoint.endpoint === DEFAULT_BINARY_ENDPOINT
        );
        const nonMulticlass = availableEndpoints.find((endpoint) =>
            endpoint.responseType !== "MULTICLASS"
        );
        setSelectedEndpoint(promptMatch?.endpoint ?? nonMulticlass?.endpoint ?? preferred);
    }, [availableEndpoints]);

    const refreshEndpoints = useCallback(() => {
        authenticatedFetch("/api/gdpr/analysis/endpoints")
            .then(async (response) => {
                if (!response.ok) {
                    throw new Error("Failed to load analysis endpoints");
                }
                return (await response.json()) as AnalysisEndpoint[];
            })
            .then((endpoints) => {
                if (!Array.isArray(endpoints) || endpoints.length === 0) {
                    setAvailableEndpoints(FALLBACK_ENDPOINTS);
                    return;
                }
                setAvailableEndpoints(endpoints);
            })
            .catch(() => {
                setAvailableEndpoints(FALLBACK_ENDPOINTS);
            });
    }, []);

    // Custom endpoints are per user, and this provider lives in the root layout
    // so it never remounts on login/logout — refetch whenever the logged-in
    // user changes, otherwise the previous session's list (or the pre-login
    // fallback) sticks around until a full page reload.
    const {token, isLoading: isAuthLoading} = useAuth();
    useEffect(() => {
        if (isAuthLoading) return;
        if (!token) {
            setAvailableEndpoints(FALLBACK_ENDPOINTS);
            return;
        }
        refreshEndpoints();
    }, [token, isAuthLoading, refreshEndpoints]);

    useEffect(() => {
        const handleDefaultPromptChanged = () => refreshEndpoints();
        const handleStorage = (event: StorageEvent) => {
            if (event.key === DEFAULT_PROMPT_CHANGED_STORAGE_KEY) {
                refreshEndpoints();
            }
        };

        window.addEventListener(DEFAULT_PROMPT_CHANGED_EVENT, handleDefaultPromptChanged);
        window.addEventListener("storage", handleStorage);
        return () => {
            window.removeEventListener(DEFAULT_PROMPT_CHANGED_EVENT, handleDefaultPromptChanged);
            window.removeEventListener("storage", handleStorage);
        };
    }, [refreshEndpoints]);

    useEffect(() => {
        const storedEndpoint = window.localStorage.getItem(STORAGE_KEY);
        if (storedEndpoint) {
            setSelectedEndpoint(storedEndpoint);
        }
    }, []);

    useEffect(() => {
        if (availableEndpoints.length === 0) {
            return;
        }

        const hasSelected = availableEndpoints.some((endpoint) => endpoint.endpoint === selectedEndpoint);
        if (hasSelected) {
            return;
        }

        const fallback = availableEndpoints.find((endpoint) =>
            endpoint.endpoint === DEFAULT_BINARY_ENDPOINT
        )?.endpoint ?? availableEndpoints[0].endpoint;
        setSelectedEndpoint(fallback);
    }, [availableEndpoints, selectedEndpoint]);

    useEffect(() => {
        window.localStorage.setItem(STORAGE_KEY, selectedEndpoint);
    }, [selectedEndpoint]);

    const apiEndpoint = selectedEndpoint.startsWith("/gdpr/")
        ? `/api${selectedEndpoint}`
        : selectedEndpoint;

    const value = useMemo<AnalysisEndpointContextValue>(() => {
        return {
            mode,
            setMode,
            selectedEndpoint,
            setSelectedEndpoint,
            availableEndpoints,
            isMulticlass,
            selectedPromptMetadata,
            apiEndpoint,
            backendEndpoint: selectedEndpoint,
            refreshEndpoints,
        };
    }, [mode, setMode, selectedEndpoint, availableEndpoints, isMulticlass, selectedPromptMetadata, apiEndpoint, refreshEndpoints]);

    return <AnalysisEndpointContext.Provider value={value}>{children}</AnalysisEndpointContext.Provider>;
}

export function useAnalysisEndpoint() {
    const context = useContext(AnalysisEndpointContext);
    if (!context) {
        throw new Error("useAnalysisEndpoint must be used within AnalysisEndpointProvider");
    }
    return context;
}
