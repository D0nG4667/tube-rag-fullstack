import {
	AlertTriangle,
	Download,
	Loader2,
	Mic,
	Pause,
	Play,
	Radio,
	RefreshCw,
	Volume2,
	VolumeX,
} from "lucide-react";
import type React from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { DialogueTurn } from "./types";
import { formatTime } from "./types";

export interface PodcastTabProps {
	script: DialogueTurn[];
	loadingScript: boolean;
	scriptError: string | null;
	audioUrl: string | null;
	loadingAudio: boolean;
	audioError: string | null;
	isPlaying: boolean;
	isUsingSpeechFallback: boolean;
	currentTurnIndex: number;
	isMuted: boolean;
	currentTime: number;
	duration: number;
	audioRef: React.RefObject<HTMLAudioElement | null>;
	isRtl: boolean;
	emptyLabel: string;
	generateLabel: string;
	regenerateLabel: string;
	retryLabel: string;
	discussionLabel: string;
	onGenerateScript: () => void;
	onPlayToggle: () => void;
	onMuteToggle: () => void;
	onDownloadAudio: () => void;
	onSeekAudio: (e: React.ChangeEvent<HTMLInputElement>) => void;
	onSelectTurn?: (index: number) => void;
	onAudioStateChange: (playing: boolean) => void;
	onAudioEnded: () => void;
	onTimeUpdate: (time: number) => void;
	onDurationChange: (dur: number) => void;
}

