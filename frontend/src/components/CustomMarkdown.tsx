import { motion } from "framer-motion";
import { Film, Image as ImageIcon, Mic } from "lucide-react";
import type React from "react";
import { Badge } from "@/components/ui/badge";

export interface MarkdownSourceChunk {
	chunk_id: string;
	content: string;
	start_time: number;
	end_time: number;
	chunk_type: string;
	image_url?: string | null;
	video_id?: string | null;
	video_title?: string | null;
}

export interface CustomMarkdownProps {
	content: string;
	onSeek: (seconds: number) => void;
	onSeekVideo?: (videoId: string, seconds: number) => void;
	sources?: MarkdownSourceChunk[];
	onHoverSlide?: (url: string | null, x: number, y: number) => void;
	isRtl?: boolean;
}

function isSafeHttpUrl(rawUrl: string): boolean {
	try {
		const parsed = new URL(rawUrl);
		return parsed.protocol === "http:" || parsed.protocol === "https:";
	} catch {
		return false;
	}
}

function formatSeconds(secs: number): string {
	const total = Math.max(0, Math.floor(secs));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h > 0) {
		return `${h}:${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
	}
	return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function isVisualFrameChunk(chunkType: string): boolean {
	return chunkType === "visual_frame" || chunkType === "frame";
}

function findMatchingSlideSource(
	sources: MarkdownSourceChunk[],
	seconds: number,
	videoId?: string,
): MarkdownSourceChunk | undefined {
	const candidates = sources.filter(
		(s) =>
			isVisualFrameChunk(s.chunk_type) &&
			Boolean(s.image_url) &&
			(!videoId || !s.video_id || s.video_id === videoId),
	);
	const exact = candidates.find((s) => Math.abs(s.start_time - seconds) < 2);
	if (exact) return exact;

	let closest: MarkdownSourceChunk | undefined;
	let minDelta = 10;
	for (const candidate of candidates) {
		const delta = Math.abs(candidate.start_time - seconds);
		if (delta <= minDelta) {
			minDelta = delta;
			closest = candidate;
		}
	}
	return closest;
}

function parseTableCells(line: string): string[] {
	return line
		.trim()
		.replace(/^\|/, "")
		.replace(/\|$/, "")
		.split("|")
		.map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
	const trimmed = line.trim();
	if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
	const cells = parseTableCells(trimmed);
	return (
		cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()))
	);
}

export function CustomMarkdown({
	content,
	onSeek,
	onSeekVideo,
	sources = [],
	onHoverSlide,
	isRtl = false,
}: CustomMarkdownProps) {
	if (!content) return null;

	const applyRegexPass = (
		nodes: React.ReactNode[],
		regex: RegExp,
		renderMatch: (
			match: RegExpExecArray,
			keySuffix: string,
		) => React.ReactNode,
		prefix: string,
	): React.ReactNode[] =>
		nodes.flatMap((node, nodeIdx) => {
			if (typeof node !== "string") return node;
			const parts: React.ReactNode[] = [];
			let lastIdx = 0;
			let matchCount = 0;
			const localRegex = new RegExp(regex.source, regex.flags);
			let match: RegExpExecArray | null = localRegex.exec(node);

			while (match !== null) {
				if (match.index > lastIdx) {
					parts.push(node.substring(lastIdx, match.index));
				}
				parts.push(renderMatch(match, `${prefix}-${nodeIdx}-${matchCount++}`));
				lastIdx = localRegex.lastIndex;
				match = localRegex.exec(node);
			}

			if (lastIdx < node.length) {
				parts.push(node.substring(lastIdx));
			}
			return parts.length > 0 ? parts : node;
		});

	const parseInlineElements = (text: string): React.ReactNode[] => {
		let nodes: React.ReactNode[] = [text];

		// 1. Cross-video citation badges: [VideoTitle @ MM:SS](cite:video:<videoId>:<seconds>)
		nodes = applyRegexPass(
			nodes,
			/\[([^\]]+)\]\(cite:video:([^:)\s]+):(\d+)\)/gi,
			(match, key) => {
				const label = match[1].trim();
				const targetVideoId = match[2];
				const seconds = Number.parseInt(match[3], 10);
				const matchingSource = findMatchingSlideSource(
					sources,
					seconds,
					targetVideoId,
				);
				const imageUrl = matchingSource?.image_url;

				return (
					<Badge
						key={key}
						variant="outline"
						className="align-middle transition mx-0.5 cursor-pointer bg-cyan-100 dark:bg-cyan-950/40 border-cyan-300 dark:border-cyan-800/60 text-cyan-900 dark:text-cyan-300 hover:bg-cyan-200 dark:hover:bg-cyan-900/60"
						render={
							<motion.button
								whileHover={{ scale: 1.03 }}
								whileTap={{ scale: 0.97 }}
								transition={{ type: "spring", stiffness: 400, damping: 20 }}
								onClick={() => {
									if (onSeekVideo) {
										onSeekVideo(targetVideoId, seconds);
									} else {
										onSeek(seconds);
									}
								}}
								onMouseEnter={(e: React.MouseEvent) => {
									if (imageUrl && onHoverSlide) {
										onHoverSlide(imageUrl, e.clientX, e.clientY);
									}
								}}
								onMouseMove={(e: React.MouseEvent) => {
									if (imageUrl && onHoverSlide) {
										onHoverSlide(imageUrl, e.clientX, e.clientY);
									}
								}}
								onMouseLeave={() => onHoverSlide?.(null, 0, 0)}
								type="button"
							/>
						}
					>
						<Film className="w-3 h-3 shrink-0" aria-hidden="true" />
						<span>{label}</span>
					</Badge>
				);
			},
			"cite-video",
		);

		// 2. Single-video citations: [Transcript @ 01:25](cite:transcript:85) or [Slide @ 01:25](cite:slide:85)
		nodes = applyRegexPass(
			nodes,
			/\[(Transcript|Slide)\s+@\s+([\d:]+)\]\(cite:(transcript|slide):(\d+)\)/gi,
			(match, key) => {
				const label = match[1];
				const timeStr = match[2];
				const type = match[3].toLowerCase();
				const seconds = Number.parseInt(match[4], 10);
				const isSlide = type === "slide";
				const matchingSource = isSlide
					? findMatchingSlideSource(sources, seconds)
					: undefined;
				const imageUrl = matchingSource?.image_url;

				return (
					<Badge
						key={key}
						variant="outline"
						className={`align-middle transition mx-0.5 cursor-pointer ${
							isSlide
								? "bg-violet-100 dark:bg-violet-950/40 border-violet-300 dark:border-violet-800/60 text-violet-900 dark:text-violet-300 hover:bg-violet-200 dark:hover:bg-violet-900/60"
								: "bg-cyan-100 dark:bg-cyan-950/40 border-cyan-300 dark:border-cyan-800/60 text-cyan-900 dark:text-cyan-300 hover:bg-cyan-200 dark:hover:bg-cyan-900/60"
						}`}
						render={
							<motion.button
								whileHover={{ scale: 1.03 }}
								whileTap={{ scale: 0.97 }}
								transition={{ type: "spring", stiffness: 400, damping: 20 }}
								onClick={() => onSeek(seconds)}
								onMouseEnter={(e: React.MouseEvent) => {
									if (imageUrl && onHoverSlide) {
										onHoverSlide(imageUrl, e.clientX, e.clientY);
									}
								}}
								onMouseMove={(e: React.MouseEvent) => {
									if (imageUrl && onHoverSlide) {
										onHoverSlide(imageUrl, e.clientX, e.clientY);
									}
								}}
								onMouseLeave={() => onHoverSlide?.(null, 0, 0)}
								type="button"
							/>
						}
					>
						{isSlide ? (
							<ImageIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
						) : (
							<Mic className="w-3 h-3 shrink-0" aria-hidden="true" />
						)}
						<span>
							{isRtl ? (isSlide ? "شريحة" : "نص") : label} @ {timeStr}
						</span>
					</Badge>
				);
			},
			"cite",
		);

		// 3. Inline code: `code` (processed before bold/italic/links so markers inside code stay literal)
		nodes = applyRegexPass(
			nodes,
			/`([^`]+)`/g,
			(match, key) => (
				<code
					key={key}
					className="px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800/80 text-cyan-800 dark:text-cyan-300 font-mono text-[11px]"
				>
					{match[1]}
				</code>
			),
			"code",
		);

		// 4. Safe Markdown links: [label](https://...)
		nodes = applyRegexPass(
			nodes,
			/\[([^\]]+)\]\(([^)\s]+)\)/g,
			(match, key) => {
				const linkLabel = match[1];
				const href = match[2];
				if (!isSafeHttpUrl(href)) {
					return linkLabel;
				}
				return (
					<a
						key={key}
						href={href}
						target="_blank"
						rel="noopener noreferrer"
						className="text-cyan-700 dark:text-cyan-400 underline underline-offset-2 hover:text-cyan-600 dark:hover:text-cyan-300"
					>
						{linkLabel}
					</a>
				);
			},
			"link",
		);

		// 5. Simple Timestamps: [120s]
		nodes = applyRegexPass(
			nodes,
			/\[(\d+)s\]/gi,
			(match, key) => {
				const seconds = Number.parseInt(match[1], 10);
				return (
					<button
						key={key}
						type="button"
						onClick={() => onSeek(seconds)}
						className="px-1.5 py-0.5 rounded bg-cyan-100 dark:bg-cyan-950/40 text-cyan-900 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800/50 text-[11px] font-mono hover:bg-cyan-200 dark:hover:bg-cyan-900/60 transition inline-block mx-0.5 align-middle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						{formatSeconds(seconds)}
					</button>
				);
			},
			"ts",
		);

		// 6. Bold text: **text**
		nodes = applyRegexPass(
			nodes,
			/\*\*([^*]+)\*\*/g,
			(match, key) => (
				<strong
					key={key}
					className="font-semibold text-zinc-950 dark:text-white"
				>
					{match[1]}
				</strong>
			),
			"bold",
		);

		// 7. Italic text: *text*
		nodes = applyRegexPass(
			nodes,
			/\*([^*\n]+)\*/g,
			(match, key) => (
				<em key={key} className="italic text-zinc-900 dark:text-zinc-100">
					{match[1]}
				</em>
			),
			"italic",
		);

		return nodes;
	};

	const lines = content.split(/\r?\n/);
	const renderedBlocks: React.ReactNode[] = [];

	let currentListType: "ul" | "ol" | null = null;
	let currentListItems: React.ReactNode[] = [];
	let listKey = 0;

	const flushList = () => {
		if (currentListItems.length === 0) return;
		if (currentListType === "ol") {
			renderedBlocks.push(
				<ol
					key={`list-${listKey++}`}
					className="list-decimal ps-5 my-2 flex flex-col gap-1 text-zinc-900 dark:text-zinc-200"
				>
					{currentListItems}
				</ol>,
			);
		} else {
			renderedBlocks.push(
				<ul
					key={`list-${listKey++}`}
					className="list-disc ps-5 my-2 flex flex-col gap-1 text-zinc-900 dark:text-zinc-200"
				>
					{currentListItems}
				</ul>,
			);
		}
		currentListItems = [];
		currentListType = null;
	};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const trimmed = line.trim();

		// Fenced code blocks: ```lang ... ```
		if (trimmed.startsWith("```")) {
			flushList();
			const lang = trimmed.slice(3).trim();
			const codeLines: string[] = [];
			i++;
			while (i < lines.length && !lines[i].trim().startsWith("```")) {
				codeLines.push(lines[i]);
				i++;
			}
			renderedBlocks.push(
				<div
					key={`codeblock-${i}`}
					className="my-2 rounded-lg border border-zinc-300 dark:border-zinc-800 bg-zinc-950 text-zinc-100 overflow-hidden"
				>
					{lang && (
						<div className="px-3 py-1 border-b border-zinc-800 text-[11px] font-mono uppercase tracking-wider text-zinc-400 bg-zinc-900/70">
							{lang}
						</div>
					)}
					<pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed">
						<code>{codeLines.join("\n")}</code>
					</pre>
				</div>,
			);
			continue;
		}

		// Markdown tables
		if (
			trimmed.includes("|") &&
			i + 1 < lines.length &&
			isTableSeparatorLine(lines[i + 1])
		) {
			flushList();
			const headers = parseTableCells(line);
			const rows: string[][] = [];
			i += 2;
			while (i < lines.length && lines[i].trim().includes("|")) {
				rows.push(parseTableCells(lines[i]));
				i++;
			}
			i--;
			renderedBlocks.push(
				<div
					key={`table-${i}`}
					className="my-2 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800"
				>
					<table className="w-full text-xs text-start border-collapse">
						<thead className="bg-zinc-100 dark:bg-zinc-900/80 border-b border-zinc-200 dark:border-zinc-800">
							<tr>
								{headers.map((header, hIdx) => (
									<th
										// biome-ignore lint/suspicious/noArrayIndexKey: static table header columns
										key={`th-${hIdx}`}
										className="px-3 py-2 font-semibold text-start text-zinc-900 dark:text-zinc-100"
									>
										{parseInlineElements(header)}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{rows.map((row, rIdx) => (
								<tr
									// biome-ignore lint/suspicious/noArrayIndexKey: static table rows
									key={`tr-${rIdx}`}
									className="border-b last:border-b-0 border-zinc-200/70 dark:border-zinc-800/60"
								>
									{row.map((cell, cIdx) => (
										<td
											// biome-ignore lint/suspicious/noArrayIndexKey: static table cells
											key={`td-${rIdx}-${cIdx}`}
											className="px-3 py-2 text-zinc-800 dark:text-zinc-200 align-top"
										>
											{parseInlineElements(cell)}
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>,
			);
			continue;
		}

		// Empty line
		if (!trimmed) {
			flushList();
			renderedBlocks.push(<div key={`space-${i}`} className="h-2" />);
			continue;
		}

		// Horizontal rule
		if (trimmed === "---") {
			flushList();
			renderedBlocks.push(
				<hr
					key={`hr-${i}`}
					className="my-4 border-zinc-200 dark:border-zinc-800"
				/>,
			);
			continue;
		}

		// Headings
		if (trimmed.startsWith("# ")) {
			flushList();
			renderedBlocks.push(
				<h1
					key={`h1-${i}`}
					className="text-lg font-bold text-zinc-950 dark:text-white mt-4 mb-2 leading-snug tracking-tight"
				>
					{parseInlineElements(trimmed.slice(2))}
				</h1>,
			);
			continue;
		}
		if (trimmed.startsWith("## ")) {
			flushList();
			renderedBlocks.push(
				<h2
					key={`h2-${i}`}
					className="text-base font-semibold text-zinc-900 dark:text-white mt-3.5 mb-1.5 leading-snug"
				>
					{parseInlineElements(trimmed.slice(3))}
				</h2>,
			);
			continue;
		}
		if (trimmed.startsWith("### ")) {
			flushList();
			renderedBlocks.push(
				<h3
					key={`h3-${i}`}
					className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-3 mb-1 leading-snug"
				>
					{parseInlineElements(trimmed.slice(4))}
				</h3>,
			);
			continue;
		}

		// Unordered list items
		const ulMatch = line.match(/^(\s*)([*+-])\s+(.*)$/);
		if (ulMatch) {
			if (currentListType !== "ul") {
				flushList();
				currentListType = "ul";
			}
			const indent = ulMatch[1].length;
			currentListItems.push(
				<li
					key={`li-${i}`}
					className={`text-zinc-800 dark:text-zinc-200 text-xs leading-relaxed ${
						indent > 0 ? "ms-4 list-[circle]" : ""
					}`}
				>
					{parseInlineElements(ulMatch[3])}
				</li>,
			);
			continue;
		}

		// Ordered list items
		const olMatch = line.match(/^(\s*)\d+\.\s+(.*)$/);
		if (olMatch) {
			if (currentListType !== "ol") {
				flushList();
				currentListType = "ol";
			}
			const indent = olMatch[1].length;
			currentListItems.push(
				<li
					key={`oli-${i}`}
					className={`text-zinc-800 dark:text-zinc-200 text-xs leading-relaxed ${
						indent > 0 ? "ms-4" : ""
					}`}
				>
					{parseInlineElements(olMatch[2])}
				</li>,
			);
			continue;
		}

		flushList();
		renderedBlocks.push(
			<p
				key={`p-${i}`}
				className="text-zinc-800 dark:text-zinc-200 text-xs leading-relaxed my-1.5 font-normal"
			>
				{parseInlineElements(line)}
			</p>,
		);
	}

	flushList();

	return <div className="flex flex-col select-text">{renderedBlocks}</div>;
}

export default CustomMarkdown;
