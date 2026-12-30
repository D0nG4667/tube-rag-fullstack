import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { ChatPanel } from "../ChatPanel";

const originalFetch = globalThis.fetch;

beforeEach(() => {
	process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
	// happy-dom lacks scrollIntoView on plain elements in some versions
	if (!Element.prototype.scrollIntoView) {
		Element.prototype.scrollIntoView = () => {};
	}
});

afterEach(() => {
	cleanup();
	globalThis.fetch = originalFetch;
});

describe("ChatPanel UX", () => {
	it("disables submit and shows guidance when active workspace has zero ready videos", () => {
		render(
			<ChatPanel
				videoId="vid-1"
				videoStatus="completed"
				workspaceId="ws-1"
				workspaceName="AI Lectures"
				workspaceVideoIds={[]}
				onSeek={mock.fn()}
			/>,
		);

		assert.ok(screen.getByText(/This workspace has no indexed videos yet/i));
		const sendBtn = screen.getByRole("button", { name: "Ask Agent" });
		assert.equal(sendBtn.hasAttribute("disabled"), true);
	});

	it("gates submit when single video is still indexing", () => {
		render(
			<ChatPanel
				videoId="vid-1"
				videoStatus="processing_frames"
				onSeek={mock.fn()}
			/>,
		);

		assert.ok(screen.getByText(/Video Still Indexing/i));
		assert.ok(screen.getByText(/Analyzing Slides/i));
		const input = screen.getByRole("textbox");
		assert.equal(input.hasAttribute("disabled"), true);
	});

	it("submits starter prompt chips, exposes Retry on failure, and clears chat", async () => {
		let callCount = 0;
		globalThis.fetch = (async () => {
			callCount++;
			if (callCount === 1) {
				return new Response("Internal Error", { status: 500 });
			}
			return new Response(
				JSON.stringify({ response: "Recovered grounded answer.", sources: [] }),
				{ status: 200, headers: { "Content-Type": "application/json" } },
			);
		}) as typeof fetch;

		render(
			<ChatPanel videoId="vid-1" videoStatus="completed" onSeek={mock.fn()} />,
		);

		const starterChip = screen.getByRole("button", {
			name: /Summarize the key takeaways with timestamps/i,
		});
		fireEvent.click(starterChip);

		await waitFor(() => {
			assert.ok(
				screen.getByText(
					/Apologies, the TubeRAG agent failed to process your request/i,
				),
			);
		});

		const retryBtn = screen.getByRole("button", { name: "Retry" });
		fireEvent.click(retryBtn);

		await waitFor(() => {
			assert.ok(screen.getByText("Recovered grounded answer."));
		});

		const clearBtn = screen.getByRole("button", { name: "Clear chat" });
		fireEvent.click(clearBtn);
		assert.equal(screen.queryByText("Recovered grounded answer."), null);
	});

	it("streams incremental SSE response tokens into the assistant bubble", async () => {
		const encoder = new TextEncoder();
		const sseBody = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(
					encoder.encode('event: sources\ndata: {"sources":[]}\n\n'),
				);
				controller.enqueue(
					encoder.encode('event: delta\ndata: {"text":"Streamed "}\n\n'),
				);
				controller.enqueue(
					encoder.encode('event: delta\ndata: {"text":"answer!"}\n\n'),
				);
				controller.enqueue(
					encoder.encode(
						'event: done\ndata: {"response":"Streamed answer!"}\n\n',
					),
				);
				controller.close();
			},
		});

		globalThis.fetch = (async () =>
			new Response(sseBody, {
				status: 200,
				headers: { "Content-Type": "text/event-stream" },
			})) as typeof fetch;

		render(
			<ChatPanel videoId="vid-1" videoStatus="completed" onSeek={mock.fn()} />,
		);

		fireEvent.click(
			screen.getByRole("button", {
				name: /Summarize the key takeaways with timestamps/i,
			}),
		);

		await waitFor(() => {
			assert.ok(screen.getByText("Streamed answer!"));
		});
	});
});
