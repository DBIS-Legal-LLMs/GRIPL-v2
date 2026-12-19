import {AnalysisResponse} from "@/models/dto/AnalysisDto";
import {LlmPropsOverride} from "@/models/dto/MultiEvaluationRequest";
import {PromptMetadata} from "@/models/dto/PromptMetadata";

export type ProcessModelStatus = "PENDING" | "QUEUED" | "RUNNING" | "DONE" | "ERROR";

export interface ProcessModelListItem {
    id: number;
    name: string;
    status: ProcessModelStatus;
    analysisEndpoint?: string | null;
    totalElements?: number | null;
    criticalElementCount?: number | null;
    errorMessage?: string | null;
    createdAt: string;
    updatedAt: string;
    analysisOutdated?: boolean;
    promptMetadata?: PromptMetadata | null;
}

export interface ProcessModelDetail {
    id: number;
    name: string;
    bpmnXml: string;
    /** Bumped on every diagram save; sent back when saving to detect concurrent edits */
    bpmnVersion: number;
    status: ProcessModelStatus;
    analysisEndpoint?: string | null;
    analysisResult?: AnalysisResponse | null;
    amountOfRetries?: number | null;
    totalElements?: number | null;
    criticalElementCount?: number | null;
    errorMessage?: string | null;
    createdAt: string;
    updatedAt: string;
    analysisOutdated?: boolean;
    promptMetadata?: PromptMetadata | null;
}

export interface EnqueueAnalysisRequest {
    ids: number[];
    endpoint: string;
    llmProps?: LlmPropsOverride | null;
    useRag?: boolean | null;
    ragMode?: string | null;
    activitiesOnly?: boolean | null;
}

export interface EnqueueAnalysisResponse {
    enqueuedIds: number[];
    skippedIds: number[];
}

export const IN_FLIGHT_STATUSES: ProcessModelStatus[] = ["QUEUED", "RUNNING"];

/** Window event fired after a process model was renamed, e.g. so the breadcrumbs can follow. */
export const PROCESS_MODEL_RENAMED_EVENT = "gripl:process-model-renamed";

export interface ProcessModelRenamedDetail {
    id: number;
    name: string;
}
