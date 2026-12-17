import type { BackendGdprProcessingClass } from "@/models/GdprCategory";

export interface CountSummary {
    total: number;
    mean: number | null;
    standardDeviation: number | null;
}

export interface DatasetStatistics {
    testCasesTotal: number;
    testCasesDe: number;
    testCasesEn: number;
    activities: CountSummary;
    criticalActivities: CountSummary;
    dataObjects: CountSummary;
    dataAssociations: CountSummary;
    events: CountSummary;
    gateways: CountSummary;
    pools: CountSummary;
    lanes: CountSummary;
    messageFlows: CountSummary;
    annotations: CountSummary;
    perClass: Record<BackendGdprProcessingClass, CountSummary>;
}

export interface DatasetStatisticsReport {
    datasets: { datasetId: number; datasetName: string; statistics: DatasetStatistics }[];
    total: DatasetStatistics | null;
}
