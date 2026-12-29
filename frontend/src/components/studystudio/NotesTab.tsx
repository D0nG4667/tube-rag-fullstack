import { Download, Loader2, PenTool } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";

interface NotesTabProps {
	notes: string;
	loading: boolean;
	isRtl: boolean;
	tabLabel: string;
	emptyLabel: string;
	generateLabel: string;
	onGenerate: () => void;
	onDownloadImage: () => void;
}

export function NotesTab({
	notes,
	loading,
	isRtl,
	tabLabel,
	emptyLabel,
	generateLabel,
	onGenerate,
	onDownloadImage,
}: NotesTabProps) {
	return (
		<ScrollArea className="flex-grow min-h-0">
			<div className="p-4 flex flex-col gap-4">
				{!notes && !loading && (
					<div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-border rounded-xl bg-muted/30">
						<PenTool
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
					<div className="flex-1 flex flex-col items-center justify-center gap-2 py-12">
						<Loader2
							className="w-6 h-6 text-accent-cyan animate-spin"
							aria-hidden="true"
						/>
						<span className="text-xs text-muted-foreground font-medium">
							{isRtl
								? "جاري كتابة الملاحظات الدراسية..."
								: "Writing calligraphy study notes..."}
						</span>
					</div>
				)}

				{notes && !loading && (
					<div className="flex-grow flex flex-col min-h-0 relative animate-fade-in">
						<div className="flex items-center justify-between border-b border-border pb-2 mb-2 shrink-0">
							<span className="text-xs text-muted-foreground uppercase tracking-widest font-semibold">
								{tabLabel}
							</span>
							<button
								type="button"
								onClick={onDownloadImage}
								aria-label="Download study notes as PNG"
								className="min-h-[36px] px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 text-xs font-semibold transition flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								<Download className="w-3.5 h-3.5" aria-hidden="true" />
								<span>PNG</span>
							</button>
						</div>
						<div className="rounded-xl border border-border ruled-paper shadow-inner p-4 min-h-[300px]">
							<div
								className={`py-4 select-text leading-[28px] ${
									isRtl
										? "font-aref text-[17px] text-cyan-700 dark:text-cyan-300"
										: "font-caveat text-[20px] text-cyan-800 dark:text-cyan-200"
								}`}
								style={{
									direction: isRtl ? "rtl" : "ltr",
								}}
							>
								{notes.split("\n").map((line, idx) => (
									<div
										// biome-ignore lint/suspicious/noArrayIndexKey: static note lines
										key={`note-line-${idx}`}
										className="min-h-[28px] whitespace-pre-wrap"
									>
										{line}
									</div>
								))}
							</div>
						</div>
					</div>
				)}
			</div>
		</ScrollArea>
	);
}
