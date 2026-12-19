"use client";

import { Prompt } from "@/models/dto/Prompt";
import { useEffect, useState } from "react";
import CreatePromptButton from "@/components/prompts/create-prompt-button";
import PromptLoadErrorToast from "@/components/prompts/prompt-load-error-toast";
import PromptList from "@/components/prompts/prompt-list";
import { DefaultPromptSelection, DefaultPromptSelectionOverview } from "@/models/dto/DefaultPromptSelectionOverview";
import getDefaultPromptSelectionOverview from "@/actions/get-default-prompt-selection-overview";
import DefaultPromptSelector from "@/components/prompts/default-prompt-selector";
import { useAuth } from "@/context/auth-context";
import { isPrivilegedGriplRole } from "@/lib/gripl-role";

interface PromptLibraryProps {
    initialPrompts: Prompt[] | null;
}

/**
 * Displays the prompt library page, containing a list of prompts and controls for selecting the default prompt version.
 * 
 * Manages the local prompt list after prompt creation, renaming, and deletion. It centrally coordinates prompt-version 
 * creation and prompt renaming, ensuring that only one operation of each kind is active at a time. It loads the compact 
 * default-selection overview only when prompts are available, and refreshes it after prompt or prompt-version mutations 
 * so the selector remains up to date.
 * 
 * @param {PromptLibraryProps} props - The prompts initially loaded from the backend, or null when loading failed.
 * @returns {JSX.Element} The rendered prompt library component.
 */
export default function PromptLibrary({ initialPrompts }: PromptLibraryProps) {
    const { griplRole } = useAuth();
    const canManage = isPrivilegedGriplRole(griplRole);
    const [prompts, setPrompts] = useState<Prompt[] | null>(initialPrompts);
    const [selectionOverview, setSelectionOverview] = useState<DefaultPromptSelectionOverview | null>(null);

    /**
     * Identifies the prompt for which a version is currently being created. A null value means no draft is active.
     * This state is passed through PromptList to all PromptItem components, which use it to determine whether to
     * render the CreatePromptVersionCard themselves or disable their create button.
     */
    const [promptIdWithVersionDraft, setPromptIdWithVersionDraft] = useState<number | null>(null);

    const [promptIdWithRenameDraft, setPromptIdWithRenameDraft] = useState<number | null>(null);

    async function refreshSelectionOverview() {
        if (prompts === null || prompts.length === 0) {
            setSelectionOverview(null);
            return;
        }

        try {
            const overview = await getDefaultPromptSelectionOverview();
            setSelectionOverview(overview);
        } catch (error) {
            console.error("Failed to load default prompt selection overview:", error);
            setSelectionOverview(null);
        }
    }

    useEffect(() => {
        refreshSelectionOverview();
    }, [prompts]);

    function handleDefaultSelectionChanged(defaultSelection: DefaultPromptSelection) {
        setSelectionOverview((currentOverview) => {
            if (currentOverview === null) {
                return null;
            }
            return { ...currentOverview, defaultSelection };
        });
    }

    function handlePromptCreated(newPrompt: Prompt) {
        setPrompts((currentPrompts) => (currentPrompts ? [...currentPrompts, newPrompt] : [newPrompt]));
    }

    function handlePromptDeleted(deletedPromptId: number) {
        setPrompts((currentPrompts) => currentPrompts?.filter(prompt => prompt.id !== deletedPromptId) ?? null);
        
        if (promptIdWithVersionDraft === deletedPromptId) {
            setPromptIdWithVersionDraft(null);
        }

        if (promptIdWithRenameDraft === deletedPromptId) {
            setPromptIdWithRenameDraft(null);
        }
    }

    function handleStartPromptRename(promptId: number): boolean {
        if (promptIdWithRenameDraft !== null) {
            return false; 
        }

        setPromptIdWithRenameDraft(promptId);
        return true;
    }

    function handleFinishPromptRename() {
        setPromptIdWithRenameDraft(null);
    }

    function handlePromptRenamed(promptId: number, newName: string) {
        setPrompts((currentPrompts) => 
            currentPrompts?.map(prompt => 
                prompt.id === promptId 
                    ? { ...prompt, name: newName } 
                    : prompt
            ) ?? null);
    }

    /**
     * This handler is passed through PromptList to all PromptItem components, which use it to signal 
     * the creation of a new prompt version.
     * 
     * @param promptId The ID of the prompt for which a version is created.
     * @returns {boolean} True if creation was reserved for the given prompt; false if another prompt already has an active version draft.
     */
    function handleStartVersionCreation(promptId: number): boolean {
        if (promptIdWithVersionDraft !== null) {
            return false; // Another version creation is already in progress, do not start a new one.
        }

        setPromptIdWithVersionDraft(promptId);
        return true;
    }

    /**
     * This handler is passed through PromptList to all PromptItem components, which use it to signal
     * the completion of a prompt version creation.
     */
    function handleFinishVersionCreation() {
        setPromptIdWithVersionDraft(null);
    }

    function handleVersionCreated() {
        refreshSelectionOverview();
    }

    function handleVersionDeleted() {
        refreshSelectionOverview();
    }

    return (
        <div className="h-full w-full p-6 overflow-y-auto">
            <div className="container mx-auto">
                <div className="mb-6 grid w-full grid-cols-[minmax(0,1fr)_178px_157px] items-start gap-x-2">
                    <div className="flex min-w-0 items-start justify-between gap-4">
                        <h2 className="font-bold text-3xl self-center">Prompt Library</h2>

                        {canManage && prompts !== null && selectionOverview !== null && (
                            <DefaultPromptSelector
                                prompts={prompts}
                                selectionOverview={selectionOverview}
                                onDefaultSelectionChanged={handleDefaultSelectionChanged} />
                        )}
                    </div>

                    <div />

                    {canManage && <CreatePromptButton
                        onPromptCreated={handlePromptCreated}
                        disabled={promptIdWithVersionDraft !== null} />
                    }

                </div>

                {prompts === null ? (
                    <>
                        <PromptLoadErrorToast />
                        <p className="text-muted-foreground">Prompts could not be loaded.</p>
                    </>
                ) : (
                    <PromptList
                        prompts={prompts}
                        promptIdWithVersionDraft={promptIdWithVersionDraft}
                        startVersionCreation={handleStartVersionCreation}
                        finishVersionCreation={handleFinishVersionCreation}
                        onPromptDeleted={handlePromptDeleted}
                        onVersionCreated={handleVersionCreated}
                        onVersionDeleted={handleVersionDeleted}
                        promptIdWithRenameDraft={promptIdWithRenameDraft}
                        startPromptRename={handleStartPromptRename}
                        finishPromptRename={handleFinishPromptRename}
                        onPromptRenamed={handlePromptRenamed}
                        defaultSelection={selectionOverview?.defaultSelection ?? null}
                        canManage={canManage}
                    />
                )}
            </div>
        </div >
    );
}