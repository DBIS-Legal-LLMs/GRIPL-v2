const PASSWORD_POLICY_MESSAGE =
    "Your password does not meet the requirements. It must be at least 8 characters long and include an uppercase letter, a lowercase letter, a digit, and a special character.";

// Walk an error payload and return the deepest human-readable message.
// Handles flat ({message}), nested ({error: {message}}), and bodies whose
// message field is *itself* a stringified JSON error (common when one service
// proxies another's error, e.g. our backend forwarding the LLM provider's body).
function digMessage(value: unknown, depth = 0): string | undefined {
    if (depth > 5) return undefined;

    if (typeof value === "string") {
        const trimmed = value.trim();
        // If the string is itself JSON, parse and keep digging.
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
            try {
                return digMessage(JSON.parse(trimmed), depth + 1) ?? trimmed;
            } catch {
                return trimmed;
            }
        }
        return trimmed || undefined;
    }

    if (Array.isArray(value)) {
        const messages = value
            .map((item) => digMessage(item, depth + 1))
            .filter((message): message is string => Boolean(message));
        return messages.length > 0 ? messages.join("; ") : undefined;
    }

    if (value && typeof value === "object") {
        const obj = value as Record<string, unknown>;
        if (obj.type === "PASSWORD_POLICY") {
            return digMessage(obj.message ?? obj.msg, depth + 1) ?? PASSWORD_POLICY_MESSAGE;
        }
        if (Array.isArray(obj.loc) && obj.loc.includes("password")) {
            return PASSWORD_POLICY_MESSAGE;
        }

        const candidate = obj.message ?? obj.error ?? obj.detail ?? obj.title ?? obj.msg;
        if (candidate !== undefined) {
            const message = digMessage(candidate, depth + 1);
            if (message) return message;
        }
        if (obj.errors !== undefined) {
            return digMessage(obj.errors, depth + 1);
        }
    }

    return undefined;
}

// Details extracted from a non-2xx backend error response.
export interface ErrorDetails {
    message: string;
    code?: string | null;
    requestId?: string | null;
}

// Try to pull a meaningful message out of a non-OK response body
// (JSON error payloads, plain text, etc.) so the user sees *why* it failed.
export async function extractErrorDetails(response: Response): Promise<string> {
    const details = await extractErrorDetailsFull(response);
    return details.message;
}

// Full error details including the stable code and optional request id
// that the backend now sends with every non-2xx response.
export async function extractErrorDetailsFull(response: Response): Promise<ErrorDetails> {
    const fallback = `Server responded with ${response.status} ${response.statusText}`.trim();
    try {
        const text = await response.text();
        if (!text) return { message: fallback };
        try {
            const parsed = JSON.parse(text) as Record<string, unknown>;
            const message = digMessage(parsed) ?? fallback;
            const code = typeof parsed.code === "string" ? parsed.code : null;
            const requestId = typeof parsed.requestId === "string" ? parsed.requestId : null;
            return { message, code, requestId };
        } catch {
            // Not JSON — the body is already a plain message.
            return { message: text };
        }
    } catch {
        return { message: fallback };
    }
}

// Normalize anything thrown in a catch block into a readable string.
export function toErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
