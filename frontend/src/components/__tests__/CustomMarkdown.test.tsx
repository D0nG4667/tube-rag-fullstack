import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CustomMarkdown } from "../CustomMarkdown";

afterEach(() => {
	cleanup();
});

describe("CustomMarkdown", () => {
	it("matches visual_frame sources for slide hover previews", () => {
		const onSeek = mock.fn();
		const onHoverSlide = mock.fn();

		render(
			<CustomMarkdown
				content="Key diagram [Slide @ 01:15](cite:slide:75)."
				onSeek={onSeek}
				onHoverSlide={onHoverSlide}
				sources={[
					{
						chunk_id: "chunk-1",
						content: "Slide OCR",
						start_time: 75,
						end_time: 85,
						chunk_type: "visual_frame",
						image_url: "https://example.com/slide-75.webp",
					},
				]}
			/>,
		);

		const badge = screen.getByRole("button", { name: /^Slide @ 01:15$/i });
		fireEvent.mouseEnter(badge);
		assert.ok(onHoverSlide.mock.callCount() >= 1);
		assert.equal(
			onHoverSlide.mock.calls[0].arguments[0],
			"https://example.com/slide-75.webp",
		);

		fireEvent.click(badge);
		assert.equal(onSeek.mock.callCount(), 1);
		assert.equal(onSeek.mock.calls[0].arguments[0], 75);
	});

	it("renders fenced code blocks, inline code, tables, and lists", () => {
		const md = [
			"### Summary",
			"",
			"Use `get_embedding()` to vectorize text.",
			"",
			"```python",
			"print('hello world')",
			"```",
			"",
			"| Col A | Col B |",
			"| --- | --- |",
			"| Val 1 | Val 2 |",
			"",
			"1. First item",
			"2. Second item",
		].join("\n");

		render(<CustomMarkdown content={md} onSeek={mock.fn()} />);

		assert.ok(screen.getByText("Summary"));
		assert.ok(screen.getByText("get_embedding()"));
		assert.ok(screen.getByText("print('hello world')"));
		assert.ok(screen.getByText("Col A"));
		assert.ok(screen.getByText("Val 2"));
		assert.ok(screen.getByText("First item"));
		assert.ok(screen.getByText("Second item"));
	});

	it("supports cross-video citation seek callbacks", () => {
		const onSeek = mock.fn();
		const onSeekVideo = mock.fn();

		render(
			<CustomMarkdown
				content="Compare [Video A @ 02:05](cite:video:11111111-1111-1111-1111-111111111111:125)."
				onSeek={onSeek}
				onSeekVideo={onSeekVideo}
			/>,
		);

		const badge = screen.getByRole("button", { name: /Video A @ 02:05/i });
		fireEvent.click(badge);
		assert.equal(onSeekVideo.mock.callCount(), 1);
		assert.deepEqual(onSeekVideo.mock.calls[0].arguments, [
			"11111111-1111-1111-1111-111111111111",
			125,
		]);
		assert.equal(onSeek.mock.callCount(), 0);
	});

	it("blocks dangerous non-http link schemes", () => {
		render(
			<CustomMarkdown
				content="Click [evil](javascript:alert(1)) or [safe](https://example.com)."
				onSeek={mock.fn()}
			/>,
		);

		assert.equal(screen.queryByRole("link", { name: "evil" }), null);
		const safeLink = screen.getByRole("link", { name: "safe" });
		assert.equal(safeLink.getAttribute("href"), "https://example.com");
	});

	it("opens accessible slide preview on click/tap and closes on Escape while preserving badge seek", () => {
		const onSeek = mock.fn();

		render(
			<CustomMarkdown
				content="Architecture diagram [Slide @ 00:40](cite:slide:40)."
				onSeek={onSeek}
				sources={[
					{
						chunk_id: "slide-40",
						content: "System architecture",
						start_time: 40,
						end_time: 50,
						chunk_type: "visual_frame",
						image_url: "https://example.com/slide-40.webp",
					},
				]}
			/>,
		);

		const seekBadge = screen.getByRole("button", { name: /^Slide @ 00:40$/i });
		const previewToggle = screen.getByRole("button", {
			name: /Preview slide: Slide @ 00:40/i,
		});
		assert.equal(previewToggle.getAttribute("aria-expanded"), "false");

		fireEvent.click(previewToggle);
		assert.equal(previewToggle.getAttribute("aria-expanded"), "true");
		const img = screen.getByRole("img", { name: /Slide @ 00:40/i });
		assert.equal(img.getAttribute("src"), "https://example.com/slide-40.webp");

		fireEvent.click(seekBadge);
		assert.equal(onSeek.mock.callCount(), 1);
		assert.equal(onSeek.mock.calls[0].arguments[0], 40);

		fireEvent.keyDown(document, { key: "Escape" });
		assert.equal(previewToggle.getAttribute("aria-expanded"), "false");
		assert.equal(screen.queryByRole("img", { name: /Slide @ 00:40/i }), null);
	});
});
