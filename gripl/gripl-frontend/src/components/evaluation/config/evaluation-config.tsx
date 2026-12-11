"use client";

import React, { JSX, useCallback, useEffect, useState } from "react";
import { Dataset } from "@/models/dto/Dataset";
import { EvaluationPromptConfiguration, MultiEvaluationRequest } from "@/models/dto/MultiEvaluationRequest";
import { useEvaluationConfig } from "@/hooks/evaluation/use-evaluation-config";
import { useYamlImportExport } from "@/hooks/evaluation/use-yaml-import-export";
import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import EvaluationConfigHeader from "@/components/evaluation/config/evaluation-config-header";
import EvaluationConfigDefaultSettings from "@/components/evaluation/config/evaluation-config-default-settings";
import EvaluationConfigDatasetSettings from "@/components/evaluation/config/evaluation-config-dataset-settings";
import EvaluationConfigModelsSettings from "@/components/evaluation/config/evaluation-config-models-settings";
import { nextLabel } from "@/lib/evaluation-config-utils";
import { Prompt } from "@/models/dto/Prompt";
import EvaluationConfigPromptSettings from "./evaluation-config-prompt-settings";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { YamlPromptConfiguration } from "@/models/evaluation/YamlPromptConfiguration";

const CONFIG_OPEN_KEY = "gripl.evaluation.configOpen";

interface EvaluationConfigCardMultiProps {
    className?: string;
    children?: JSX.Element;
    datasets: Dataset[];
    prompts: Prompt[];
    onPromptCreated: (createdPrompt: Prompt) => void;
    onMultiConfigChanged: (config: MultiEvaluationRequest) => void;
}

