"use client";

import { Button } from "@/components/ui/button";
import React, { useEffect, useMemo, useState } from "react";
import {
    EvaluationMetadataReport,
    EvaluationReportError,
    EvaluationReportModelError,
    EvaluationReportFatal,
    EvaluationReportSummary,
    PromptInfo,
    TestCaseReport
} from "@/models/dto/ReportData";
import TestCaseReportCard from "@/components/evaluation/test-case-report/test-case-report-card";
import EvaluationReportSummaryCard from "@/components/evaluation/evaluation-report-summary-card";
import MetricsCharts from "@/components/evaluation/metrics-charts";
import { Spinner } from "@/components/ui/spinner";
import { MultiEvaluationRequest } from "@/models/dto/MultiEvaluationRequest";
import TestCaseErrorCard from "@/components/evaluation/test-case-report/test-case-error-card";
import ModelErrorCard from "@/components/evaluation/test-case-report/model-error-card";
import FatalErrorCard from "@/components/evaluation/fatal-error-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import EvaluationConfig from "@/components/evaluation/config/evaluation-config";
import { Dataset } from "@/models/dto/Dataset";
import { ChevronDown, FileText, Play, WifiOff } from "lucide-react";
import EvaluationRunList from "@/components/evaluation/evaluation-run-list";
import { isResumableRun } from "@/models/dto/EvaluationRun";
import TestcaseResultsStacked from "@/components/evaluation/charts/aggregated/testcase-results-stacked";
import { AggregatedChartItem, AggregatedPromptEvaluationResults } from "@/models/evaluation/AggregatedEvaluationResult";
import MetricChart from "@/components/evaluation/charts/aggregated/metric-chart";
import { useColors } from "@/components/evaluation/charts/common/color-context";
import MetricsTable from "@/components/evaluation/charts/aggregated/metrics-table";
import StatisticalTestResults from "@/components/evaluation/charts/aggregated/statistical-test-results";
import { calculateStatisticalTests, SIGNIFICANCE_LEVEL, type BootstrapConfusionCount } from "@/lib/statistical-test-utils";
import { useToast } from "@/components/ui/toast";
import { toErrorMessage } from "@/lib/http-error";
import { Prompt } from "@/models/dto/Prompt";
import { ChartItem } from "@/models/evaluation/PromptChartData";
import { classificationScopeLabels } from "@/models/dto/PromptVersion";
import ChartMenu from "@/components/evaluation/charts/common/chart-menu";
import { createLatexTable, downloadLatexTable, escapeLatex } from "@/lib/latex-export";
import { useEvaluationJob } from "@/components/providers/evaluation-job-provider";
import { computePromptAggregateStats, isMulticlassMetadata } from "@/lib/evaluation-report";
import {
    applyClassSelectionToSummary,
    ALL_CLASSES_FILTER,
    classOptions,
    isAllClassesSelected
} from "@/lib/evaluation-class-metrics";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

type ReportContext = {
    modelLabel: string;
    promptInfo?: PromptInfo | null;
    runNumber?: number;
}

type TestCaseResult = TestCaseReport & ReportContext;
type ErrorResult = EvaluationReportError & ReportContext;

type PromptSummaryMap = Map<string, EvaluationReportSummary>;
type ModelSummaryMap = Map<string, PromptSummaryMap>;
type RunSummaryMap = Map<number, ModelSummaryMap>;

type JsonSummaryPrompt = {
    promptLabel?: string;
    summary: EvaluationReportSummary;
};

type JsonSummaryEntry = {
    modelLabel?: string;
    label?: string;
    prompts?: JsonSummaryPrompt[];
    summary?: EvaluationReportSummary;
};

type JsonReport = {
    metadata?: EvaluationMetadataReport | null;
    testCasesByRun?: Record<string, TestCaseResult[]>;
    errorsByRun?: Record<string, ErrorResult[]>;
    modelErrorsByRun?: Record<string, (EvaluationReportModelError & { modelLabel: string })[]>;
    fatalErrorByRun?: Record<string, EvaluationReportFatal>;
    summariesByRun?: Record<string, JsonSummaryEntry[]>;
    colors?: Record<string, string>;
};

interface EvaluationPageProps {
    datasets: Dataset[];
    prompts: Prompt[];
    onPromptCreated: (createdPrompt: Prompt) => void;
}

