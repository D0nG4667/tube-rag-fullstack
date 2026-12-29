import { BookOpen, Loader2 } from "lucide-react";
import { CustomMarkdown } from "@/components/CustomMarkdown";
import SpotlightPanel from "@/components/SpotlightPanel";
import { ScrollArea } from "@/components/ui/scroll-area";

interface OutlineTabProps {
	outline: string;
	loading: boolean;
	isRtl: boolean;
	tabLabel: string;
	emptyLabel: string;
	generateLabel: string;
	onGenerate: () => void;
	onSeek: (seconds: number) => void;
}

export function OutlineTab({
	outline,
	loading,
	isRtl,
	tabLabel,
	emptyLabel,
	generateLabel,
	onGenerate,
	onSeek,
}: OutlineTabProps) {
	return (
		<ScrollArea className="flex-grow min-h-0">
			<div className="p-4 flex flex-col gap-4">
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
					<div className="flex-1 flex flex-col items-center justify-center gap-2 py-12">
						<Loader2
							className="w-6 h-6 text-accent-cyan animate-spin"
							aria-hidden="true"
						/>
						<span className="text-xs text-muted-foreground font-medium">
							{isRtl
								? "جاري إنشاء المخطط من النص..."
								: "Synthesizing outline from transcript..."}
						</span>
					</div>
				)}

				{outline && !loading && (
					<SpotlightPanel className="flex-1 p-4 rounded-xl border border-border bg-card/60 flex flex-col min-h-0">
						<span className="text-xs text-muted-foreground uppercase tracking-widest font-semibold mb-3 border-b border-border pb-1.5 block">
							{tabLabel}
						</span>
						<div className="text-xs text-foreground font-sans">
							<CustomMarkdown content={outline} onSeek={onSeek} isRtl={isRtl} />
						</div>
					</SpotlightPanel>
				)}
			</div>
		</ScrollArea>
	);
}