export function PodcastTab({
	script,
	loadingScript,
	scriptError,
	audioUrl,
	loadingAudio,
	audioError,
	isPlaying,
	isUsingSpeechFallback,
	currentTurnIndex,
	isMuted,
	currentTime,
	duration,
	audioRef,
	isRtl,
	emptyLabel,
	generateLabel,
	regenerateLabel,
	retryLabel,
	discussionLabel,
	onGenerateScript,
	onPlayToggle,
	onMuteToggle,
	onDownloadAudio,
	onSeekAudio,
	onSelectTurn,
	onAudioStateChange,
	onAudioEnded,
	onTimeUpdate,
	onDurationChange,
}: PodcastTabProps) {
	return (
		<ScrollArea className="flex-grow min-h-0">
			<div className="p-4 flex flex-col gap-4">
				{scriptError && !loadingScript && (
					<div
						role="alert"
						className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-medium flex flex-col gap-2.5 text-start"
					>
						<div className="flex items-start gap-2">
							<AlertTriangle
								className="w-4 h-4 shrink-0 mt-0.5"
								aria-hidden="true"
							/>
							<span>{scriptError}</span>
						</div>
						<button
							type="button"
							onClick={onGenerateScript}
							className="self-start min-h-[44px] lg:min-h-[34px] px-3 py-1.5 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
						>
							<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
							<span>{retryLabel}</span>
						</button>
					</div>
				)}

				{!script.length && !loadingScript && (
					<div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-border rounded-xl bg-muted/30">
						<Radio
							className="w-8 h-8 text-muted-foreground mb-2"
							aria-hidden="true"
						/>
						<span className="text-xs text-muted-foreground font-semibold uppercase tracking-wider mb-3">
							{emptyLabel}
						</span>
						<button
							type="button"
							onClick={onGenerateScript}
							className="min-h-[44px] lg:min-h-0 px-4 py-2 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 text-xs font-bold transition shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-background"
						>
							{generateLabel}
						</button>
					</div>
				)}

				{loadingScript && (
					<div aria-busy="true" className="flex flex-col gap-3 animate-pulse">
						<div className="h-24 rounded-xl border border-border bg-card/60" />
						<div className="h-16 rounded-xl border border-border bg-muted/40" />
						<div className="h-16 rounded-xl border border-border bg-muted/30" />
						<div className="h-16 rounded-xl border border-border bg-muted/40" />
						<span className="text-xs text-muted-foreground font-medium">
							{isRtl
								? "جاري إنشاء حوار البودكاست..."
								: "Synthesizing dialogue scripts from topics..."}
						</span>
					</div>
				)}

				{script.length > 0 && !loadingScript && (
					<div className="flex flex-col gap-4 animate-fade-in">
						{/* biome-ignore lint/a11y/useMediaCaption: synthesized dialogue accompanied by full inline transcript below */}
						<audio
							ref={audioRef}
							src={audioUrl || undefined}
							onPlay={() => onAudioStateChange(true)}
							onPause={() => onAudioStateChange(false)}
							onEnded={onAudioEnded}
							onTimeUpdate={() => {
								if (audioRef.current)
									onTimeUpdate(audioRef.current.currentTime);
							}}
							onDurationChange={() => {
								if (audioRef.current)
									onDurationChange(audioRef.current.duration);
							}}
							onLoadedMetadata={() => {
								if (audioRef.current)
									onDurationChange(audioRef.current.duration);
							}}
							className="hidden"
						/>

						<div className="p-4 rounded-xl border border-border bg-card/60 flex flex-col gap-3 shrink-0">
							<div className="flex justify-between items-center gap-2 flex-wrap">
								<span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
									{discussionLabel}
								</span>
								<div className="flex items-center gap-2">
									<div className="flex items-center gap-1.5">
										<span
											aria-hidden="true"
											className="w-2 h-2 rounded-full bg-accent-cyan"
										/>
										<span className="text-xs font-semibold text-cyan-700 dark:text-cyan-400">
											{isUsingSpeechFallback ? "SpeechSynthesis" : "Gemini TTS"}
										</span>
									</div>
									<button
										type="button"
										onClick={onGenerateScript}
										aria-label={regenerateLabel}
										title={regenerateLabel}
										className="min-h-[44px] lg:min-h-[30px] px-2 py-1 rounded-lg border border-border bg-muted/50 hover:bg-muted text-foreground text-xs font-semibold inline-flex items-center gap-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
									>
										<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
										<span className="hidden sm:inline">{regenerateLabel}</span>
									</button>
								</div>
							</div>

							{audioUrl && (
								<div className="flex items-center gap-2 bg-muted/60 px-3 py-2 rounded-lg border border-border shrink-0">
									<span className="text-xs font-mono text-muted-foreground w-10 select-none">
										{formatTime(currentTime)}
									</span>
									<input
										type="range"
										aria-label={
											isRtl
												? "شريط تقدم البودكاست"
												: "Podcast playback position"
										}
										min={0}
										max={duration || 100}
										value={currentTime}
										onChange={onSeekAudio}
										className="flex-1 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
									/>
									<span className="text-xs font-mono text-muted-foreground w-10 text-end select-none">
										{formatTime(duration)}
									</span>
								</div>
							)}

							<div className="flex items-center justify-between pt-2 border-t border-border">
								<div className="flex items-center gap-2">
									<button
										type="button"
										onClick={onMuteToggle}
										aria-label={isMuted ? "Unmute podcast" : "Mute podcast"}
										className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-2 rounded-lg bg-muted hover:bg-muted/80 transition text-foreground flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
									>
										{isMuted ? (
											<VolumeX className="w-4 h-4" aria-hidden="true" />
										) : (
											<Volume2 className="w-4 h-4" aria-hidden="true" />
										)}
									</button>

									{audioUrl && (
										<button
											type="button"
											onClick={onDownloadAudio}
											aria-label="Download podcast audio"
											className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-2 rounded-lg bg-muted hover:bg-muted/80 transition text-foreground flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
										>
											<Download className="w-4 h-4" aria-hidden="true" />
										</button>
									)}
								</div>

								<button
									type="button"
									onClick={onPlayToggle}
									disabled={loadingAudio}
									aria-label={isPlaying ? "Pause podcast" : "Play podcast"}
									className="min-h-[44px] min-w-[44px] p-2.5 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 transition flex items-center justify-center disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-background"
								>
									{loadingAudio ? (
										<Loader2
											className="w-4 h-4 animate-spin"
											aria-hidden="true"
										/>
									) : isPlaying ? (
										<Pause
											className="w-4 h-4 fill-zinc-950"
											aria-hidden="true"
										/>
									) : (
										<Play
											className="w-4 h-4 fill-zinc-950"
											aria-hidden="true"
										/>
									)}
								</button>
							</div>
						</div>

						{audioError && (
							<div
								role="alert"
								className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-medium flex items-start gap-2"
							>
								<AlertTriangle
									className="w-4 h-4 shrink-0 mt-0.5"
									aria-hidden="true"
								/>
								<span>{audioError}</span>
							</div>
						)}

						<div className="flex flex-col gap-3">
							{script.map((turn, i) => {
								const isActive = i === currentTurnIndex;
								const isRachel =
									turn.host === "Rachel" || turn.host === "Host A";
								return (
									<button
										key={`${turn.host}-${turn.text.slice(0, 48)}`}
										type="button"
										onClick={() => onSelectTurn?.(i)}
										aria-current={isActive ? "true" : undefined}
										className={`w-full text-start p-3 rounded-xl border text-xs leading-relaxed transition-all duration-200 flex flex-col gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
											isActive
												? "bg-cyan-500/10 border-cyan-500/50 text-foreground shadow-sm"
												: isRachel
													? "bg-card/80 border-border text-foreground hover:border-cyan-500/30"
													: "bg-muted/40 border-border text-muted-foreground hover:text-foreground hover:border-cyan-500/30"
										}`}
									>
										<span
											className={`inline-flex items-center gap-1.5 text-xs uppercase tracking-wider font-bold ${
												isActive || isRachel
													? "text-cyan-700 dark:text-cyan-400"
													: "text-zinc-600 dark:text-zinc-300"
											}`}
										>
											<Mic className="w-3.5 h-3.5" aria-hidden="true" />
											<span>{turn.host}</span>
										</span>
										<span>{turn.text}</span>
									</button>
								);
							})}
						</div>
					</div>
				)}
			</div>
		</ScrollArea>
	);
}
