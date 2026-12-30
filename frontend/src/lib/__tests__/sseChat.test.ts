import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { streamChatQuery } from "../sseChat";

const originalFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = originalFetch;
});

function createChunkedSseStream(chunks: string[]): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder();
	return new ReadableStream({
		start(controller) {
			for (const chunk of chunks) {
				controller.enqueue(encoder.encode(chunk));
			}
			controller.close();
		},
	});
}

describe("streamChatQuery SSE client", () => {
	it("parses sources, fragmented delta frames, and done across chunk boundaries", async () => {
		const stream = createChunkedSseStream([
			'event: sources\ndata: {"sources":[{"chunk_id":"c1","content":"ocr","start_time":12,"end_time":20,"chunk_type":"transcript"}],"research_queries":["q1"]}\n\n',
			'event: delta\ndata: {"text":"Hello "}',
			'\n\nevent: delta\ndata: {"text":"world!"}\n\n',
			'event: done\ndata: {"response":"Hello world!"}\n\n',
		]);

		globalThis.fetch = (async () =>
			new Response(stream, {
				status: 200,
				headers: { "Content-Type": "text/event-stream" },
			})) as typeof fetch;

		let gotSources = 0;
		const deltas: string[] = [];
		let finalText = "";
		let sawError = false;

		await streamChatQuery({
			apiBaseUrl: "https://api.example.com",
			payload: { video_id: "vid-1", message: "Hi" },
			callbacks: {
				onSources: (sources) => {
					gotSources = sources.length;
				},
				onDelta: (chunk) => {
					deltas.push(chunk);
				},
				onDone: (full) => {
					finalText = full;
				},
				onError: () => {
					sawError = true;
				},
			},
		});

		assert.equal(sawError, false);
		assert.equal(gotSources, 1);
		assert.deepEqual(deltas, ["Hello ", "world!"]);
		assert.equal(finalText, "Hello world!");
	});

	it("surfaces mid-stream SSE error events with code and detail", async () => {
		const stream = createChunkedSseStream([
			'event: sources\ndata: {"sources":[]}\n\n',
			'event: error\ndata: {"code":429,"detail":"GEMINI_API_KEY_REQUIRED"}\n\n',
		]);

		globalThis.fetch = (async () =>
			new Response(stream, {
				status: 200,
				headers: { "Content-Type": "text/event-stream" },
			})) as typeof fetch;

		let receivedErr: { status: number; detail: string } | null = null;

		await streamChatQuery({
			apiBaseUrl: "https://api.example.com",
			payload: { video_id: "vid-1", message: "Hi" },
			callbacks: {
				onSources: () => {},
				onDelta: () => {},
				onDone: () => {},
				onError: (err) => {
					receivedErr = err;
				},
			},
		});

		assert.deepEqual(receivedErr, {
			status: 429,
			detail: "GEMINI_API_KEY_REQUIRED",
		});
	});

	it("falls back to /api/v1/chat/query JSON when /stream returns 404", async () => {
		const urls: string[] = [];
		globalThis.fetch = (async (input: RequestInfo | URL) => {
			urls.push(String(input));
			if (String(input).endsWith("/stream")) {
				return new Response("Not Found", { status: 404 });
			}
			return new Response(
				JSON.stringify({
					response: "Buffered fallback answer",
					sources: [],
				}),
				{ status: 200, headers: { "Content-Type": "application/json" } },
			);
		}) as typeof fetch;

		let finalText = "";
		await streamChatQuery({
			apiBaseUrl: "https://api.example.com",
			payload: { video_id: "vid-1", message: "Hi" },
			callbacks: {
				onSources: () => {},
				onDelta: () => {},
				onDone: (full) => {
					finalText = full;
				},
				onError: () => {},
			},
		});

		assert.deepEqual(urls, [
			"https://api.example.com/api/v1/chat/stream",
			"https://api.example.com/api/v1/chat/query",
		]);
		assert.equal(finalText, "Buffered fallback answer");
	});
});
