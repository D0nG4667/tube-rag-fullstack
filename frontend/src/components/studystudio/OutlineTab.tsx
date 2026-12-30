import { AlertTriangle, BookOpen, RefreshCw } from "lucide-react";
import { CustomMarkdown } from "@/components/CustomMarkdown";
import SpotlightPanel from "@/components/SpotlightPanel";
import { ScrollArea } from "@/components/ui/scroll-area";

export interface OutlineTabProps {
	outline: string;
	loading: boolean;
	error?: string | null;
	isRtl: boolean;
	tabLabel: string;
	emptyLabel: string;
	generateLabel: string;
	regenerateLabel: string;
	retryLabel: string;
	onGenerate: () => void;
	onSeek: (seconds: number) => void;
}

export function OutlineTab({
	outline,
	loading,
	error = null,
	isRtl,
	tabLabel,
	emptyLabel,
	generateLabel,
	regenerateLabel,
	retryLabel,
	onGenerate,
	onSeek,
}: OutlineTabProps) {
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

				{!outline && !loading && (
					<div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-border rounded-xl bg-muted/30">
						<BookOpen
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
						className="p-4 rounded-xl border border-border bg-card/50 flex flex-col gap-3 animate-pulse"
					>
						<div className="h-3.5 w-32 rounded bg-muted" />
						<div className="h-px w-full bg-border" />
						<div className="h-3 w-4/5 rounded bg-muted/80" />
						<div className="h-3 w-full rounded bg-muted/70" />
						<div className="h-3 w-3/4 rounded bg-muted/60" />
						<div className="h-3 w-5/6 rounded bg-muted/70 mt-2" />
						<div className="h-3 w-2/3 rounded bg-muted/60" />
						<span className="text-xs text-muted-foreground font-medium pt-2">
							{isRtl
								? "جاري إنشاء المخطط من النص..."
								: "Synthesizing outline from transcript..."}
						</span>
					</div>
				)}

				{outline && !loading && (
					<SpotlightPanel className="flex-1 p-4 rounded-xl border border-border bg-card/60 flex flex-col min-h-0">
						<div className="flex items-center justify-between gap-2 mb-3 border-b border-border pb-2">
							<span className="text-xs text-muted-foreground uppercase tracking-widest font-semibold">
								{tabLabel}
							</span>
							<button
								type="button"
								onClick={onGenerate}
								className="min-h-[44px] lg:min-h-[32px] px-2.5 py-1 rounded-lg border border-border bg-muted/50 hover:bg-muted text-foreground text-xs font-semibold inline-flex items-center gap-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
								<span>{regenerateLabel}</span>
							</button>
						</div>
						<div className="text-xs text-foreground font-sans">
							<CustomMarkdown content={outline} onSeek={onSeek} isRtl={isRtl} />
						</div>
					</SpotlightPanel>
				)}
			</div>
		</ScrollArea>
	);
}
