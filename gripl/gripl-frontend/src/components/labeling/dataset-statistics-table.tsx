import { Fragment } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { getDatasetStatisticsRows } from "./dataset-statistics-rows";
import type { DatasetStatisticsReport } from "@/models/dto/DatasetStatistics";



const rowHeading = "sticky left-0 z-10 bg-background px-3 py-2 text-left font-medium whitespace-nowrap";
const valueCell = "whitespace-nowrap px-3 py-2 text-right tabular-nums";
const format = (value: number | null) => value == null ? "—" : value.toFixed(2);

export default function DatasetStatisticsTable({ report, perClass }: {
    report: DatasetStatisticsReport;
    perClass: boolean;
}) {
    const { columns, totals, distributions } = getDatasetStatisticsRows(report, perClass);
    return (
        <Table>
            <caption className="sr-only">Dataset totals, means and sample standard deviations per test case</caption>
            <TableHeader>
                <TableRow>
                    <TableHead scope="col" className={rowHeading}>Metric</TableHead>
                    {columns.map(col => (
                        <TableHead key={col.key} scope="colgroup" colSpan={2}
                            className="min-w-32 max-w-64 break-words px-3 py-2 text-center font-semibold">
                            {col.name}
                        </TableHead>
                    ))}
                </TableRow>
            </TableHeader>
            <TableBody>
                {totals.map(row => (
                    <TableRow key={row.label}>
                        <th scope="row" className={rowHeading}>{row.label}</th>
                        {columns.map(col => (
                            <TableCell key={col.key} colSpan={2} className="px-3 py-2 text-center tabular-nums">
                                {row.value(col.stats)}
                            </TableCell>
                        ))}
                    </TableRow>
                ))}
                <TableRow className="bg-muted/50">
                    <th scope="row" className={rowHeading}>Per test case</th>
                    {columns.map(col => (
                        <Fragment key={col.key}>
                            <TableHead scope="col" className={valueCell}>Mean</TableHead>
                            <TableHead scope="col" className={valueCell}>
                                <abbr title="Sample standard deviation">SD</abbr>
                            </TableHead>
                        </Fragment>
                    ))}
                </TableRow>
                {distributions.map(row => (
                    <TableRow key={row.label}>
                        <th scope="row" className={rowHeading}>{row.label}</th>
                        {columns.map(col => {
                            const summary = row.summary(col.stats);
                            return (
                                <Fragment key={col.key}>
                                    <TableCell className={valueCell}>{format(summary.mean)}</TableCell>
                                    <TableCell className={valueCell}>{format(summary.standardDeviation)}</TableCell>
                                </Fragment>
                            );
                        })}
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
