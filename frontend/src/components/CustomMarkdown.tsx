import { motion } from "framer-motion";
import { Eye, Film, Image as ImageIcon, Mic, Play, X } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { translations } from "@/lib/translations";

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

interface PinnedSlidePreview {
	key: string;
	url: string;
	label: string;
	seconds: number;
	videoId?: string;
}

export function CustomMarkdown({
	content,
	onSeek,
	onSeekVideo,
	sources = [],
	onHoverSlide,
	isRtl = false,
}: CustomMarkdownProps) {
	const t = isRtl ? translations.ar : translations.en;
	const [pinnedSlide, setPinnedSlide] = useState<PinnedSlidePreview | null>(
		null,
	);

	useEffect(() => {
		if (!pinnedSlide) return;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setPinnedSlide(null);
			}
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [pinnedSlide]);

	if (!content) return null;

	const togglePinnedSlide = (preview: PinnedSlidePreview) => {
		setPinnedSlide((current) =>
			current?.key === preview.key ? null : preview,
		);
	};

	const applyRegexPass = (
		nodes: React.ReactNode[],
		regex: RegExp,
		renderMatch: (match: RegExpExecArray, keySuffix: string) => React.ReactNode,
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

				const isExpanded = pinnedSlide?.key === key;
				const seekTarget = () => {
					if (onSeekVideo) {
						onSeekVideo(targetVideoId, seconds);
					} else {
						onSeek(seconds);
					}
				};

				return (
					<span
						key={key}
						className="inline-flex items-center gap-0.5 align-middle mx-0.5"
					>
						<Badge
							variant="outline"
							className="align-middle transition cursor-pointer bg-cyan-100 dark:bg-cyan-950/40 border-cyan-300 dark:border-cyan-800/60 text-cyan-900 dark:text-cyan-300 hover:bg-cyan-200 dark:hover:bg-cyan-900/60"
							render={
								<motion.button
									whileHover={{ scale: 1.03 }}
									whileTap={{ scale: 0.97 }}
									transition={{ type: "spring", stiffness: 400, damping: 20 }}
									onClick={seekTarget}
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
									onFocus={(e: React.FocusEvent<HTMLButtonElement>) => {
										if (imageUrl && onHoverSlide) {
											const rect = e.currentTarget.getBoundingClientRect();
											onHoverSlide(imageUrl, rect.left, rect.top);
										}
									}}
									onBlur={() => onHoverSlide?.(null, 0, 0)}
									type="button"
								/>
							}
						>
							<Film className="w-3 h-3 shrink-0" aria-hidden="true" />
							<span>{label}</span>
						</Badge>
						{imageUrl && (
							<button
								type="button"
								onClick={() =>
									togglePinnedSlide({
										key,
										url: imageUrl,
										label,
										seconds,
										videoId: targetVideoId,
									})
								}
								aria-expanded={isExpanded}
								aria-label={`${t.previewSlideLabel}: ${label}`}
								title={t.previewSlideLabel}
								className={`inline-flex items-center justify-center w-6 h-6 rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
									isExpanded
										? "bg-accent-cyan text-zinc-950 border-accent-cyan"
										: "bg-cyan-50 dark:bg-cyan-950/60 border-cyan-300 dark:border-cyan-800/70 text-cyan-800 dark:text-cyan-300 hover:bg-cyan-100 dark:hover:bg-cyan-900/60"
								}`}
							>
								<Eye className="w-3 h-3" aria-hidden="true" />
							</button>
						)}
					</span>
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

				const displayLabel = `${isRtl ? (isSlide ? "شريحة" : "نص") : label} @ ${timeStr}`;
				const isExpanded = pinnedSlide?.key === key;

				return (
					<span
						key={key}
						className="inline-flex items-center gap-0.5 align-middle mx-0.5"
					>
						<Badge
							variant="outline"
							className={`align-middle transition cursor-pointer ${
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
									onFocus={(e: React.FocusEvent<HTMLButtonElement>) => {
										if (imageUrl && onHoverSlide) {
											const rect = e.currentTarget.getBoundingClientRect();
											onHoverSlide(imageUrl, rect.left, rect.top);
										}
									}}
									onBlur={() => onHoverSlide?.(null, 0, 0)}
									type="button"
								/>
							}
						>
							{isSlide ? (
								<ImageIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
							) : (
								<Mic className="w-3 h-3 shrink-0" aria-hidden="true" />
							)}
							<span>{displayLabel}</span>
						</Badge>
						{imageUrl && (
							<button
								type="button"
								onClick={() =>
									togglePinnedSlide({
										key,
										url: imageUrl,
										label: displayLabel,
										seconds,
									})
								}
								aria-expanded={isExpanded}
								aria-label={`${t.previewSlideLabel}: ${displayLabel}`}
								title={t.previewSlideLabel}
								className={`inline-flex items-center justify-center w-6 h-6 rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
									isExpanded
										? "bg-accent-cyan text-zinc-950 border-accent-cyan"
										: "bg-violet-50 dark:bg-violet-950/60 border-violet-300 dark:border-violet-800/70 text-violet-800 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/60"
								}`}
							>
								<Eye className="w-3 h-3" aria-hidden="true" />
							</button>
						)}
					</span>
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

	return (
		<div className="flex flex-col select-text">
			{renderedBlocks}
			{pinnedSlide && (
				<section
					aria-label={`${t.previewSlideLabel}: ${pinnedSlide.label}`}
					className="mt-2.5 rounded-xl border border-border bg-popover/95 backdrop-blur-md p-2.5 shadow-lg flex flex-col gap-2"
				>
					<div className="flex items-center justify-between gap-2">
						<span className="text-[11px] font-semibold text-foreground truncate">
							{pinnedSlide.label}
						</span>
						<div className="flex items-center gap-1 shrink-0">
							<button
								type="button"
								onClick={() => {
									if (pinnedSlide.videoId && onSeekVideo) {
										onSeekVideo(pinnedSlide.videoId, pinnedSlide.seconds);
									} else {
										onSeek(pinnedSlide.seconds);
									}
								}}
								className="min-h-[36px] px-2.5 py-1 rounded-lg bg-accent-cyan text-zinc-950 text-[11px] font-semibold flex items-center gap-1 hover:bg-cyan-400 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								<Play className="w-3 h-3 fill-zinc-950" aria-hidden="true" />
								<span>{t.seekToSlide}</span>
							</button>
							<button
								type="button"
								onClick={() => setPinnedSlide(null)}
								aria-label={t.closeSlidePreview}
								className="min-h-[36px] min-w-[36px] rounded-lg border border-border bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								<X className="w-3.5 h-3.5" aria-hidden="true" />
							</button>
						</div>
					</div>
					<div className="w-full aspect-video rounded-lg overflow-hidden bg-zinc-900 border border-border">
						{/* biome-ignore lint/performance/noImgElement: dynamic external Supabase Storage slide preview thumbnail */}
						<img
							src={pinnedSlide.url}
							alt={pinnedSlide.label}
							loading="lazy"
							className="w-full h-full object-contain"
						/>
					</div>
				</section>
			)}
		</div>
	);
}

export default CustomMarkdown;
