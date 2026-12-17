import { GDPR_CATEGORIES, toBackendGdprProcessingClass } from "@/models/GdprCategory";
import type { CountSummary, DatasetStatistics, DatasetStatisticsReport } from "@/models/dto/DatasetStatistics";

interface Metric {
    label: string;
    summary: (stats: DatasetStatistics) => CountSummary;
}

const structuralMetrics: Metric[] = [
    { label: "Data objects", summary: s => s.dataObjects },
    { label: "Data associations", summary: s => s.dataAssociations },
    { label: "Events", summary: s => s.events },
    { label: "Gateways", summary: s => s.gateways },
    { label: "Pools", summary: s => s.pools },
    { label: "Lanes", summary: s => s.lanes },
    { label: "Message flows", summary: s => s.messageFlows },
    { label: "Annotations", summary: s => s.annotations },
];

const criticalMetric: Metric = { label: "Activities (critical)", summary: s => s.criticalActivities };
const classMetrics: Metric[] = GDPR_CATEGORIES.map(category => ({
    label: category.label,
    summary: s => s.perClass[toBackendGdprProcessingClass(category.value)],
}));

export function getDatasetStatisticsRows(report: DatasetStatisticsReport, perClass: boolean) {
    const columns = report.datasets.map(dataset => ({
        key: String(dataset.datasetId), name: dataset.datasetName, stats: dataset.statistics,
    }));
    if (report.total) columns.push({ key: "total", name: "Total", stats: report.total });

    const labelMetrics = perClass ? classMetrics : [criticalMetric];
    const totals: { label: string; value: (stats: DatasetStatistics) => number }[] = [
        { label: "Test cases (total)", value: s => s.testCasesTotal },
        { label: "Test cases (de)", value: s => s.testCasesDe },
        { label: "Test cases (en)", value: s => s.testCasesEn },
        { label: "Activities", value: s => s.activities.total },
        ...labelMetrics.map(({ label, summary }) => ({
            label, value: (s: DatasetStatistics) => summary(s).total,
        })),
    ];
    const distributions: Metric[] = [
        { label: "Activities (total)", summary: s => s.activities },
        ...labelMetrics,
        ...structuralMetrics,
    ];


    return { columns, totals, distributions };
}