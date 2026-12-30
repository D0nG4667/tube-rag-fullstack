import type { MarkdownSourceChunk } from "@/components/CustomMarkdown";

export interface StreamChatError {
	status: number;
	detail: string;
}

export interface StreamChatCallbacks {
	onSources: (
		sources: MarkdownSourceChunk[],
		researchQueries?: string[],
	) => void;
	onDelta: (chunk: string) => void;
	onDone: (fullResponse: string) => void;
	onError: (err: StreamChatError) => void;
}

export interface StreamChatOptions {
	apiBaseUrl: string;
	payload: Record<string, unknown>;
	geminiApiKey?: string;
	signal?: AbortSignal;
	callbacks: StreamChatCallbacks;
}

function dispatchSseFrame(
	frame: string,
	callbacks: StreamChatCallbacks,
): { sawDone: boolean; sawError: boolean } {
	const lines = frame.split(/\r?\n/);
	let eventName = "message";
	const dataLines: string[] = [];

	for (const line of lines) {
		if (!line || line.startsWith(":")) continue;
		if (line.startsWith("event:")) {
			eventName = line.slice(6).trim();
		} else if (line.startsWith("data:")) {
			dataLines.push(line.slice(5).trimStart());
		}
	}

	if (dataLines.length === 0) {
		return { sawDone: false, sawError: false };
	}

	const rawData = dataLines.join("\n");
	let parsed: Record<string, unknown>;
	try {
		parsed = JSON.parse(rawData) as Record<string, unknown>;
	} catch {
		return { sawDone: false, sawError: false };
	}

	if (eventName === "sources") {
		const sources = Array.isArray(parsed.sources)
			? (parsed.sources as MarkdownSourceChunk[])
			: [];
		const researchQueries = Array.isArray(parsed.research_queries)
			? (parsed.research_queries as string[])
			: undefined;
		callbacks.onSources(sources, researchQueries);
		return { sawDone: false, sawError: false };
	}

	if (eventName === "delta") {
		const text = typeof parsed.text === "string" ? parsed.text : "";
		if (text) callbacks.onDelta(text);
		return { sawDone: false, sawError: false };
	}

	if (eventName === "done") {
		const fullResponse =
			typeof parsed.response === "string" ? parsed.response : "";
		callbacks.onDone(fullResponse);
		return { sawDone: true, sawError: false };
	}

	if (eventName === "error") {
		const code = typeof parsed.code === "number" ? parsed.code : 500;
		const detail =
			typeof parsed.detail === "string" ? parsed.detail : "Chat stream failed";
		callbacks.onError({ status: code, detail });
		return { sawDone: false, sawError: true };
	}

	return { sawDone: false, sawError: false };
}

/**
 * Consume `/api/v1/chat/stream` over Server-Sent Events, automatically falling back
 * to buffered JSON `/api/v1/chat/query` if the streaming route is unavailable.
 */
export async function streamChatQuery({
	apiBaseUrl,
	payload,
	geminiApiKey,
	signal,
	callbacks,
}: StreamChatOptions): Promise<void> {
	const headers: Record<string, string> = {
		"Content-Type": "application/json",
		Accept: "text/event-stream",
		...(geminiApiKey ? { "X-Gemini-API-Key": geminiApiKey } : {}),
	};

	const base = apiBaseUrl.replace(/\/$/, "");
	let res = await fetch(`${base}/api/v1/chat/stream`, {
		method: "POST",
		headers,
		body: JSON.stringify(payload),
		signal,
	});

	if (res.status === 404 || res.status === 405) {
		res = await fetch(`${base}/api/v1/chat/query`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(geminiApiKey ? { "X-Gemini-API-Key": geminiApiKey } : {}),
			},
			body: JSON.stringify(payload),
			signal,
		});
	}

	if (!res.ok) {
		const detail = await res
			.json()
			.then((body: { detail?: string }) => body.detail || "Chat request failed")
			.catch(() => "Chat request failed");
		callbacks.onError({ status: res.status, detail });
		return;
	}

	const contentType = res.headers.get("content-type") || "";
	if (!contentType.includes("text/event-stream") || !res.body) {
		const data = (await res.json()) as {
			response: string;
			sources?: MarkdownSourceChunk[];
			research_queries?: string[];
		};
		callbacks.onSources(data.sources || [], data.research_queries);
		if (data.response) callbacks.onDelta(data.response);
		callbacks.onDone(data.response || "");
		return;
	}

	const reader = res.body.getReader();
	const decoder = new TextDecoder();
	let buffer = "";
	let accumulated = "";
	let sawDone = false;
	let sawError = false;

	const wrappedCallbacks: StreamChatCallbacks = {
		onSources: callbacks.onSources,
		onDelta: (chunk) => {
			accumulated += chunk;
			callbacks.onDelta(chunk);
		},
		onDone: (fullResponse) => {
			sawDone = true;
			callbacks.onDone(fullResponse || accumulated);
		},
		onError: (err) => {
			sawError = true;
			callbacks.onError(err);
		},
	};

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		buffer += decoder.decode(value, { stream: true });

		const frames = buffer.split(/\r?\n\r?\n/);
		buffer = frames.pop() ?? "";

		for (const frame of frames) {
			if (!frame.trim()) continue;
			const outcome = dispatchSseFrame(frame, wrappedCallbacks);
			if (outcome.sawDone || outcome.sawError) {
				return;
			}
		}
	}

	buffer += decoder.decode();
	if (buffer.trim() && !sawDone && !sawError) {
		const outcome = dispatchSseFrame(buffer, wrappedCallbacks);
		if (outcome.sawDone || outcome.sawError) return;
	}

	if (!sawDone && !sawError) {
		callbacks.onDone(accumulated);
	}
}