export default function EvaluationPage({ datasets, prompts, onPromptCreated }: EvaluationPageProps) {
    const {
        evaluationRequest, setEvaluationRequest,
        metadata, setMetadata,
        testCasesByRun, setTestCasesByRun,
        summaryByRun: rawSummaryByRun, setSummaryByRun,
        currentStepInfos,
        errorsByRun, setErrorsByRun,
        modelErrorsByRun, setModelErrorsByRun,
        fatalError, setFatalError,
        isLoading,
        isFinished,
        isConnectionLost,
        setIsFinished,
        startEvaluation,
        run, resumeEvaluation, detachRun, attachToActiveRun,
    } = useEvaluationJob();

    const [selectedRun, setSelectedRun] = useState<number>(1);
    const [selectedModel, setSelectedModel] = useState<string | undefined>(undefined);
    const [selectedDataset, setSelectedDataset] = useState<string | undefined>(undefined);
    const [selectedClasses, setSelectedClasses] = useState<string[]>([ALL_CLASSES_FILTER]);

    // The provider attaches on its own mount, which can be before the user logged in.
    useEffect(() => {
        void attachToActiveRun();
    }, [attachToActiveRun]);

    const [currentSingleReport, setCurrentSingleReport] = useState<File | null>(null);

    const { colors, setColors } = useColors();
    const { showToast, showError } = useToast();

    function getPromptKey(promptInfo: PromptInfo | null | undefined): string {
        return promptInfo?.promptLabel ?? "Unknown";
    }

    function hasCompleteEvaluationConfiguration(request: MultiEvaluationRequest): boolean {
        if (request.models.length === 0 || request.datasets.length === 0 || (request.evaluationDataIds?.length ?? 0) === 0) {
            return false;
        }

        if (request.defaultEvaluationEndpoint !== "/gdpr/analysis/prompt-engineering") {
            return true;
        }

        return request.promptConfigurations.length > 0 && request.promptConfigurations.every((promptConfiguration) => {
            if (promptConfiguration.promptVersionId !== null && promptConfiguration.promptVersionId !== undefined) {
                return true;
            }

            const override = promptConfiguration.promptVersionOverride;
            return override !== null && override !== undefined &&
                override.template.trim().length > 0 &&
                override.classificationScope !== undefined &&
                override.classificationScope !== null;
        });
    }

    // Resetting the run/job state itself lives in the provider (so it survives
    // navigation); resetting which run tab is selected is page-local view state.
    const handleEvaluationStart = async () => {
        if (!evaluationRequest) return;

        if (!hasCompleteEvaluationConfiguration(evaluationRequest)) {
            showToast({
                title: "Evaluation settings are incomplete.",
                description: "Please provide all required settings before starting the evaluation.",
                variant: "info",
            });
            return;
        }

        setSelectedRun(1);
        await startEvaluation();
    };

    const testCases = useMemo(
        () => testCasesByRun.get(selectedRun) ?? [],
        [testCasesByRun, selectedRun]
    );

    const isMulticlassEvaluation = useMemo(
        () => isMulticlassMetadata(metadata, evaluationRequest?.defaultEvaluationEndpoint),
        [evaluationRequest, metadata]
    );

    const showExactMatchMetric = isMulticlassEvaluation && isAllClassesSelected(selectedClasses);
    const showClassSpecificMetrics = isMulticlassEvaluation && !isAllClassesSelected(selectedClasses);

    const summaryByRun = rawSummaryByRun;

    const summary = useMemo(() => {
        const rawSummary = summaryByRun.get(selectedRun) ?? new Map<string, PromptSummaryMap>();

        if (!isMulticlassEvaluation) {
            return rawSummary;
        }

        return new Map(
            Array.from(rawSummary.entries()).map(([label, promptSummaries]) => [
                label,
                new Map(
                    Array.from(promptSummaries.entries()).map(([promptLabel, modelSummary]) => [
                        promptLabel,
                        applyClassSelectionToSummary(modelSummary, selectedClasses)
                    ])
                )
            ])
        );
    }, [summaryByRun, selectedRun, isMulticlassEvaluation, selectedClasses]);
    const errors = useMemo(
        () => errorsByRun.get(selectedRun) || [],
        [errorsByRun, selectedRun]
    );

    const modelErrors = useMemo(
        () => modelErrorsByRun.get(selectedRun) || [],
        [modelErrorsByRun, selectedRun]
    );


    const involvedDatasets = useMemo(() => {
        const ids = new Set<number>();
        for (const tc of testCases) if (tc.datasetId != null) ids.add(tc.datasetId);
        for (const e of errors) if (e.datasetId != null) ids.add(e.datasetId);

        const nameById = new Map<number, string>();
        datasets.forEach((d) => nameById.set(d.id, d.name));
        metadata?.datasets.forEach((d) => nameById.set(d.id, d.name));

        const order = metadata?.datasets.map((d) => d.id) ?? [];
        return [...ids]
            .sort((a, b) => {
                const ia = order.indexOf(a);
                const ib = order.indexOf(b);
                if (ia !== -1 && ib !== -1) return ia - ib;
                if (ia !== -1) return -1;
                if (ib !== -1) return 1;
                return a - b;
            })
            .map((id) => ({ id, name: nameById.get(id) ?? `Dataset ${id}` }));
    }, [testCases, errors, metadata, datasets]);

    const aggregateStats = useMemo(
        () => computePromptAggregateStats(
            { metadata, testCasesByRun, summaryByRun, promptSummaryByRun: summaryByRun, errorsByRun, modelErrorsByRun, fatalErrorByRun: new Map() },
            isMulticlassEvaluation,
            selectedClasses,
        ),
        [metadata, testCasesByRun, summaryByRun, errorsByRun, modelErrorsByRun, isMulticlassEvaluation, selectedClasses]
    );

    const toggleClassSelection = (className: string, checked: boolean) => {
        setSelectedClasses((previous) => {
            const withoutAll = previous.filter((value) => value !== ALL_CLASSES_FILTER);

            if (checked) {
                return Array.from(new Set([...withoutAll, className]));
            }

            const next = withoutAll.filter((value) => value !== className);
            return next.length > 0 ? next : [ALL_CLASSES_FILTER];
        });
    };

    const readJsonReport = async (file: File): Promise<JsonReport> => {
        const parsed: unknown = JSON.parse(await file.text());
        if (parsed === null || typeof parsed !== "object") {
            throw new Error("The uploaded report must contain a JSON object.");
        }
        return parsed as JsonReport;
    };

    const getPromptLabelsFromReport = (report: JsonReport): string[] => {
        const labels = new Set<string>();
        const hasExplicitPromptLabel = report.metadata?.prompts?.some(
            (prompt: PromptInfo) => getPromptKey(prompt) !== "Unknown"
        ) ?? false;
        report.metadata?.prompts?.forEach((prompt: PromptInfo) => labels.add(getPromptKey(prompt)));
        Object.values(report.testCasesByRun ?? {}).flat().forEach((testCase) => {
            const label = getPromptKey(testCase.promptInfo ?? null);
            if (label !== "Unknown" || !hasExplicitPromptLabel) labels.add(label);
        });
        Object.values(report.errorsByRun ?? {}).flat().forEach((error) => {
            const label = getPromptKey(error.promptInfo ?? null);
            if (label !== "Unknown" || !hasExplicitPromptLabel) labels.add(label);
        });
        Object.values(report.summariesByRun ?? {}).flat().forEach((entry) => {
            if (Array.isArray(entry.prompts)) {
            entry.prompts.forEach((prompt) => {
                    const label = prompt.promptLabel ?? "Unknown";
                    if (label !== "Unknown" || !hasExplicitPromptLabel) labels.add(label);
                });
            }
        });
        return labels.size > 0 ? Array.from(labels) : ["Unknown"];
    };

    const parseReportState = (report: JsonReport) => {
        const promptLabels = getPromptLabelsFromReport(report);
        const promptLabel = promptLabels.length === 1 ? promptLabels[0] : undefined;
        const promptInfo = report.metadata?.prompts?.find(
            (prompt: PromptInfo) => getPromptKey(prompt) === promptLabel
        ) ?? (promptLabel && promptLabel !== "Unknown"
            ? { promptLabel, promptName: null, versionNumber: null, classificationScope: null, isOverride: false }
            : null);

        const addPromptInfo = <T extends { promptInfo?: PromptInfo | null }>(item: T): T => {
            if (!promptInfo || item.promptInfo && getPromptKey(item.promptInfo) !== "Unknown") return item;
            return { ...item, promptInfo };
        };

        const testCasesByRun = new Map<number, TestCaseResult[]>();
        for (const [runNum, cases] of Object.entries(report.testCasesByRun ?? {})) {
            testCasesByRun.set(Number(runNum), (cases as TestCaseResult[]).map(addPromptInfo));
        }

        const summaryByRun: RunSummaryMap = new Map();
        for (const [runNum, rawSummaries] of Object.entries(report.summariesByRun ?? {})) {
            const runSummaryMap: ModelSummaryMap = new Map();
            for (const entry of rawSummaries) {
                const modelLabel = entry.modelLabel ?? entry.label;
                if (!modelLabel) continue;

                if (Array.isArray(entry.prompts)) {
                    runSummaryMap.set(
                        modelLabel,
                        new Map(entry.prompts.map((prompt: { promptLabel?: string; summary: EvaluationReportSummary }) => [
                            prompt.promptLabel ?? "Unknown",
                            prompt.summary
                        ]))
                    );
                } else if (entry.summary) {
                    runSummaryMap.set(modelLabel, new Map([[promptLabel ?? "Unknown", entry.summary as EvaluationReportSummary]]));
                }
            }
            summaryByRun.set(Number(runNum), runSummaryMap);
        }

        const errorsByRun = new Map<number, ErrorResult[]>();
        for (const [runNum, errors] of Object.entries(report.errorsByRun ?? {})) {
            errorsByRun.set(Number(runNum), (errors as ErrorResult[]).map(addPromptInfo));
        }

        const modelErrorsByRun = new Map<number, (EvaluationReportModelError & { modelLabel: string })[]>();
        for (const [runNum, modelErrors] of Object.entries(report.modelErrorsByRun ?? {})) {
            modelErrorsByRun.set(Number(runNum), modelErrors);
        }

        const fatalErrorByRun = new Map<number, EvaluationReportFatal>();
        for (const [runNum, fatal] of Object.entries(report.fatalErrorByRun ?? {})) {
            fatalErrorByRun.set(Number(runNum), fatal);
        }

        return { metadata: report.metadata ?? null, testCasesByRun, summaryByRun, errorsByRun, modelErrorsByRun, fatalErrorByRun, colors: report.colors, promptLabels };
    };

    const getReportModelLabels = (report: ReturnType<typeof parseReportState>) => {
        const labels = new Set(report.metadata?.modelLabels ?? []);
        for (const cases of report.testCasesByRun.values()) cases.forEach((testCase) => labels.add(testCase.modelLabel));
        for (const errors of report.errorsByRun.values()) errors.forEach((error) => labels.add(error.modelLabel));
        for (const summaries of report.summaryByRun.values()) summaries.forEach((_, modelLabel) => labels.add(modelLabel));
        return Array.from(labels).sort();
    };

    const getReportDatasetIds = (report: ReturnType<typeof parseReportState>) => {
        const ids = new Set<number>();
        const datasets = report.metadata?.datasets as Array<{ id: number; name: string }> | undefined;
        datasets?.forEach((dataset) => ids.add(dataset.id));
        for (const cases of report.testCasesByRun.values()) cases.forEach((testCase) => ids.add(testCase.datasetId));
        for (const errors of report.errorsByRun.values()) errors.forEach((error) => {
            if (error.datasetId !== undefined) ids.add(error.datasetId);
        });
        return Array.from(ids).sort((first, second) => first - second);
    };

    const getReportRunNumbers = (report: ReturnType<typeof parseReportState>) => Array.from(new Set([
        ...report.testCasesByRun.keys(), ...report.summaryByRun.keys(), ...report.errorsByRun.keys()
    ])).sort((first, second) => first - second);

    const getReportCoverage = (report: ReturnType<typeof parseReportState>) => {
        const coverage = new Set<string>();
        for (const [runNumber, cases] of report.testCasesByRun.entries()) {
            cases.forEach((testCase) => coverage.add(`${runNumber}|${testCase.modelLabel}|${testCase.testCaseId}`));
        }
        for (const [runNumber, errors] of report.errorsByRun.entries()) {
            errors.forEach((error) => coverage.add(`${runNumber}|${error.modelLabel}|${error.testCaseId}`));
        }
        return Array.from(coverage).sort();
    };

    const hasDetailedModelConfiguration = (report: ReturnType<typeof parseReportState>) => {
        const metadata = report.metadata;
        return Boolean(
            metadata && Array.isArray(metadata.modelTemperatures) && Array.isArray(metadata.modelTopPs) &&
            metadata.modelTemperatures.length === metadata.modelLabels.length && metadata.modelTopPs.length === metadata.modelLabels.length
        );
    };

    const getModelConfiguration = (report: ReturnType<typeof parseReportState>) => {
        const metadata = report.metadata;
        const modelLabels = metadata!.modelLabels as string[];
        const modelTemperatures = metadata!.modelTemperatures as Array<number | undefined>;
        const modelTopPs = metadata!.modelTopPs as Array<number | undefined>;
        return modelLabels
            .map((label, index) => `${label}|${modelTemperatures[index] ?? "default"}|${modelTopPs[index] ?? "default"}`)
            .sort();
    };

    const getCompatibilityError = (first: ReturnType<typeof parseReportState>, second: ReturnType<typeof parseReportState>): string | null => {
        if (first.promptLabels.length !== 1 || second.promptLabels.length !== 1) return "Each uploaded report must contain exactly one prompt.";
        if (first.promptLabels[0] === second.promptLabels[0]) return "The uploaded reports must contain different prompts.";
        if (JSON.stringify(getReportModelLabels(first)) !== JSON.stringify(getReportModelLabels(second))) return "The reports use different models.";
        if (hasDetailedModelConfiguration(first) && hasDetailedModelConfiguration(second) &&
            JSON.stringify(getModelConfiguration(first)) !== JSON.stringify(getModelConfiguration(second))) {
            return "The reports use different model configurations.";
        }
        if (JSON.stringify(getReportDatasetIds(first)) !== JSON.stringify(getReportDatasetIds(second))) return "The reports use different datasets.";
        if (JSON.stringify(getReportRunNumbers(first)) !== JSON.stringify(getReportRunNumbers(second))) return "The reports contain different evaluation runs.";
        if (JSON.stringify(getReportCoverage(first)) !== JSON.stringify(getReportCoverage(second))) return "The reports contain different test cases or result coverage.";

        const firstRepetitions = first.metadata?.totalRepetitions ?? Math.max(...getReportRunNumbers(first), 1);
        const secondRepetitions = second.metadata?.totalRepetitions ?? Math.max(...getReportRunNumbers(second), 1);
        if (firstRepetitions !== secondRepetitions) return "The reports use different numbers of repetitions.";
        if (first.metadata?.totalTestCases !== undefined && second.metadata?.totalTestCases !== undefined && first.metadata.totalTestCases !== second.metadata.totalTestCases) {
            return "The reports contain different numbers of test cases.";
        }
        return null;
    };

    const mergeReportStates = (first: ReturnType<typeof parseReportState>, second: ReturnType<typeof parseReportState>): ReturnType<typeof parseReportState> => {
        const mergedTestCasesByRun = new Map<number, TestCaseResult[]>();
        const mergedSummaryByRun: RunSummaryMap = new Map();
        const mergedErrorsByRun = new Map<number, ErrorResult[]>();
        const mergedModelErrorsByRun = new Map<number, (EvaluationReportModelError & { modelLabel: string })[]>();
        const mergedFatalErrorByRun = new Map<number, EvaluationReportFatal>();
        const runNumbers = new Set([
            ...first.testCasesByRun.keys(), ...second.testCasesByRun.keys(),
            ...first.summaryByRun.keys(), ...second.summaryByRun.keys(),
            ...first.errorsByRun.keys(), ...second.errorsByRun.keys(),
            ...first.modelErrorsByRun.keys(), ...second.modelErrorsByRun.keys(),
            ...first.fatalErrorByRun.keys(), ...second.fatalErrorByRun.keys(),
        ]);

        for (const runNumber of runNumbers) {
            mergedTestCasesByRun.set(runNumber, [...(first.testCasesByRun.get(runNumber) ?? []), ...(second.testCasesByRun.get(runNumber) ?? [])]);
            mergedErrorsByRun.set(runNumber, [...(first.errorsByRun.get(runNumber) ?? []), ...(second.errorsByRun.get(runNumber) ?? [])]);
            mergedModelErrorsByRun.set(runNumber, [...(first.modelErrorsByRun.get(runNumber) ?? []), ...(second.modelErrorsByRun.get(runNumber) ?? [])]);
            const fatal = second.fatalErrorByRun.get(runNumber) ?? first.fatalErrorByRun.get(runNumber);
            if (fatal) mergedFatalErrorByRun.set(runNumber, fatal);
            const mergedModelSummaries: ModelSummaryMap = new Map();
            for (const source of [first.summaryByRun.get(runNumber), second.summaryByRun.get(runNumber)]) {
                source?.forEach((promptSummaries, modelLabel) => {
                    const current = mergedModelSummaries.get(modelLabel) ?? new Map<string, EvaluationReportSummary>();
                    promptSummaries.forEach((summary, promptLabel) => current.set(promptLabel, summary));
                    mergedModelSummaries.set(modelLabel, current);
                });
            }
            mergedSummaryByRun.set(runNumber, mergedModelSummaries);
        }

        const firstMetadata = first.metadata ?? second.metadata;
        const mergedMetadata = firstMetadata
            ? { ...firstMetadata, prompts: [...(first.metadata?.prompts ?? []), ...(second.metadata?.prompts ?? [])] }
            : null;
        return {
            metadata: mergedMetadata,
            testCasesByRun: mergedTestCasesByRun,
            summaryByRun: mergedSummaryByRun,
            errorsByRun: mergedErrorsByRun,
            modelErrorsByRun: mergedModelErrorsByRun,
            fatalErrorByRun: mergedFatalErrorByRun,
            colors: first.colors ?? second.colors,
            promptLabels: [...first.promptLabels, ...second.promptLabels],
        };
    };

    const applyReportState = (state: ReturnType<typeof parseReportState>) => {
        setMetadata(state.metadata);
        setTestCasesByRun(state.testCasesByRun);
        setSummaryByRun(state.summaryByRun);
        setErrorsByRun(state.errorsByRun);
        setModelErrorsByRun(state.modelErrorsByRun);
        setFatalError(state.fatalErrorByRun.values().next().value ?? null);
        if (state.colors) setColors(state.colors);
        setSelectedRun(1);
        setSelectedModel(undefined);
        setSelectedDataset(undefined);
        setIsFinished(true);
    };

    const applyUploadedReportFiles = async (files: File[]): Promise<ReturnType<typeof parseReportState> | null> => {
        try {
            const states = (await Promise.all(files.map(readJsonReport))).map(parseReportState);
            if (states.length === 1) {
                const state = states[0];
                if (!state) {
                    showError("Failed to load report", "Select one or two JSON reports.");
                    return null;
                }
                applyReportState(state);
                return state;
            }

            const firstState = states[0];
            const secondState = states[1];
            if (!firstState || !secondState) {
                showError("Failed to load report", "Select one or two JSON reports.");
                return null;
            }

            const compatibilityError = getCompatibilityError(firstState, secondState);
            if (compatibilityError) {
                showError("Reports are incompatible", compatibilityError);
                return null;
            }
            const mergedState = mergeReportStates(firstState, secondState);
            applyReportState(mergedState);
            return mergedState;
        } catch (err) {
            console.error("Failed to load report:", err);
            showError("Failed to load report", toErrorMessage(err));
            return null;
        }
    };

    const handleUploadJsonReport = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        // The uploaded report replaces the shown server-side run.
        detachRun();

        const state = await applyUploadedReportFiles([file]);
        if (state) {
            setCurrentSingleReport(state.promptLabels.length === 1 ? file : null);
        }
    };

    const handleUploadAnotherJsonReport = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file || !currentSingleReport) return;

        const state = await applyUploadedReportFiles([currentSingleReport, file]);
        if (state) {
            setCurrentSingleReport(null);
        }
    };

    const completedCount =
        Array.from(testCasesByRun.values()).reduce((sum, cases) => sum + cases.length, 0) +
        Array.from(errorsByRun.values()).reduce((sum, errs) => sum + errs.length, 0);

    const expectedEvaluationCount = useMemo(() => {
        const request = evaluationRequest;
        const modelCount = request?.models.length ?? 0;
        const repetitions = request?.repetitions ?? 1;

        const testCaseCount = metadata?.totalTestCases ?? currentStepInfos[0]?.totalTestCases ?? 0;

        if (!request || modelCount === 0 || testCaseCount === 0) {
            return run?.totalTestCases ?? testCaseCount;
        }

        const promptCount = request.promptConfigurations.length > 0
            ? request.promptConfigurations.length
            : 1;
        const promptEngineeringModels = request.models.filter((model) =>
            (model.evaluationEndpoint ?? request.defaultEvaluationEndpoint) === "/gdpr/analysis/prompt-engineering"
        ).length;
        const otherModels = modelCount - promptEngineeringModels;

        return Math.round(testCaseCount * repetitions * (otherModels + promptEngineeringModels * promptCount));
    }, [currentStepInfos, evaluationRequest, metadata?.totalTestCases, run?.totalTestCases]);

    const onUploadJsonReportClick = () => {
        document.getElementById("upload-json-report")?.click()
    };

    const onUploadAnotherJsonReportClick = () => {
        document.getElementById("upload-another-json-report")?.click();
    };

    const summariesByModel = useMemo(
        () => Array.from(summary.entries()).map(([label, s]) => ({ label, summary: s })),
        [summary]
    );

    const aggregatedChartItems = useMemo(
        () => aggregateStats ? flattenAggregatedStats(aggregateStats) : [],
        [aggregateStats]
    );

    const statisticalTestPromptLabels = useMemo(
        () => (metadata?.prompts ?? [])
            .map((prompt) => prompt.promptLabel)
            .filter((label): label is string => Boolean(label))
            .slice(0, 2),
        [metadata]
    );

    const bootstrapConfusionCounts = useMemo<BootstrapConfusionCount[]>(() => {
        const [promptA, promptB] = statisticalTestPromptLabels;
        const repetitions = metadata?.totalRepetitions ?? 1;
        if (!promptA || !promptB || !metadata?.modelLabels) return [];

        const rows: BootstrapConfusionCount[] = [];

        for (const modelLabel of metadata.modelLabels) {
            const testCaseIds = new Set<number>();
            for (const reports of testCasesByRun.values()) {
                reports
                    .filter((report) => report.modelLabel === modelLabel)
                    .forEach((report) => testCaseIds.add(report.testCaseId));
            }

            for (const testCaseId of testCaseIds) {
                const reportsByRunAndPrompt: Array<{
                    run: number;
                    prompt: string;
                    report: TestCaseReport;
                }> = [];
                let isComplete = true;

                for (let runNumber = 1; runNumber <= repetitions; runNumber += 1) {
                    const reports = testCasesByRun.get(runNumber) ?? [];
                    const errors = errorsByRun.get(runNumber) ?? [];

                    for (const promptLabel of [promptA, promptB]) {
                        const hasError = errors.some((error) =>
                            error.modelLabel === modelLabel &&
                            error.testCaseId === testCaseId &&
                            getPromptKey(error.promptInfo) === promptLabel
                        );
                        const report = reports.find((candidate) =>
                            candidate.modelLabel === modelLabel &&
                            candidate.testCaseId === testCaseId &&
                            getPromptKey(candidate.promptInfo) === promptLabel
                        );

                        if (hasError || !report) {
                            isComplete = false;
                        } else {
                            reportsByRunAndPrompt.push({
                                run: runNumber,
                                prompt: promptLabel,
                                report,
                            });
                        }
                    }
                }

                if (!isComplete) continue;

                for (const { run, prompt, report } of reportsByRunAndPrompt) {
                    rows.push({
                        model: modelLabel,
                        run,
                        testCase: testCaseId,
                        prompt,
                        tp: report.correctActivityIds.length,
                        fp: report.falsePositiveIds.length,
                        fn: report.falseNegativeIds.length,
                    });
                }
            }
        }

        return rows.sort((a, b) =>
            a.model.localeCompare(b.model) ||
            a.testCase - b.testCase ||
            a.run - b.run ||
            a.prompt.localeCompare(b.prompt)
        );
    }, [metadata, testCasesByRun, errorsByRun, statisticalTestPromptLabels]);

    const statisticalTestResults = useMemo(() => {
        if (!isFinished) {
            return [];
        }

        return calculateStatisticalTests(
            new Map([...testCasesByRun.entries()].map(([runNumber, reports]) => [
                runNumber,
                reports.map((report) => ({ ...report, promptLabel: getPromptKey(report.promptInfo) })),
            ])),
            new Map([...errorsByRun.entries()].map(([runNumber, errors]) => [
                runNumber,
                errors.map((error) => ({ ...error, promptLabel: getPromptKey(error.promptInfo) })),
            ])),
            metadata?.modelLabels ?? [],
            statisticalTestPromptLabels,
            metadata?.totalRepetitions ?? 1,
            SIGNIFICANCE_LEVEL
        );
    },
        [isFinished, testCasesByRun, errorsByRun, metadata, statisticalTestPromptLabels]
    );

    const handleDownloadMetadataLatex = () => {
        if (!metadata) return;

        const formatMultilineCell = (values: string[]) =>
            `\\parbox[t]{\\linewidth}{%
                ${values.map((value) => `\\hangindent=0.75em
                \\hangafter=1
                \\textbullet\\ ${escapeLatex(value)}`).join("\n\n                ")}
            }`;

        const rows = [
            ["Models", formatMultilineCell(metadata.modelLabels.map((label, index) =>
                `${label} (Temperature: ${metadata.modelTemperatures[index] ?? "Default"}, Top-P: ${metadata.modelTopPs?.[index] ?? "Default"})`
            ))],
            ["Prompts", formatMultilineCell((metadata.prompts ?? []).map((prompt) => {
                const promptLabel = prompt.promptLabel ?? prompt.promptName ?? "Unnamed Prompt";
                const details = [
                    prompt.promptName && !promptLabel?.toLowerCase().includes(prompt.promptName.toLowerCase())
                        ? prompt.promptName
                        : null,
                    prompt.versionNumber === null ? "Unsaved Prompt" : `Version ${prompt.versionNumber}${prompt.isOverride ? " (override)" : ""}`,
                    `Classification Scope: ${prompt.classificationScope ? classificationScopeLabels[prompt.classificationScope] : "Unknown"}`,
                ].filter((detail): detail is string => detail !== null);
                return `${promptLabel} (${details.join(", ")})`;
            }))],
            ["Datasets", escapeLatex(metadata.datasets.map((dataset) => dataset.name).join(", "))],
            ["Total Test Cases", metadata.totalTestCases],
            ["Total Runs", metadata.totalRepetitions ?? "-"],
            ["Seed", metadata.seed],
            ["Timestamp", new Date(metadata.timestamp).toLocaleString()],
        ].map(([key, value]) => `${escapeLatex(key)}
            &
            ${typeof value === "string" && value.startsWith("\\parbox") ? value : escapeLatex(value)}`);

        downloadLatexTable(
            createLatexTable(
                "Evaluation metadata",
                "tab:evaluation-metadata",
                `
        >{\\bfseries\\raggedright\\arraybackslash}p{3.0cm}
        >{\\raggedright\\arraybackslash}X
    `,
                "",
                rows,
                "bottom",
            ),
            "evaluation-metadata.tex",
        );
    };

    return (
        <div className="w-full">
            <section className="px-6 pt-6 container mx-auto">
                <h2 className="font-bold text-3xl mb-6">Evaluation</h2>
                <EvaluationConfig onMultiConfigChanged={setEvaluationRequest} datasets={datasets} prompts={prompts} onPromptCreated={onPromptCreated} className="mb-6">
                <>
                <div className="flex flex-row justify-between items-start flex-wrap mb-4 gap-4">
                    <div className="flex flex-row gap-4 flex-wrap">
                        <input id="upload-json-report" type="file" accept=".json" className="hidden" onChange={handleUploadJsonReport} />
                        <input id="upload-another-json-report" type="file" accept=".json" className="hidden" onChange={handleUploadAnotherJsonReport} />
                        <label htmlFor="upload-json-report">
                            <Button variant="secondary" onClick={onUploadJsonReportClick} disabled={isLoading} className="hover:cursor-pointer">
                                <span className="flex flex-row items-center gap-2">
                                    <FileText className="h-4 w-4" />
                                    Upload JSON Report
                                </span>
                            </Button>
                        </label>
                        <label htmlFor="upload-another-json-report">
                            <Button variant="secondary" onClick={onUploadAnotherJsonReportClick} disabled={isLoading || !currentSingleReport} className="hover:cursor-pointer">
                                <span className="flex flex-row items-center gap-2">
                                    <FileText className="h-4 w-4" />
                                    Upload another JSON Report
                                </span>
                            </Button>
                        </label>
                    </div>
                    <Button variant="default" disabled={isLoading || !evaluationRequest}
                        onClick={handleEvaluationStart} className="h-auto">
                        <>
                            {!isLoading && <Play className="h-4 w-4" />}
                            {!isLoading && "Start Evaluation"}
                            {isLoading && (
                                <div className="flex flex-row space-x-4">
                                    <Spinner className="h-4 w-4 text-foreground" />
                                    {currentStepInfos.length > 0 && (
                                        <div className="flex flex-row items-center space-x-4">
                                            <div className="flex flex-col justify-start overflow-y-auto">
                                                {currentStepInfos.map((info, idx) => (
                                                    <span key={`${info.modelLabel}-${info.runNumber}-stepinfo-${idx}`}
                                                        className="whitespace-nowrap">
                                                        [Run {info.runNumber}] [{info.modelLabel}] [{getPromptKey(info.promptInfo)}] Evaluating {info.currentTestCaseName}...
                                                    </span>
                                                ))}
                                            </div>
                                            <p>({completedCount} / {expectedEvaluationCount ?? "?"})</p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    </Button>
                </div>
                {run && isResumableRun(run.status) && (
                    <div className="mb-4 flex flex-row flex-wrap items-center gap-3 rounded-md border border-amber-500 p-3 text-sm">
                        <span>
                            {run.status === "CANCELLED" && "This evaluation was cancelled. "}
                            {run.status === "INTERRUPTED" && "This evaluation was interrupted by a server restart. "}
                            {run.status === "ERROR" && `This evaluation failed${run.errorMessage ? `: ${run.errorMessage}` : ""}. `}
                            {completedCount} of {expectedEvaluationCount ?? "?"} test cases are finished and shown below.
                        </span>
                        <Button variant="outline" size="sm" disabled={isLoading} onClick={() => resumeEvaluation(run.id)}>
                            <Play className="h-4 w-4"/> Resume
                        </Button>
                    </div>
                )}
                </>
            </EvaluationConfig>
            </section>

            <section className="px-6 container mx-auto">
                <EvaluationRunList/>
            </section>

            <section className="px-6 container mx-auto">
                <h2 className="text-2xl font-semibold mb-2">Complete Result Overview</h2>

                {fatalError && <FatalErrorCard fatal={fatalError} />}

                {isConnectionLost && !fatalError && (
                    <Card className="border-amber-500/50 bg-amber-500/10 mb-4">
                        <CardContent className="p-4 flex items-center gap-3 text-amber-700 dark:text-amber-400">
                            <WifiOff className="h-5 w-5 shrink-0" />
                            <span>The connection to the server was lost. Results received so far are shown below. Try reloading the page to reconnect.</span>
                        </CardContent>
                    </Card>
                )}
                {isMulticlassEvaluation && (
                    <div className="mb-4 flex flex-wrap items-center gap-3">
                        <span className="text-sm font-medium">Classification Filter:</span>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm" className="gap-2">
                                    {isAllClassesSelected(selectedClasses)
                                        ? "All"
                                        : `${selectedClasses.length} selected`}
                                    <ChevronDown className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                                <DropdownMenuLabel>Per-class Metrics</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuCheckboxItem
                                    checked={isAllClassesSelected(selectedClasses)}
                                    onCheckedChange={(checked) => {
                                        if (checked === true) {
                                            setSelectedClasses([ALL_CLASSES_FILTER]);
                                        }
                                    }}
                                >
                                    All
                                </DropdownMenuCheckboxItem>
                                {classOptions().map((className) => (
                                    <DropdownMenuCheckboxItem
                                        key={className}
                                        checked={!isAllClassesSelected(selectedClasses) && selectedClasses.includes(className)}
                                        onCheckedChange={(checked) => toggleClassSelection(className, checked === true)}
                                    >
                                        {className}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                )}
                {summariesByModel.length > 0 || metadata ? <>
                    {/* Metadata */}
                    <Card className="mb-6">
                        <CardHeader>
                            <div className="flex items-start justify-between">
                                <h3 className="text-xl font-semibold">Evaluation Metadata</h3>
                                <ChartMenu onDownloadLatex={handleDownloadMetadataLatex} />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <>{metadata && <CardDescription>
                                <table>
                                    <tbody>
                                        <tr>
                                            <td className="align-top">Models:</td>
                                            <td className="pl-4 pb-2">
                                                <div className="flex flex-wrap gap-2">
                                                    {metadata.modelLabels.map((label, index) => (
                                                        <div
                                                            key={label}
                                                            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-card border-2 text-secondary-foreground text-sm`}
                                                            style={{
                                                                borderColor: colors[label]
                                                            }}
                                                        >
                                                            <span className="font-medium">{label}</span>
                                                            <span className="text-muted-foreground">•</span>
                                                            <span>temp: {metadata.modelTemperatures[index] ?? "default"}</span>
                                                            <span className="text-muted-foreground">•</span>
                                                            <span>topP: {metadata.modelTopPs?.[index] ?? "default"}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td className="align-top">Prompts:</td>
                                            <td className="pl-4 pb-2">
                                                <div className="flex flex-wrap gap-2">
                                                    {(metadata.prompts ?? [])
                                                        .filter(
                                                            (prompt): prompt is PromptInfo & { promptLabel: string } =>
                                                                Boolean(prompt.promptLabel)
                                                        )
                                                        .map((prompt) => (
                                                            <div
                                                                key={`${prompt.promptLabel}-${prompt.versionNumber ?? "unknown"}`}
                                                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-card border text-secondary-foreground text-sm"
                                                            >
                                                                <span className="font-medium">{prompt.promptLabel}</span>
                                                                <span className="text-muted-foreground">•</span>
                                                                {prompt.versionNumber === null ? (
                                                                    <span>Unsaved Prompt</span>
                                                                ) : (
                                                                    <>
                                                                        {prompt.promptName &&
                                                                            !prompt.promptLabel
                                                                                .toLowerCase()
                                                                                .includes(prompt.promptName.toLowerCase()) && (
                                                                                <>
                                                                                    <span>{prompt.promptName}</span>
                                                                                    <span className="text-muted-foreground">•</span>
                                                                                </>
                                                                            )}

                                                                        <span>
                                                                            Version {prompt.versionNumber}
                                                                            {prompt.isOverride && " (override)"}
                                                                        </span>
                                                                    </>
                                                                )}
                                                                <span className="text-muted-foreground">•</span>
                                                                <span>
                                                                    Scope: {
                                                                        prompt.classificationScope
                                                                            ? classificationScopeLabels[prompt.classificationScope]
                                                                            : "Unknown"
                                                                    }
                                                                </span>
                                                            </div>
                                                        ))}
                                                </div>
                                            </td>
                                        </tr>
                                        <tr><td>Datasets:</td><td className="pl-4">{metadata.datasets.map(d => d.name).join(", ")}</td></tr>
                                        <tr><td>Total Test Cases:</td><td className="pl-4">{metadata.totalTestCases}</td></tr>
                                        {metadata.totalRepetitions && metadata.totalRepetitions >= 1 && <tr><td>Total Runs:</td><td className="pl-4">{metadata.totalRepetitions}</td></tr>}
                                        <tr><td>Seed:</td><td className="pl-4">{metadata.seed}</td></tr>
                                        <tr><td>Timestamp:</td><td className="pl-4">{new Date(metadata.timestamp).toLocaleString()}</td></tr>
                                    </tbody>
                                </table>
                            </CardDescription>}</>
                        </CardContent>
                    </Card>
                    {aggregateStats && metadata && metadata.totalRepetitions && <h2 className="text-2xl font-semibold mb-2">Aggregated Results Across  {metadata.totalRepetitions} Runs</h2>}
                    <div className="space-y-6 mb-8">
                        {/* Aggregate Statistics across all runs */}
                        {aggregateStats && metadata && metadata.totalRepetitions && metadata.totalRepetitions >= 1 && (<>
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <MetricChart
                                    title="Precision"
                                    description="Precision (mean ± SD)"
                                    metricKey="avgPrecision"
                                    stdKey="stdPrecision"
                                    items={aggregatedChartItems}
                                />
                                <MetricChart
                                    title="Recall"
                                    description="Recall (mean ± SD)"
                                    metricKey="avgRecall"
                                    stdKey="stdRecall"
                                    items={aggregatedChartItems}
                                />
                                <MetricChart
                                    title="F1-Score"
                                    description="F1-Score (mean ± SD)"
                                    metricKey="avgF1Score"
                                    stdKey="stdF1Score"
                                    items={aggregatedChartItems}
                                />
                                {(!isMulticlassEvaluation || showExactMatchMetric) && (
                                    <MetricChart
                                        title={isMulticlassEvaluation ? "Exact Match Accuracy" : "Accuracy"}
                                        description={isMulticlassEvaluation ? "Exact Match Accuracy (mean ± SD)" : "Accuracy (mean ± SD)"}
                                        metricKey={isMulticlassEvaluation ? "avgExactMatchAccuracy" : "avgAccuracy"}
                                        stdKey={isMulticlassEvaluation ? "stdExactMatchAccuracy" : "stdAccuracy"}
                                        items={aggregatedChartItems}
                                    />
                                )}
                            </div>
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <TestcaseResultsStacked items={aggregatedChartItems} repetisions={metadata.totalRepetitions} />
                                <MetricChart
                                    title="Retries"
                                    description="Number of retries accross 25 test cases (mean ± SD)"
                                    metricKey="avgAmountOfRetries"
                                    stdKey="stdAmountOfRetries"
                                    items={aggregatedChartItems}
                                    xAxisMaxOffset={2}
                                />
                            </div>
                            <MetricsTable
                                aggregatedEvaluationResults={aggregateStats}
                                showAccuracy={!isMulticlassEvaluation && !showClassSpecificMetrics}
                                showExactMatchAccuracy={isMulticlassEvaluation && showExactMatchMetric} />
                            {isFinished && (
                                <StatisticalTestResults
                                    results={statisticalTestResults}
                                    alpha={SIGNIFICANCE_LEVEL}
                                    promptLabels={statisticalTestPromptLabels}
                                    bootstrapData={bootstrapConfusionCounts}
                                />
                            )}
                            {aggregatedChartItems.some((item) => item.metrics.ragRunsCounted > 0) && (
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                    <MetricChart
                                        title="Context Utilization"
                                        description="Context Utilization (mean ± SD)"
                                        metricKey="avgContextUtilization"
                                        stdKey="stdContextUtilization"
                                        items={aggregatedChartItems}
                                    />
                                    <MetricChart
                                        title="Faithfulness"
                                        description="Faithfulness (mean ± SD)"
                                        metricKey="avgFaithfulness"
                                        stdKey="stdFaithfulness"
                                        items={aggregatedChartItems}
                                    />
                                </div>
                            )}
                        </>)}
                    </div>
                </> : <Card className="p-4 mb-4">
                    <p className="text-muted-foreground">No results yet. Start an evaluation to see results here.</p>
                </Card>}

                {metadata && metadata.totalRepetitions && metadata.totalRepetitions >= 1 && (
                    <>
                        <h2 className="text-2xl font-semibold mb-2">Results by Run</h2>
                        <Tabs value={selectedRun.toString()} onValueChange={(v) => setSelectedRun(parseInt(v))} className="w-full mb-6">
                            <TabsList className="w-full h-12 sticky top-0 z-20 mb-4">
                                {Array.from({ length: metadata.totalRepetitions }, (_, i) => i + 1).map((runNum) => (
                                    <TabsTrigger value={runNum.toString()} key={`run-${runNum}-trigger`}>
                                        Run {runNum}
                                    </TabsTrigger>
                                ))}
                            </TabsList>

                            {Array.from({ length: metadata.totalRepetitions }, (_, i) => i + 1).map((runNum) => (
                                <TabsContent value={runNum.toString()} key={`run-${runNum}-content`}>
                                    {!summaryByRun.get(runNum) && !testCasesByRun.get(runNum) && !errorsByRun.get(runNum) && !modelErrorsByRun.get(runNum) && (
                                        <Card className="p-4 text-muted-foreground mb-4">
                                            No results yet for Run {runNum}. Start an evaluation to see results here.
                                        </Card>
                                    )}

                                    {summaryByRun.get(runNum) && (
                                        <div className="space-y-6 mb-6">
                                            <MetricsCharts
                                                scope="all-models"
                                                reportSummaries={flattenPromptSummaries(summaryByRun.get(runNum) ?? new Map())}
                                                showAccuracy={!isMulticlassEvaluation && !showClassSpecificMetrics}
                                                showExactMatchAccuracy={isMulticlassEvaluation && showExactMatchMetric} />
                                        </div>
                                    )}

                                    <h2 className="text-2xl font-semibold mb-2">Results by
                                        Model{metadata && metadata.totalRepetitions && metadata.totalRepetitions > 1 ? ` (Run ${selectedRun})` : ""}</h2>
                                    <Tabs className="w-full" value={selectedModel || metadata?.modelLabels?.[0]} onValueChange={setSelectedModel}>
                                        <TabsList className="w-full h-12 sticky top-12 z-10 mb-4">
                                            {metadata?.modelLabels.map?.((label) => (
                                                <TabsTrigger value={label} key={`${label}-trigger`}>
                                                    {label}
                                                </TabsTrigger>
                                            ))}
                                        </TabsList>

                                        {metadata?.modelLabels.map?.((label) => {
                                            const modelSummary = summary.get(label);
                                            const modelChartItems = modelSummary
                                                ? Array.from(modelSummary.entries()).map(
                                                    ([promptLabel, promptSummary]) => ({
                                                        modelLabel: label,
                                                        promptLabel,
                                                        summary: promptSummary,
                                                    })
                                                )
                                                : [];
                                            const modelErrorForLabel = modelErrors.find((me) => me.modelLabel === label);

                                            return (
                                                <TabsContent value={label} key={`${label}-content`}>
                                                    {modelErrorForLabel && (
                                                        <div className="mb-4">
                                                            <ModelErrorCard modelError={modelErrorForLabel} />
                                                        </div>
                                                    )}

                                                    {!modelSummary && !modelErrorForLabel && !testCases.some((tc) => tc.modelLabel === label) && !errors.some((e) => e.modelLabel === label) && (
                                                        <Card className="p-4 text-muted-foreground mb-4">
                                                            No results yet for model <strong>{label}</strong>. Start an
                                                            evaluation to see results here.
                                                        </Card>
                                                    )}

                                                    {modelSummary && (
                                                        <div className="space-y-6 mb-6">
                                                            <EvaluationReportSummaryCard
                                                                reportSummaries={Array.from(modelSummary.entries()).map(
                                                                    ([promptLabel, summary]) => ({ promptLabel, summary })
                                                                )}
                                                                isMulticlass={isMulticlassEvaluation}
                                                                showExactMatchMetric={showExactMatchMetric}
                                                                showAccuracy={!showClassSpecificMetrics}
                                                            />
                                                            <MetricsCharts
                                                                scope="single-model"
                                                                reportSummaries={modelChartItems}
                                                                showAccuracy={!isMulticlassEvaluation && !showClassSpecificMetrics}
                                                                showExactMatchAccuracy={isMulticlassEvaluation && showExactMatchMetric}
                                                            />
                                                        </div>
                                                    )}

                                                    <h2 className="text-2xl font-semibold mb-2">Test Case Results for {label}</h2>
                                                    <Tabs className="w-full" value={selectedDataset || (involvedDatasets[0] ? `dataset-${involvedDatasets[0].id}` : undefined)}
                                                        onValueChange={setSelectedDataset}>
                                                        <TabsList className="w-full h-12 sticky top-24 z-30 mb-4">
                                                            {involvedDatasets.map((dataset) => (
                                                                <TabsTrigger value={`dataset-${dataset.id}`}
                                                                    key={`dataset-${dataset.id}-trigger`}>
                                                                    {dataset.name}
                                                                </TabsTrigger>
                                                            ))}
                                                        </TabsList>

                                                        {involvedDatasets.map((dataset) => (
                                                            <TabsContent value={`dataset-${dataset.id}`}
                                                                key={`dataset-${dataset.id}-content`}>
                                                                <div className="flex flex-col space-y-4 pb-6">
                                                                    {Array.from(
                                                                        testCases
                                                                            .filter(
                                                                                (testCase) =>
                                                                                    testCase.modelLabel === label &&
                                                                                    testCase.datasetId === dataset.id
                                                                            )
                                                                            .reduce((groups, report) => {
                                                                                const reports = groups.get(report.testCaseId) ?? [];

                                                                                groups.set(report.testCaseId, [
                                                                                    ...reports,
                                                                                    {
                                                                                        promptLabel: report.promptInfo?.promptLabel ?? "Unknown",
                                                                                        report,
                                                                                    },
                                                                                ]);

                                                                                return groups;
                                                                            }, new Map<number, Array<{
                                                                                promptLabel: string;
                                                                                report: TestCaseResult;
                                                                            }>>())
                                                                            .entries()
                                                                    )
                                                                        .sort(([firstTestCaseId], [secondTestCaseId]) =>
                                                                            firstTestCaseId - secondTestCaseId
                                                                        )
                                                                        .map(([testCaseId, reports]) => (
                                                                            <div key={`${label}-${dataset.id}-${testCaseId}`}>
                                                                                <TestCaseReportCard reports={reports} />
                                                                            </div>
                                                                        ))}
                                                                </div>

                                                                {errors.filter((error) => error.modelLabel === label && error.datasetId === dataset.id).length > 0 && (
                                                                    <div className="flex flex-col space-y-4 pb-4">
                                                                        {errors
                                                                            .filter((error) => error.modelLabel === label && error.datasetId === dataset.id)
                                                                            .map((e, idx) => (
                                                                                <div
                                                                                    key={`${e.modelLabel}-${e.testCaseId}-${idx}`}>
                                                                                    <TestCaseErrorCard error={e} />
                                                                                </div>
                                                                            ))}
                                                                    </div>
                                                                )}
                                                            </TabsContent>
                                                        ))}
                                                    </Tabs>
                                                </TabsContent>
                                            );
                                        })}
                                    </Tabs>
                                </TabsContent>
                            ))}
                        </Tabs>
                    </>
                )}
            </section>
        </div>
    );
}

function flattenPromptSummaries(summaries: ModelSummaryMap): ChartItem[] {
    return Array.from(summaries.entries()).flatMap(
        ([modelLabel, promptSummaries]) =>
            Array.from(promptSummaries.entries()).map(
                ([promptLabel, summary]) => ({
                    modelLabel,
                    promptLabel,
                    summary,
                })
            )
    );
}

function flattenAggregatedStats(summaries: AggregatedPromptEvaluationResults): AggregatedChartItem[] {
    return Object.entries(summaries).flatMap(([modelLabel, promptMetrics]) =>
        Object.entries(promptMetrics).map(([promptLabel, metrics]) => ({
            modelLabel,
            promptLabel,
            metrics,
        }))
    );
}
