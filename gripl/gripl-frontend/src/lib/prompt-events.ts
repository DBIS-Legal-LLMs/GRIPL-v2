export const DEFAULT_PROMPT_CHANGED_EVENT = "gripl:default-prompt-changed";
export const DEFAULT_PROMPT_CHANGED_STORAGE_KEY = "gripl.default-prompt-changed";

export function notifyDefaultPromptChanged(): void {
    window.dispatchEvent(new Event(DEFAULT_PROMPT_CHANGED_EVENT));
    try {
        window.localStorage.setItem(DEFAULT_PROMPT_CHANGED_STORAGE_KEY, String(Date.now()));
    } catch {
        // Storage can be disabled; the same-tab event still updates the current view.
    }
}
