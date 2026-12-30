import {
	AlertTriangle,
	Brain,
	Download,
	Folder,
	Maximize2,
	Network,
	RefreshCw,
	Tag,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MindmapSvg } from "./MindmapSvg";
import type { MindmapData } from "./types";
import { formatTime } from "./types";

export interface MindmapTabProps {
	mindmap: MindmapData | null;
	loading: boolean;
	error: string | null;
	isRtl: boolean;
	tabLabel: string;
	emptyLabel: string;
	generateLabel: string;
	regenerateLabel: string;
	retryLabel: string;
	fullscreenLabel: string;
	previewLabel?: string;
	seekToLabel: string;
	onGenerate: () => void;
	onDownloadSvg: () => void;
	onOpenFullscreen: () => void;
	onSeek: (seconds: number) => void;
}

export function MindmapTab({
	mindmap,
	loading,
	error,
	isRtl,
	tabLabel,
	emptyLabel,
	generateLabel,
	regenerateLabel,
	retryLabel,
	fullscreenLabel,
	previewLabel = "Open interactive fullscreen mindmap",
	seekToLabel,
	onGenerate,
	onDownloadSvg,
	onOpenFullscreen,
	onSeek,
}: MindmapTabProps) {
	return (
		<ScrollArea className="flex-grow min-h-0">
			<div className="p-4 flex flex-col gap-4">
				{error && !loading && (
					<div
						role="alert"
						className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-medium flex flex-col gap-2.5 text-start"
					>
						<div className="flex items-start gap-2">
							<AlertTriangle
								className="w-4 h-4 shrink-0 mt-0.5"
								aria-hidden="true"
							/>
							<span>{error}</span>
						</div>
						<button
							type="button"
							onClick={onGenerate}
							className="self-start min-h-[44px] lg:min-h-[34px] px-3 py-1.5 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
						>
							<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
							<span>{retryLabel}</span>
						</button>
					</div>
				)}

				{!mindmap && !loading && (
					<div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-border rounded-xl bg-muted/30">
						<Network
							className="w-8 h-8 text-muted-foreground mb-2"
							aria-hidden="true"
						/>
						<span className="text-xs text-muted-foreground font-semibold uppercase tracking-wider mb-3">
							{emptyLabel}
						</span>
						<button
							type="button"
							onClick={onGenerate}
							className="min-h-[44px] lg:min-h-0 px-4 py-2 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 text-xs font-bold transition shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-background"
						>
							{generateLabel}
						</button>
					</div>
				)}

				{loading && (
					<div
						aria-busy="true"
						className="flex flex-col gap-3 ps-4 animate-pulse"
					>
						<div className="h-10 w-3/4 rounded-xl bg-cyan-500/15 border border-cyan-500/20" />
						<div className="ms-4 h-9 w-2/3 rounded-lg bg-muted/70" />
						<div className="ms-8 h-11 w-4/5 rounded-lg bg-muted/50" />
						<div className="ms-8 h-11 w-3/4 rounded-lg bg-muted/50" />
						<div className="ms-4 h-9 w-1/2 rounded-lg bg-muted/70" />
						<span className="text-xs text-muted-foreground font-medium pt-1">
							{isRtl
								? "جاري رسم خريطة المفاهيم..."
								: "Mapping clusters and timestamp paths..."}
						</span>
					</div>
				)}

				{mindmap && !loading && (
					<div className="flex-grow flex flex-col gap-4 min-h-0 relative animate-fade-in ps-6">
						<div className="flex items-center justify-between gap-2 border-b border-border pb-2 shrink-0 flex-wrap">
							<span className="text-xs text-muted-foreground uppercase tracking-widest font-semibold">
								{tabLabel}
							</span>
							<div className="flex items-center gap-1.5 flex-wrap">
								<button
									type="button"
									onClick={onGenerate}
									aria-label={regenerateLabel}
									title={regenerateLabel}
									className="min-h-[44px] lg:min-h-[34px] px-2.5 py-1 rounded-lg border border-border bg-muted/50 hover:bg-muted text-foreground text-xs font-semibold transition flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
									<span className="hidden sm:inline">{regenerateLabel}</span>
								</button>
								<button
									type="button"
									onClick={onDownloadSvg}
									aria-label="Download SVG Map"
									className="min-h-[44px] lg:min-h-[34px] px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 text-xs font-semibold transition flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<Download className="w-3.5 h-3.5" aria-hidden="true" />
									SVG
								</button>
								<button
									type="button"
									onClick={onOpenFullscreen}
									className="min-h-[44px] lg:min-h-[34px] px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 text-xs font-semibold transition flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<Network className="w-3.5 h-3.5" aria-hidden="true" />
									<span>{fullscreenLabel}</span>
								</button>
							</div>
						</div>

						{/* Inline visual SVG preview */}
						<button
							type="button"
							onClick={onOpenFullscreen}
							aria-label={previewLabel}
							className="-ms-6 group relative w-[calc(100%+1.5rem)] rounded-xl overflow-hidden border border-border bg-zinc-950 hover:border-cyan-500/50 transition shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
						>
							<MindmapSvg
								data={mindmap}
								idPrefix="inline-preview"
								className="w-full h-auto block pointer-events-none"
							/>
							<span className="absolute bottom-2 end-2 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-950/85 border border-zinc-700/80 text-[11px] font-semibold text-cyan-300 group-hover:bg-cyan-500 group-hover:text-zinc-950 group-hover:border-cyan-400 transition">
								<Maximize2 className="w-3 h-3" aria-hidden="true" />
								<span>{fullscreenLabel}</span>
							</span>
						</button>

						<div
							aria-hidden="true"
							className="absolute start-3 top-12 bottom-8 w-0.5 bg-border"
						/>

						{/* Root node */}
						<div className="p-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-800 dark:text-cyan-300 text-xs font-bold shadow-sm relative text-start flex items-center gap-2">
							<div
								aria-hidden="true"
								className="absolute -start-4 top-1/2 -translate-y-1/2 w-4 h-0.5 bg-border"
							/>
							<Brain className="w-4 h-4 shrink-0" aria-hidden="true" />
							<span>{mindmap.subject}</span>
						</div>

						{/* Branch nodes */}
						{mindmap.branches.map((branch) => (
							<div
								key={branch.title}
								className="flex flex-col gap-2 ps-4 relative text-start"
							>
								<div
									aria-hidden="true"
									className="absolute -start-3 top-4 w-3.5 h-0.5 bg-border"
								/>

								<div className="p-2.5 rounded-lg border border-border bg-card text-foreground text-xs font-semibold relative flex items-center gap-2">
									<Folder
										className="w-3.5 h-3.5 text-accent-cyan shrink-0"
										aria-hidden="true"
									/>
									<span>{branch.title}</span>
								</div>

								<div className="flex flex-col gap-1.5 ps-4 relative">
									<div
										aria-hidden="true"
										className="absolute -start-3 top-0 bottom-4 w-0.5 bg-border"
									/>

									{branch.leaves.map((leaf) => (
										<Badge
											key={`${leaf.seconds}-${leaf.text}`}
											variant="outline"
											className="w-full h-auto whitespace-normal text-start p-2.5 rounded-lg border border-border bg-muted/30 text-muted-foreground hover:text-foreground hover:border-cyan-500/40 text-xs transition flex items-start justify-start gap-2 relative cursor-pointer"
											render={
												<button
													type="button"
													onClick={() => onSeek(leaf.seconds)}
													className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
												/>
											}
										>
											<div
												aria-hidden="true"
												className="absolute -start-4 top-1/2 -translate-y-1/2 w-4 h-0.5 bg-border"
											/>
											<Tag
												className="w-3.5 h-3.5 text-accent-cyan shrink-0 mt-0.5"
												aria-hidden="true"
											/>
											<div className="flex-1 flex flex-col gap-0.5">
												<span className="text-foreground font-medium">
													{leaf.text}
												</span>
												<span className="text-xs text-muted-foreground font-mono">
													{seekToLabel} {formatTime(leaf.seconds)}
												</span>
											</div>
										</Badge>
									))}
								</div>
							</div>
						))}
					</div>
				)}
			</div>
		</ScrollArea>
	);
}
