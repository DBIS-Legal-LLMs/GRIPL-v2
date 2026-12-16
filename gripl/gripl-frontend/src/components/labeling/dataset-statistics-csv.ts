import type { DatasetStatisticsReport } from "@/models/dto/DatasetStatistics";
import { getDatasetStatisticsRows } from "./dataset-statistics-rows";

function csvCell(value: string | number | null): string {
    if (value === null) return "";
    if (typeof value === "number") return String(value).replace(".", ",");

    // Keep user-defined dataset names as text when opened in a spreadsheet.
    const text = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
    return `"${text.replace(/"/g, '""')}"`;
}

export function buildDatasetStatisticsCsv(
    report: DatasetStatisticsReport,
    perClass: boolean,
): string {
    const { columns, totals, distributions } = getDatasetStatisticsRows(report, perClass);

    const rows: (string | number | null)[][] = [
        ["Metric", "Statistic", ...columns.map(column => column.name)],
    ];

    for (const row of totals) {
        rows.push([row.label, "Total", ...columns.map(column => row.value(column.stats))]);
    }

    for (const row of distributions) {
        const summaries = columns.map(column => row.summary(column.stats));
        rows.push([row.label, "Mean", ...summaries.map(summary => summary.mean)]);
        rows.push([row.label, "SD", ...summaries.map(summary => summary.standardDeviation)]);
    }

    return rows.map(row => row.map(csvCell).join(";")).join("\r\n");
}