export default function EvaluationConfig({ className, children, datasets, prompts, onPromptCreated, onMultiConfigChanged }: EvaluationConfigCardMultiProps) {
    const config = useEvaluationConfig(datasets, onMultiConfigChanged);
    const showPromptSettings = config.effectiveDefaultEndpoint === "/gdpr/analysis/prompt-engineering";

    const [isComparisonPromptOpen, setIsComparisonPromptOpen] = useState(false);
    const [promptImportRevision, setPromptImportRevision] = useState(0);
    const [yamlPromptConfigurations, setYamlPromptConfigurations] = useState<Array<YamlPromptConfiguration | null>>([null, null]);

    const handlePrimaryPromptConfigChanged = useCallback((promptConfiguration: EvaluationPromptConfiguration | null) => {
        config.setPromptConfiguration(0, promptConfiguration);
    },
        [config.setPromptConfiguration]
    );

    const handleComparisonPromptConfigChanged = useCallback((promptConfiguration: EvaluationPromptConfiguration | null) => {
        config.setPromptConfiguration(1, promptConfiguration);
    },
        [config.setPromptConfiguration]
    );

    const { fileInputRef, onClickImportYaml, onFileChange, onClickExportYaml } = useYamlImportExport({
        availableEvaluationEndpoints: config.availableEvaluationEndpoints,
        effectiveDefaultEndpoint: config.effectiveDefaultEndpoint,
        models: config.models,
        selectedDatasets: config.selectedDatasets,
        experimentName: config.experimentName,
        seed: config.seed,
        maxConcurrent: config.maxConcurrent,
        repetitions: config.repetitions,
        useRag: config.useRag,
        ragMode: config.ragMode,
        evaluateRag: config.evaluateRag,
        activitiesOnly: config.activitiesOnly,
        prompts,
        yamlPromptConfigurations,
        setPromptConfigurations: (configurations) => {
            config.setPromptConfigurations(configurations);
            setIsComparisonPromptOpen(configurations.filter(Boolean).length > 1);
            setPromptImportRevision((revision) => revision + 1);
        },
        setYamlPromptConfigurations,
        setDefaultEndpointChoice: (v) => config.setDefaultEndpointChoice(v),
        setDefaultPresetEndpoint: config.setDefaultPresetEndpoint,
        setDefaultCustomEndpoint: config.setDefaultCustomEndpoint,
        setExperimentName: config.setExperimentName,
        setSeed: config.setSeed,
        setMaxConcurrent: config.setMaxConcurrent,
        setRepetitions: config.setRepetitions,
        setSelectedDatasets: config.setSelectedDatasets,
        setSelectedTestCaseIds: config.setSelectedTestCaseIds,
        setModels: config.setModels,
        setUseRag: config.setUseRag,
        setRagMode: config.setRagMode,
        setEvaluateRag: config.setEvaluateRag,
        setActivitiesOnly: config.setActivitiesOnly,
    });

    // Remembered across visits, so someone who only looks at results keeps the settings out of the way.
    const [isOpen, setIsOpen] = useState(true);
    useEffect(() => {
        if (localStorage.getItem(CONFIG_OPEN_KEY) === "false") setIsOpen(false);
    }, []);
    const toggleOpen = (open: boolean) => {
        setIsOpen(open);
        localStorage.setItem(CONFIG_OPEN_KEY, String(open));
    };

    return (
        <Collapsible open={isOpen} onOpenChange={toggleOpen}>
        <div className={`bg-background dark ${className ?? ""}`}>
            <div className="border-b border-border bg-card">
                <div className="container mx-auto px-6 py-4">
                    <div className="flex items-center justify-between">
                        <CollapsibleTrigger asChild>
                            <button type="button" className="flex items-center gap-3 text-left group"
                                    aria-label={isOpen ? "Collapse the evaluation settings" : "Expand the evaluation settings"}>
                                <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${isOpen ? "" : "-rotate-90"}`}/>
                                <div>
                                    <h1 className="text-2xl font-bold text-card-foreground group-hover:underline">Evaluation Config</h1>
                                    <p className="text-sm text-muted-foreground mt-1">
                                        {isOpen ? "Settings, datasets and models" : `${config.models.length} model(s), ${config.selectedDatasets.length} dataset(s) selected. Click to show the settings.`}
                                    </p>
                                </div>
                            </button>
                        </CollapsibleTrigger>
                        <EvaluationConfigHeader
                            fileInputRef={fileInputRef}
                            onFileChange={onFileChange}
                            onClickImportYaml={onClickImportYaml}
                            onClickExportYaml={onClickExportYaml}
                        />
                    </div>
                </div>
            </div>

            <div className={`container mx-auto px-6 space-y-8 ${isOpen ? "py-8" : "pt-4 pb-2"}`}>
                <CollapsibleContent className="space-y-8">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <EvaluationConfigDefaultSettings
                        availableEvaluationEndpoints={config.availableEvaluationEndpoints}
                        defaultEndpointChoice={config.defaultEndpointChoice}
                        defaultPresetEndpoint={config.defaultPresetEndpoint}
                        defaultCustomEndpoint={config.defaultCustomEndpoint}
                        experimentName={config.experimentName}
                        setExperimentName={config.setExperimentName}
                        seed={config.seed}
                        maxConcurrent={config.maxConcurrent}
                        repetitions={config.repetitions}
                        useRag={config.useRag}
                        ragMode={config.ragMode}
                        evaluateRag={config.evaluateRag}
                        activitiesOnly={config.activitiesOnly}
                        setDefaultEndpointChoice={config.setDefaultEndpointChoice}
                        setDefaultPresetEndpoint={config.setDefaultPresetEndpoint}
                        setDefaultCustomEndpoint={config.setDefaultCustomEndpoint}
                        setSeed={config.setSeed}
                        onMaxConcurrentChange={(v) => config.setMaxConcurrent(v)}
                        onRepetitionsChange={(v) => config.setRepetitions(v)}
                        setUseRag={config.setUseRag}
                        setRagMode={config.setRagMode}
                        setEvaluateRag={config.setEvaluateRag}
                        setActivitiesOnly={config.setActivitiesOnly}
                    />

                    <EvaluationConfigDatasetSettings
                        datasets={datasets}
                        selectedDatasets={config.selectedDatasets}
                        selectedTestCaseIds={config.selectedTestCaseIds}
                        onDatasetsChange={config.setSelectedDatasets}
                        onTestCasesChange={config.setSelectedTestCaseIds}
                    />
                </div>

                {showPromptSettings && (
                    <div className="flex flex-row gap-8">
                        <EvaluationConfigPromptSettings
                            instanceId="Prompt A"
                            title={isComparisonPromptOpen ? "Prompt A Settings" : "Prompt Settings"}
                            loadDefaultPrompt
                            prompts={prompts}
                            onPromptConfigChanged={handlePrimaryPromptConfigChanged}
                            onYamlPromptConfigChanged={(yamlConfiguration) => setYamlPromptConfigurations((current) => [yamlConfiguration, current[1] ?? null])}
                            onPromptCreated={onPromptCreated}
                            importedConfiguration={yamlPromptConfigurations[0]}
                            importRevision={promptImportRevision}
                            onAddPrompt={() => setIsComparisonPromptOpen(true)}
                            canAddPrompt={!isComparisonPromptOpen}
                        />

                        {isComparisonPromptOpen && (
                            <EvaluationConfigPromptSettings
                                instanceId="Prompt B"
                                title="Prompt B Settings"
                                prompts={prompts}
                                selectNewPromptOnMount={true}
                                onPromptConfigChanged={handleComparisonPromptConfigChanged}
                                onYamlPromptConfigChanged={(yamlConfiguration) => setYamlPromptConfigurations((current) => [current[0] ?? null, yamlConfiguration])}
                                onPromptCreated={onPromptCreated}
                                importedConfiguration={yamlPromptConfigurations[1]}
                                importRevision={promptImportRevision}
                                onRemove={() => {
                                    config.setPromptConfiguration(1, null);
                                    setIsComparisonPromptOpen(false);
                                }}
                            />
                        )}
                    </div>
                )}

                <EvaluationConfigModelsSettings
                    models={config.models}
                    effectiveDefaultEndpoint={config.effectiveDefaultEndpoint}
                    availableEvaluationEndpoints={config.availableEvaluationEndpoints}
                    addModel={config.addModel}
                    updateModel={config.updateModel}
                    duplicateModel={(id) => config.duplicateModel(id, nextLabel)}
                    removeModel={config.removeModel}
                />
                </CollapsibleContent>

                {children}
            </div>
        </div>
        </Collapsible>
    );
}
