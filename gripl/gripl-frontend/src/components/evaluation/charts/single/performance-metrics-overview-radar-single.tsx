"use client"

import { Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from "recharts";
import { getEvaluationColors } from "@/lib/chart-colors";
import React, { useState } from "react";
import UniversalTooltip from "@/components/evaluation/charts/common/universal-tooltip";
import ChartContainer from "@/components/evaluation/charts/chart-container";
import { ChartItem } from "@/models/evaluation/PromptChartData";

export default function PerformanceMetricsOverviewRadarSingle({ item, showAccuracy = true, showExactMatchAccuracy = true }: { item: ChartItem[]; showAccuracy?: boolean; showExactMatchAccuracy?: boolean }) {
    getEvaluationColors();
    const isMulticlass = item.some(({ summary }) => Object.keys(summary.perClassMetrics ?? {}).length > 0);
    const [hiddenPrompts, setHiddenPrompts] = useState<Set<string>>(new Set());
    const promptColors = ["#2563eb", "#7e22ce"];
    const showAccuracyMetric = isMulticlass ? showExactMatchAccuracy : showAccuracy;
    const accuracyLabel = isMulticlass ? "Exact Match Accuracy" : "Accuracy";
    const metricLabels = [...(showAccuracyMetric ? [accuracyLabel] : []), "Precision", "Recall", "F1-Score"];
    const data = metricLabels.map((metric) => ({
        metric,
        ...Object.fromEntries(item.map(({ promptLabel, summary }) => [
            promptLabel,
            (metric === "Accuracy" || metric === "Exact Match Accuracy" ? (isMulticlass ? summary.exactMatchAccuracy : summary.accuracy) : metric === "Precision" ? summary.precision : metric === "Recall" ? summary.recall : summary.f1Score) * 100,
        ])),
    }));

    return <ChartContainer title="Performance Metrics Overview">
        <ResponsiveContainer width="100%" height={300}>
            <RadarChart data={data}>
                <PolarGrid />
                <PolarAngleAxis dataKey="metric" />
                <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fontSize: 12 }} tickFormatter={(value) => `${value}%`} />
                {item.map(({ promptLabel }, index) => {
                    const color = promptColors[index] ?? promptColors[0];
                    return <Radar key={promptLabel} name={promptLabel} dataKey={promptLabel} stroke={color} fill={color} fillOpacity={0.3} strokeWidth={2} hide={hiddenPrompts.has(promptLabel)} isAnimationActive={false} />;
                })}
                {item.length > 1 && <Legend onClick={(entry) => {
                    const label = String(entry.dataKey ?? entry.value ?? "");
                    if (!label) return;
                    setHiddenPrompts((previous) => {
                        const next = new Set(previous);
                        if (next.has(label)) {
                            next.delete(label);
                        } else {
                            next.add(label);
                        }
                        return next;
                    });
                }} />}
                <Tooltip content={<UniversalTooltip isPercentage={true} />} wrapperStyle={{ zIndex: 100 }} />
            </RadarChart>
        </ResponsiveContainer>
    </ChartContainer>
}
