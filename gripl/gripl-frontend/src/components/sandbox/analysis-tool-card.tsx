"use client"

import {Card, CardContent, CardDescription, CardHeader, CardTitle} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Download, FileText, RefreshCw} from "lucide-react";
import {useState} from "react";
import {AnalysisResponse, AnalysisResult} from "@/models/dto/AnalysisDto";
import {Spinner} from "@/components/ui/spinner";
import {Label} from "@/components/ui/label";
import {Input} from "@/components/ui/input";
import {PasswordInput} from "@/components/ui/input-password";
import {Separator} from "@/components/ui/separator";
import {LlmPropsOverride} from "@/models/dto/MultiEvaluationRequest";
import LlmBaseUrlDatalist from "@/components/datalist/llm-base-url-datalist";
import LlmModelNameDatalist from "@/components/datalist/llm-model-name-datalist";
import LlmApiKeyPlaceholderDatalist from "@/components/datalist/llm-api-key-placeholder-datalist";
import {GenerateRandomInput} from "@/components/ui/input-generate-random";
import {safeFloatOrNull} from "@/lib/evaluation-config-utils";
import {Switch} from "@/components/ui/switch";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {useToast} from "@/components/ui/toast";
import {extractErrorDetails, toErrorMessage} from "@/lib/http-error";
import GenericRegulatoryAnalysisButton from "@/components/sandbox/generic-regulatory-analysis-button";
import {useEffect} from "react";

const ANALYSIS_CONFIG_STORAGE_KEY = "gripl:analysis-tool-config";
const ANALYSIS_TIMEOUT_SECONDS = 300; // 5 minutes
const ANALYSIS_API_URL = process.env.NEXT_PUBLIC_API_BASE_URL
    ? `${process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")}/gdpr/analysis/prompt-engineering`
    : "/api/gdpr/analysis/prompt-engineering";

interface StoredAnalysisConfig {
    llmBaseUrl?: string;
    modelName?: string;
    apiKey?: string;
    seed?: number | null;
    temperature?: number | null;
    topP?: number | null;
    useRag?: boolean;
    searchMode?: string;
}

interface AnalysisToolCardProps {
    bpmnXml: string;
    analysisResult: AnalysisResult | null;
    setAnalysisResult: (result: AnalysisResult | null) => void;
}

