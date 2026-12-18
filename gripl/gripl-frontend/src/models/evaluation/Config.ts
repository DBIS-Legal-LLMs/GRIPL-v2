export type EndpointChoice = "default" | "preset" | "custom";
import {PromptMetadata} from "@/models/dto/PromptMetadata";

export type AnalysisResponseType = "BINARY" | "MULTICLASS";

export interface AnalysisEndpoint {
    endpoint: string;
    name: string;
    responseType: AnalysisResponseType;
    promptMetadata?: PromptMetadata | null;
}

export interface ModelRowState {
    id: string;
    label: string;
    endpointChoice: EndpointChoice;
    selectedPresetEndpoint: string;
    customEndpoint: string;
    baseUrl: string | null;
    modelName: string | null;
    apiKey: string | null;
    timeoutSeconds: number | null;
    temperature: number | null;
    topP: number | null;
}