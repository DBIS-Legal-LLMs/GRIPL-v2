import {EvaluationDataMeta} from "@/models/dto/EvaluationData";
import DatasetListItem from "@/components/labeling/dataset-list-item";
import {Dataset} from "@/models/dto/Dataset";

interface DatasetListProps {
    datasets: Dataset[];
    evaluationMetadata: EvaluationDataMeta[];
    className?: string;
}

export default function DatasetList({ datasets, evaluationMetadata, className }: DatasetListProps) {
    return <div className={`h-full flex flex-col justify-start gap-4 pb-4 ${className}`}>
        { datasets.map(dataset =>
            <DatasetListItem
                dataset={dataset}
                datasets={datasets}
                evaluationMetadata={evaluationMetadata.filter(meta => meta.datasetId == dataset.id)}
                key={`${dataset.id}-dataset-list-item`}
            />
        )}
    </div>
}