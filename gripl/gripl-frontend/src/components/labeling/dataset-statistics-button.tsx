"use client";

import { useEffect, useRef, useState } from "react";
import { ChartColumn, Download } from "lucide-react";
import DatasetStatisticsTable from "@/components/labeling/dataset-statistics-table";
import { buildDatasetStatisticsCsv } from "./dataset-statistics-csv";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { MultiSelect } from "@/components/ui/multi-select";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { extractErrorDetails, toErrorMessage } from "@/lib/http-error";
import type { Dataset } from "@/models/dto/Dataset";
import type { DatasetStatisticsReport } from "@/models/dto/DatasetStatistics";

async function postStatistics(path: string, body: string, signal: AbortSignal) {
    const response = await authenticatedFetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal,
    });
    if (!response.ok) throw new Error(await extractErrorDetails(response));
    return response;
}

function downloadFile(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SelectedReport({ body, perClass }: { body: string; perClass: boolean }) {
    const [report, setReport] = useState<DatasetStatisticsReport | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [downloading, setDownloading] = useState(false);
    const downloadRequest = useRef<AbortController | null>(null);
    const { showError } = useToast();

    useEffect(() => {
        const request = new AbortController();
        async function load() {
            try {
                const response = await postStatistics("/api/dataset/statistics", body, request.signal);
                const result: DatasetStatisticsReport = await response.json();
                if (!request.signal.aborted) setReport(result);
            } catch (cause) {
                if (!request.signal.aborted) setError(toErrorMessage(cause));
            }
        }
        void load();
        return () => {
            request.abort();
            downloadRequest.current?.abort();
        };
    }, [body, attempt]);

    async function download() {
        if (downloadRequest.current) return;
        const request = new AbortController();
        downloadRequest.current = request;
        setDownloading(true);
        try {
            const response = await postStatistics("/api/dataset/statistics/latex?perClass=" + perClass, body, request.signal);
            const blob = await response.blob();
            if (request.signal.aborted) return;
            downloadFile(blob, "dataset-statistics.tex");
        } catch (cause) {
            if (!request.signal.aborted) showError("Failed to download statistics", toErrorMessage(cause));
        } finally {
            downloadRequest.current = null;
            if (!request.signal.aborted) setDownloading(false);
        }
    }

    if (error !== null) {
        return (
            <div className="space-y-2">
                <p role="alert" className="text-sm text-destructive">{error}</p>
                <Button variant="outline" onClick={() => { setError(null); setAttempt(value => value + 1); }}>Retry</Button>
            </div>
        );
    }
    if (!report) return <p role="status" className="flex items-center gap-2 text-sm"><Spinner size="small" />Loading statistics…</p>;

    return (
        <div className="min-w-0 space-y-3">
            <DatasetStatisticsTable report={report} perClass={perClass} />
            <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={downloading} onClick={download}>
                    {downloading ? <Spinner size="small" /> : <Download />} Download LaTeX
                </Button>

                <Button
                    variant="outline"
                    onClick={() => {
                        const csv = buildDatasetStatisticsCsv(report, perClass);
                        const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
                        downloadFile(blob, "dataset-statistics.csv");
                    }}
                >
                    <Download /> Download CSV
                </Button>
            </div>
        </div>
    );
}

function DatasetSelection({ datasets }: { datasets: Dataset[] }) {
    const [selection, setSelection] = useState(() => datasets.map(ds => String(ds.id)));
    const [perClass, setPerClass] = useState(false);
    const body = JSON.stringify({ datasetIds: selection.map(Number) });

    return (
        <>
            <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                    <label className="text-sm font-medium" htmlFor="statistics-datasets">Datasets</label>
                    <MultiSelect id="statistics-datasets" options={datasets.map(ds => ({ value: String(ds.id), label: ds.name }))}
                        defaultValue={selection} onValueChange={setSelection}
                        placeholder="Select datasets" modalPopover maxCount={2} />
                </div>
                <Button variant={perClass ? "secondary" : "outline"} aria-pressed={perClass}
                    onClick={() => setPerClass(value => !value)}>Per class</Button>
            </div>
            {selection.length === 0
                ? <p className="text-sm text-muted-foreground">Select at least one dataset.</p>
                : <SelectedReport key={body} body={body} perClass={perClass} />}
        </>
    );
}

export default function DatasetStatisticsButton({ datasets }: { datasets: Dataset[] }) {
    const [open, setOpen] = useState(false);
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline"><ChartColumn />Dataset statistics</Button>
            </DialogTrigger>
            <DialogContent aria-describedby={undefined}
                className="max-h-[90vh] w-[96vw] min-w-0 max-w-6xl overflow-y-auto">
                <DialogHeader><DialogTitle>Dataset statistics</DialogTitle></DialogHeader>
                {open && (datasets.length > 0
                    ? <DatasetSelection datasets={datasets} />
                    : <p className="text-sm text-muted-foreground">No datasets available.</p>)}
            </DialogContent>
        </Dialog>
    );
}
