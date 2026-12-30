import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { WorkspaceManagerSection } from "../drawer/WorkspaceManagerSection";

const originalFetch = globalThis.fetch;

beforeEach(() => {
	process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
});

afterEach(() => {
	cleanup();
	globalThis.fetch = originalFetch;
});

describe("WorkspaceManagerSection", () => {
	it("toggles video membership via POST and DELETE endpoints", async () => {
		const calls: Array<{ url: string; method: string }> = [];
		globalThis.fetch = (async (
			input: RequestInfo | URL,
			init?: RequestInit,
		) => {
			calls.push({ url: String(input), method: init?.method || "GET" });
			return new Response(JSON.stringify({ status: "ok" }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		}) as typeof fetch;

		const onRefresh = mock.fn();
		const videos = [
			{
				id: "vid-1",
				youtube_id: "aaaaaaaaaaa",
				title: "Video One",
				status: "completed",
			},
			{
				id: "vid-2",
				youtube_id: "bbbbbbbbbbb",
				title: "Video Two",
				status: "completed",
			},
		];
		const workspaces = [
			{
				id: "ws-1",
				name: "Distributed Systems",
				video_ids: ["vid-1"],
			},
		];

		render(
			<WorkspaceManagerSection
				workspaces={workspaces}
				videos={videos}
				selectedWorkspaceId="ws-1"
				onSelectWorkspace={mock.fn()}
				onRefreshWorkspaces={onRefresh}
			/>,
		);

		fireEvent.click(
			screen.getByRole("button", {
				name: /Manage workspace videos: Distributed Systems/i,
			}),
		);

		fireEvent.click(
			screen.getByRole("button", { name: /Remove from workspace: Video One/i }),
		);
		await waitFor(() => assert.equal(calls.length, 1));
		assert.equal(calls[0].method, "DELETE");
		assert.equal(
			calls[0].url,
			"https://api.example.com/api/v1/workspaces/ws-1/videos/vid-1",
		);

		fireEvent.click(
			screen.getByRole("button", { name: /Add to workspace: Video Two/i }),
		);
		await waitFor(() => assert.equal(calls.length, 2));
		assert.equal(calls[1].method, "POST");
		assert.equal(
			calls[1].url,
			"https://api.example.com/api/v1/workspaces/ws-1/videos",
		);
		assert.equal(onRefresh.mock.callCount(), 2);
	});

	it("disables adding new videos once a workspace reaches the 10-video cap", () => {
		const workspaceVideoIds = Array.from(
			{ length: 10 },
			(_, idx) => `vid-${idx + 1}`,
		);
		const videos = [
			{
				id: "vid-1",
				youtube_id: "aaaaaaaaaaa",
				title: "Existing Video",
				status: "completed",
			},
			{
				id: "vid-11",
				youtube_id: "ccccccccccc",
				title: "Overflow Video",
				status: "completed",
			},
		];
		const workspaces = [
			{
				id: "ws-full",
				name: "Full Workspace",
				video_ids: workspaceVideoIds,
			},
		];

		render(
			<WorkspaceManagerSection
				workspaces={workspaces}
				videos={videos}
				selectedWorkspaceId={null}
				onSelectWorkspace={mock.fn()}
				onRefreshWorkspaces={mock.fn()}
			/>,
		);

		fireEvent.click(
			screen.getByRole("button", {
				name: /Manage workspace videos: Full Workspace/i,
			}),
		);

		assert.ok(screen.getByText(/Maximum 10 videos per workspace/i));
		const overflowBtn = screen.getByRole("button", {
			name: /Add to workspace: Overflow Video/i,
		});
		const existingBtn = screen.getByRole("button", {
			name: /Remove from workspace: Existing Video/i,
		});
		assert.equal(overflowBtn.hasAttribute("disabled"), true);
		assert.equal(existingBtn.hasAttribute("disabled"), false);
	});

	it("collapses new workspace creation behind the + New toggle and supports optimistic delete with Undo", async () => {
		let deleteCalled = false;
		globalThis.fetch = (async () => {
			deleteCalled = true;
			return new Response(JSON.stringify({ status: "ok" }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		}) as typeof fetch;

		let toastAction: { label: string; onClick: () => void } | undefined;
		const onShowToast = mock.fn(
			(
				_msg: string,
				_type?: "success" | "error" | "info",
				options?: { action?: { label: string; onClick: () => void } },
			) => {
				toastAction = options?.action;
			},
		);

		render(
			<WorkspaceManagerSection
				workspaces={[
					{
						id: "ws-temp",
						name: "Temp Research",
						video_ids: [],
					},
				]}
				videos={[]}
				selectedWorkspaceId={null}
				onSelectWorkspace={mock.fn()}
				onRefreshWorkspaces={mock.fn()}
				onShowToast={onShowToast}
			/>,
		);

		// Create input is collapsed by default for progressive disclosure
		assert.equal(
			screen.queryByPlaceholderText("New workspace folder..."),
			null,
		);
		fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));
		assert.ok(screen.getByPlaceholderText("New workspace folder..."));

		// Confirm delete triggers optimistic removal and exposes Undo action
		fireEvent.click(
			screen.getByRole("button", { name: /Delete Workspace: Temp Research/i }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));

		assert.equal(screen.queryByText("Temp Research"), null);
		assert.equal(deleteCalled, false);
		assert.equal(toastAction?.label, "Undo");

		// Undo restores immediately without calling DELETE
		toastAction?.onClick();
		await waitFor(() => {
			assert.ok(screen.getByText("Temp Research"));
		});
		assert.equal(deleteCalled, false);
	});
});
