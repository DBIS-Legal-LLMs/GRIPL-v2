import React from "react";
import {EvaluationMetadataReport, EvaluationReportSummary} from "@/models/dto/ReportData";
import EvaluationReportSummaryCardSingle from "./evaluation-report-summary-card-single";
import EvaluationReportSummaryCardMulti from "@/components/evaluation/evaluation-report-summary-card-multi";

type SingleProps = { 
    reportSummary: EvaluationReportSummary; 
    reportSummaries?: undefined; 
};

type MultiProps  = { 
    reportSummary?: undefined; 
    reportSummaries: Array<{
        promptLabel: string; 
        summary: EvaluationReportSummary 
    }>;
};

type CommonProps = {
    isMulticlass?: boolean;
    showExactMatchMetric?: boolean;
    showAccuracy?: boolean;
};
type Props = (SingleProps | MultiProps) & CommonProps;

export default function EvaluationReportSummaryCard(props: Props) {
    if ("reportSummaries" in props && props.reportSummaries) {
        return (
            <EvaluationReportSummaryCardMulti
                items={props.reportSummaries}
                isMulticlass={props.isMulticlass}
                showExactMatchMetric={props.showExactMatchMetric}
                showAccuracy={props.showAccuracy}
            />
        );
    }
    return (
        <EvaluationReportSummaryCardSingle
            reportSummary={(props as SingleProps).reportSummary}
            isMulticlass={props.isMulticlass}
            showExactMatchMetric={props.showExactMatchMetric}
            showAccuracy={props.showAccuracy}
        />
    );
}
