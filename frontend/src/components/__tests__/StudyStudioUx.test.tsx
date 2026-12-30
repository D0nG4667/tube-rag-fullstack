import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { MindmapTab } from "../studystudio/MindmapTab";
import { NotesTab } from "../studystudio/NotesTab";
import { OutlineTab } from "../studystudio/OutlineTab";
import { PodcastTab } from "../studystudio/PodcastTab";
import {
	computeTurnTimings,
	findActiveTurnIndex,
} from "../studystudio/podcastTiming";

afterEach(() => {
	cleanup();
});

describe("StudyStudio UX recovery & podcast timing", () => {
	it("shows inline error alert with Retry button in OutlineTab and keeps Generate visible when empty", () => {
		const onGenerate = mock.fn();

		render(
			<OutlineTab
				outline=""
				loading={false}
				error="Failed to generate presentation outline."
				isRtl={false}
				tabLabel="Outline"
				emptyLabel="No Outline Generated"
				generateLabel="Generate Presentation Outline"
				regenerateLabel="Regenerate"
				retryLabel="Retry"
				onGenerate={onGenerate}
				onSeek={mock.fn()}
			/>,
		);

		const alert = screen.getByRole("alert");
		assert.ok(
			alert.textContent?.includes("Failed to generate presentation outline."),
		);
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		assert.equal(onGenerate.mock.callCount(), 1);
		assert.ok(
			screen.getByRole("button", { name: "Generate Presentation Outline" }),
		);
	});

	it("renders Regenerate button when NotesTab content exists and still displays error alert", () => {
		const onGenerate = mock.fn();

		render(
			<NotesTab
				notes="Key lecture insight"
				loading={false}
				error="Refresh failed."
				isRtl={false}
				tabLabel="Study Notes"
				emptyLabel="No Study Notes Generated"
				generateLabel="Generate Calligraphy Notes"
				regenerateLabel="Regenerate"
				retryLabel="Retry"
				onGenerate={onGenerate}
				onDownloadImage={mock.fn()}
			/>,
		);

		assert.ok(
			screen.getByRole("alert").textContent?.includes("Refresh failed."),
		);
		assert.ok(screen.getByText("Key lecture insight"));

		fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
		assert.equal(onGenerate.mock.callCount(), 1);
	});

	it("computes proportional turn timings and highlights active turn during playback", () => {
		const script = [
			{ host: "Rachel", text: "Hello everyone welcome to the show." },
			{
				host: "Liam",
				text: "Today we break down distributed systems and vector search fundamentals in detail.",
			},
		];
		const timings = computeTurnTimings(script, 100);
		assert.equal(timings.length, 2);
		assert.equal(timings[0].startTime, 0);
		assert.ok(timings[0].endTime < timings[1].endTime);
		assert.equal(timings[1].endTime, 100);

		assert.equal(findActiveTurnIndex(timings, 5), 0);
		assert.equal(findActiveTurnIndex(timings, 90), 1);
		assert.equal(findActiveTurnIndex([], 10), -1);
	});

	it("lets users click podcast dialogue turns to seek and marks active turn with aria-current", () => {
		const onSelectTurn = mock.fn();
		const script = [
			{ host: "Rachel", text: "First speaker intro line." },
			{ host: "Liam", text: "Second speaker follow up line." },
		];

		render(
			<PodcastTab
				script={script}
				loadingScript={false}
				scriptError={null}
				audioUrl="blob:mock-audio"
				loadingAudio={false}
				audioError={null}
				isPlaying={true}
				isUsingSpeechFallback={false}
				currentTurnIndex={1}
				isMuted={false}
				currentTime={50}
				duration={100}
				audioRef={createRef<HTMLAudioElement>()}
				isRtl={false}
				emptyLabel="No Podcast Overview"
				generateLabel="Generate Podcast Script"
				regenerateLabel="Regenerate"
				retryLabel="Retry"
				discussionLabel="Audio Overview Discussion"
				onGenerateScript={mock.fn()}
				onPlayToggle={mock.fn()}
				onMuteToggle={mock.fn()}
				onDownloadAudio={mock.fn()}
				onSeekAudio={mock.fn()}
				onSelectTurn={onSelectTurn}
				onAudioStateChange={mock.fn()}
				onAudioEnded={mock.fn()}
				onTimeUpdate={mock.fn()}
				onDurationChange={mock.fn()}
			/>,
		);

		const firstTurnBtn = screen.getByRole("button", {
			name: /First speaker intro line/i,
		});
		const secondTurnBtn = screen.getByRole("button", {
			name: /Second speaker follow up line/i,
		});

		assert.equal(firstTurnBtn.getAttribute("aria-current"), null);
		assert.equal(secondTurnBtn.getAttribute("aria-current"), "true");

		fireEvent.click(firstTurnBtn);
		assert.equal(onSelectTurn.mock.callCount(), 1);
		assert.equal(onSelectTurn.mock.calls[0].arguments[0], 0);
	});

	it("renders an inline clickable SVG preview in MindmapTab that opens fullscreen view", () => {
		const onOpenFullscreen = mock.fn();
		render(
			<MindmapTab
				mindmap={{
					subject: "RAG Architecture",
					branches: [
						{
							title: "Retrieval",
							leaves: [{ text: "Hybrid Search", seconds: 42 }],
						},
					],
				}}
				loading={false}
				error={null}
				isRtl={false}
				tabLabel="Concept Map"
				emptyLabel="No Concept Mindmap"
				generateLabel="Generate Concept Map"
				regenerateLabel="Regenerate"
				retryLabel="Retry"
				fullscreenLabel="Fullscreen Graph"
				previewLabel="Open interactive fullscreen mindmap"
				seekToLabel="Seek playback to"
				onGenerate={mock.fn()}
				onDownloadSvg={mock.fn()}
				onOpenFullscreen={onOpenFullscreen}
				onSeek={mock.fn()}
			/>,
		);

		const previewBtn = screen.getByRole("button", {
			name: "Open interactive fullscreen mindmap",
		});
		fireEvent.click(previewBtn);
		assert.equal(onOpenFullscreen.mock.callCount(), 1);
	});
});