export default function AnalysisToolCard({ bpmnXml, analysisResult, setAnalysisResult }: AnalysisToolCardProps) {

    const [llmBaseUrl, setLlmBaseUrl] = useState<string>("")
    const [modelName, setModelName] = useState<string>("")
    const [apiKey, setApiKey] = useState<string>("")
    const [seed, setSeed] = useState<number | null>(null)
    const [temperature, setTemperature] = useState<number | null>(null)
    const [topP, setTopP] = useState<number | null>(null)
    const [useRag, setUseRag] = useState<boolean>(false)
    const [searchMode, setSearchMode] = useState<string>("hybrid")
    const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false)
    const [hasRestoredConfig, setHasRestoredConfig] = useState<boolean>(false)

    const {showError} = useToast()

    useEffect(() => {
        try {
            const storedConfig = window.localStorage.getItem(ANALYSIS_CONFIG_STORAGE_KEY);
            if (storedConfig) {
                const config: StoredAnalysisConfig = JSON.parse(storedConfig);
                if (typeof config.llmBaseUrl === "string") setLlmBaseUrl(config.llmBaseUrl);
                if (typeof config.modelName === "string") setModelName(config.modelName);
                if (typeof config.apiKey === "string") setApiKey(config.apiKey);
                if (typeof config.seed === "number" || config.seed === null) setSeed(config.seed ?? null);
                if (typeof config.temperature === "number" || config.temperature === null) {
                    setTemperature(config.temperature ?? null);
                }
                if (typeof config.topP === "number" || config.topP === null) setTopP(config.topP ?? null);
                if (typeof config.useRag === "boolean") setUseRag(config.useRag);
                if (config.searchMode === "naive" || config.searchMode === "global" || config.searchMode === "hybrid") {
                    setSearchMode(config.searchMode);
                }
            }
        } catch (error) {
            console.error("Failed to restore analysis tool configuration:", error);
        } finally {
            setHasRestoredConfig(true);
        }
    }, [])

    useEffect(() => {
        if (!hasRestoredConfig) return;

        try {
            const config: StoredAnalysisConfig = {
                llmBaseUrl,
                modelName,
                apiKey,
                seed,
                temperature,
                topP,
                useRag,
                searchMode,
            };
            window.localStorage.setItem(ANALYSIS_CONFIG_STORAGE_KEY, JSON.stringify(config));
        } catch (error) {
            console.error("Failed to persist analysis tool configuration:", error);
        }
    }, [hasRestoredConfig, llmBaseUrl, modelName, apiKey, seed, temperature, topP, useRag, searchMode])

    function handleAnalyzeClick() {
        setAnalysisResult(null);
        setIsAnalyzing(true);

        const xmlBlob = new Blob([bpmnXml], { type: "application/xml" });
        const formData = new FormData();
        formData.append("bpmnFile", xmlBlob, "diagram.bpmn");

        const llmProps: LlmPropsOverride = {
            baseUrl: llmBaseUrl || null,
            modelName: modelName || null,
            apiKey: apiKey || null,
            timeoutSeconds: ANALYSIS_TIMEOUT_SECONDS,
            seed: seed || null,
            temperature: temperature || null,
            topP: topP || null
        }
        const jsonBlob = new Blob([JSON.stringify(llmProps)], { type: "application/json" });
        formData.append("llmProps", jsonBlob);
        formData.append("useRag", String(useRag));
        if (useRag) {
            formData.append("ragMode", searchMode);
        }

        fetch(ANALYSIS_API_URL, {
            method: "POST",
            headers: {
                Accept: "application/json"
            },
            body: formData
        } as RequestInit).then(async response => {
            if (!response.ok) {
                const details = await extractErrorDetails(response);
                throw new Error(details);
            }
            return response.json();
        }).then((data: AnalysisResponse) => {
            console.log("Analysis complete:", data);
            setIsAnalyzing(false);
            setAnalysisResult(data);
        }).catch(error => {
            console.error("Error during analysis:", error);
            setIsAnalyzing(false);
            showError("Failed to analyze the diagram", toErrorMessage(error));
        })
    }

    function handleDownloadResultClick() {
        if (!analysisResult) return;

        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(analysisResult, null, 2));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href", dataStr);
        downloadAnchorNode.setAttribute("download", "gripl-analysis-result.json");
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
    }

    return <Card className="max-w-80">
        <CardHeader>
            <CardTitle className="text-lg font-semibold">GRIPL Analysis Tool</CardTitle>
            <CardDescription>Analyze the given BPMN diagram for GDPR compliance using the specified LLM. Critical elements will be highlighted in the diagram.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col space-y-2">
            <div className="space-y-1">
                <Label>LLM Base URL</Label>
                <Input
                    type="text"
                    className="w-full"
                    placeholder="https://api.openai.com/v1"
                    value={llmBaseUrl}
                    onChange={(e) => setLlmBaseUrl(e.target.value)}
                    list="llm-base-urls"
                />
                <LlmBaseUrlDatalist id="llm-base-urls"/>
            </div>
            <div className="space-y-1">
                <Label>Model Name</Label>
                <Input
                    type="text"
                    className="w-full"
                    placeholder="gpt-3.5-turbo-0125"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    list="llm-model-names"
                />
                <LlmModelNameDatalist id="llm-model-names"/>
            </div>
            <div className="space-y-1">
                <Label>API Key</Label>
                <PasswordInput
                    className="w-full"
                    placeholder="sk-..."
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    list="llm-api-key-placeholders"
                />
                <LlmApiKeyPlaceholderDatalist id="llm-api-key-placeholders"/>
            </div>
            <div className="space-y-1">
                <Label>Seed</Label>
                <GenerateRandomInput id="seed" placeholder="Seed for reproducibility"
                                     length={8}
                                     value={seed || ""}
                                     alphabet={"0123456789"}
                                     onChange={(e) => setSeed(parseInt(e.target.value))}
                                     className="w-full"/>
            </div>
            <div className="space-y-2">
                <Label>Temperature</Label>
                <Input type="number" placeholder="1.0" value={temperature ?? ""}
                       onChange={(e) => setTemperature(safeFloatOrNull(e.target.value))}/>
            </div>
            <div className="space-y-2">
                <Label>Top P</Label>
                <Input type="number" placeholder="1.0" value={topP ?? ""}
                       onChange={(e) => setTopP(safeFloatOrNull(e.target.value))}/>
            </div>
            <div className="flex items-center space-x-2 pt-2">
                <Switch 
                    id="use-rag" 
                    checked={useRag} 
                    onCheckedChange={setUseRag} 
                />
                <Label htmlFor="use-rag" className="cursor-pointer">Use RAG for the Analysis</Label>
            </div>
            {useRag && (
                <div className="space-y-1 pt-2">
                    <Label>RAG Search Mode</Label>
                    <Select value={searchMode} onValueChange={setSearchMode}>
                        <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select search mode" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="naive">Naive</SelectItem>
                            <SelectItem value="local">Local</SelectItem>
                            <SelectItem value="global">Global</SelectItem>
                            <SelectItem value="hybrid">Hybrid</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            )}
            <div className="py-2">
                <Separator/>
            </div>
            <Button
                onClick={handleAnalyzeClick}
                variant="default"
                disabled={isAnalyzing || !bpmnXml}
            >
                <>{isAnalyzing ? <>
                    <Spinner className="text-white mr-2 h-4 w-4"/>
                    <span>Analyzing...</span>
                </> : <>
                    <FileText className="mr-2 h-4 w-4"/>
                    Analyze for GDPR
                </>}</>
            </Button>
            <GenericRegulatoryAnalysisButton
                bpmnXml={bpmnXml}
                setAnalysisResult={setAnalysisResult}
                llmProps={{
                    baseUrl: llmBaseUrl || null,
                    modelName: modelName || null,
                    apiKey: apiKey || null,
                    timeoutSeconds: ANALYSIS_TIMEOUT_SECONDS,
                    seed,
                    temperature,
                    topP,
                }}
            />
            <Button
                onClick={handleDownloadResultClick}
                variant="outline"
                disabled={!analysisResult || analysisResult.criticalElements.length === 0 || isAnalyzing}
            >
                <Download className="mr-2 h-4 w-4"/>
                Download Report (Json)
            </Button>
            <Button
                onClick={() => setAnalysisResult(null)}
                variant="outline"
                disabled={!analysisResult || analysisResult.criticalElements.length === 0 || isAnalyzing}
            >
                <RefreshCw className="mr-2 h-4 w-4"/>
                Clear Analysis Results
            </Button>
        </CardContent>
    </Card>
}