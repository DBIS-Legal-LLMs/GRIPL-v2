import { ClassificationScope } from "./PromptVersion";
import {GdprCategory} from "@/models/GdprCategory";

export interface PerClassMetricValues {
    totalTruePositives?: number;
    totalFalsePositives?: number;
    totalFalseNegatives?: number;
    totalTrueNegatives?: number;
    truePositives?: number;
    falsePositives?: number;
    falseNegatives?: number;
    trueNegatives?: number;
    tp?: number;
    fp?: number;
    fn?: number;
    tn?: number;
    precision?: number;
    recall?: number;
    f1Score?: number;
    f1?: number;
}

export interface EvaluationMetadataReport {
    type: "metadata";
    modelLabels: string[],
    modelTemperatures: (number | undefined)[];
    modelTopPs: (number | undefined)[];
    prompts: PromptInfo[];
    datasets: { id: number; name: string }[];
    timestamp: string;
    totalTestCases: number;
    seed: number;
    totalRepetitions?: number;
    defaultEvaluationEndpoint?: string;
    activitiesOnly?: boolean;
    markdown: string;
}

export interface PromptInfo {
    promptLabel: string | null;
    promptName: string | null;
    versionNumber: number | null;
    classificationScope: ClassificationScope | null;
    isOverride: boolean;
}

export interface TestCaseRagMetrics {
    faithfulness: number | null;
    contextUtilization: number | null;
    sampleCount: number;
    failedCount: number;
}

export interface RagSummaryMetrics {
    faithfulnessMean: number | null;
    contextUtilizationMean: number | null;
    evaluatedTestCases: number;
    totalSamples: number;
    failedSamples: number;
}

export interface ElementTypeCounts {
    truePositives: number;
    falsePositives: number;
    falseNegatives: number;
    trueNegatives: number;
}

export interface ElementTypeSummary extends ElementTypeCounts {
    displayName: string;
    precision: number;
    recall: number;
    f1Score: number;
    accuracy: number;
}

export interface TestCaseReport {
    type: "testCase";
    testCaseId: number;
    datasetId: number;
    testCaseName?: string;
    imageSrc: string;
    correctActivityIds: string[];
    falsePositiveIds: string[];
    falseNegativeIds: string[];
    expectedNamesWithIds: string[],
    actualNamesWithIds: string[];
    isSuccessful: boolean;
    result: { value: string; explanation?: string; reason?: string; classification?: GdprCategory[] }[];
    amountOfRetries: number | null;
    ragMetrics?: TestCaseRagMetrics | null;
    ragPromptContext?: string[] | null;
    perElementType?: Record<string, ElementTypeCounts>;
    warnings?: string[];
    markdown: string;
}

export interface EvaluationReportSummary {
    type: "summary";
    total: number;
    passed: number;
    failed: number;
    error: number;
    amountOfRetries: number | null;
    precision: number;
    recall: number;
    f1Score: number;
    accuracy: number;
    exactMatchAccuracy: number;
    totalTruePositives: number;
    totalFalsePositives: number;
    totalFalseNegatives: number;
    totalTrueNegatives: number;
    ragMetrics?: RagSummaryMetrics | null;
    perElementType?: Record<string, ElementTypeSummary>;
    perClassMetrics?: Partial<Record<string, PerClassMetricValues>>;
    markdown: string;
}

export interface EvaluationReportStepInfo {
    type: "stepInfo";
    currentTestCaseName: string;
    currentTestCaseId: number;
    currentTestCaseNumber: number;
    totalTestCases: number;
    markdown: string;
}

export interface EvaluationReportError {
    type: "error";
    testCaseId: number;
    datasetId?: number;
    testCaseName?: string;
    errorMessage: string;
    code?: string | null;
    markdown: string;
}

export interface EvaluationReportModelError {
    type: "modelError";
    totalTestCases: number;
    failedTestCases: number;
    errorMessage: string;
    code?: string | null;
    requestId?: string | null;
    markdown: string;
}

export interface EvaluationReportFatal {
    type: "fatal";
    errorMessage: string;
    code: string;
    requestId?: string | null;
    markdown: string;
}

export type EvaluationReport = EvaluationMetadataReport | TestCaseReport | EvaluationReportSummary | EvaluationReportStepInfo | EvaluationReportError | EvaluationReportModelError | EvaluationReportFatal;