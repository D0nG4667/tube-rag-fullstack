"use client";

import { motion } from "framer-motion";
import {
	AlertTriangle,
	BrainCircuit,
	ChevronLeft,
	ChevronRight,
	Film,
	Folder,
	Library,
	Loader2,
	Plus,
	Search,
	Trash2,
	X,
} from "lucide-react";
import Link from "next/link";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import type {
	ShowToastFn,
	VideoNode,
	WorkspaceItem,
} from "@/components/dashboard/types";
import { WorkspaceManagerSection } from "@/components/drawer/WorkspaceManagerSection";
import Footer from "@/components/Footer";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { type Locale, translations } from "@/lib/translations";
import { getVideoPipelineStage } from "@/lib/videoStatus";

export interface ControlDrawerProps {
	videos: VideoNode[];
	workspaces?: WorkspaceItem[];
	selectedVideoId: string;
	selectedWorkspaceId?: string | null;
	onSelectVideo: (video: VideoNode) => void;
	onSelectWorkspace?: (workspaceId: string | null) => void;
	onIngestSuccess: () => void;
	geminiApiKey?: string;
	isOpen: boolean;
	onToggleOpen: () => void;
	locale?: string;
	onShowToast?: ShowToastFn;
}

const DEFAULT_YT_IDS = new Set(["dQw4w9WgXcQ", "-9bo8HlSxwQ"]);

export function ControlDrawer({
	videos,
	workspaces = [],
	selectedVideoId,
	selectedWorkspaceId = null,
	onSelectVideo,
	onSelectWorkspace,
	onIngestSuccess,
	geminiApiKey,
	isOpen,
	onToggleOpen,
	locale = "en",
	onShowToast,
}: ControlDrawerProps) {
	const t = translations[locale as Locale] || translations.en;
	const isRtl = locale === "ar";

	const [urlInput, setUrlInput] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [errorMsg, setErrorMsg] = useState("");
	const [searchQuery, setSearchQuery] = useState("");
	const [videoToDelete, setVideoToDelete] = useState<VideoNode | null>(null);
	const [pendingDeleteIds, setPendingDeleteIds] = useState<Set<string>>(
		() => new Set(),
	);
	const deleteTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
		new Map(),
	);

	useEffect(() => {
		const timers = deleteTimersRef.current;
		return () => {
			for (const timer of timers.values()) {
				clearTimeout(timer);
			}
			timers.clear();
		};
	}, []);

	const [manualPasteVideo, setManualPasteVideo] = useState<VideoNode | null>(
		null,
	);
	const [transcriptInput, setTranscriptInput] = useState("");
	const [isSubmittingManual, setIsSubmittingManual] = useState(false);
	const [manualError, setManualError] = useState("");

	const activeWorkspace =
		workspaces.find((ws) => ws.id === selectedWorkspaceId) || null;

	const handleManualSubmit = async () => {
		if (!manualPasteVideo || !transcriptInput.trim()) return;
		setIsSubmittingManual(true);
		setManualError("");

		try {
			const response = await fetch(
				`${process.env.NEXT_PUBLIC_API_URL}/api/v1/ingest/manual`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						...(geminiApiKey ? { "X-Gemini-API-Key": geminiApiKey } : {}),
					},
					body: JSON.stringify({
						video_id: manualPasteVideo.id,
						transcript_text: transcriptInput,
						...(selectedWorkspaceId
							? { workspace_id: selectedWorkspaceId }
							: {}),
					}),
				},
			);

			if (!response.ok) {
				const errorData = (await response.json()) as { detail?: string };
				throw new Error(errorData.detail || "Failed to submit transcript");
			}

			setManualPasteVideo(null);
			setTranscriptInput("");
			onIngestSuccess();
			onShowToast?.(
				isRtl
					? "تم إدخال النص وتفعيل المتجهات بنجاح!"
					: "Transcript submitted and embedded successfully!",
				"success",
			);
		} catch (err) {
			setManualError(err instanceof Error ? err.message : "Submission error");
		} finally {
			setIsSubmittingManual(false);
		}
	};

	const handleIngest = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (!urlInput.trim()) return;
		setIsSubmitting(true);
		setErrorMsg("");

		try {
			const response = await fetch(
				`${process.env.NEXT_PUBLIC_API_URL}/api/v1/ingest`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						...(geminiApiKey ? { "X-Gemini-API-Key": geminiApiKey } : {}),
					},
					body: JSON.stringify({
						url: urlInput,
						...(selectedWorkspaceId
							? { workspace_id: selectedWorkspaceId }
							: {}),
					}),
				},
			);

			if (!response.ok) {
				const errorData = (await response.json()) as { detail?: string };
				throw new Error(errorData.detail || "Failed to submit URL");
			}

			setUrlInput("");
			onIngestSuccess();
		} catch (err) {
			setErrorMsg(
				err instanceof Error ? err.message : "Network submission error",
			);
		} finally {
			setIsSubmitting(false);
		}
	};

	const confirmDeleteVideo = () => {
		if (!videoToDelete) return;
		const target = videoToDelete;
		const targetId = target.id;
		const targetTitle = target.title || target.youtube_id;
		setVideoToDelete(null);

		setPendingDeleteIds((prev) => {
			const next = new Set(prev);
			next.add(targetId);
			return next;
		});

		const restoreVideo = () => {
			const existingTimer = deleteTimersRef.current.get(targetId);
			if (existingTimer) {
				clearTimeout(existingTimer);
				deleteTimersRef.current.delete(targetId);
			}
			setPendingDeleteIds((prev) => {
				const next = new Set(prev);
				next.delete(targetId);
				return next;
			});
			onShowToast?.(t.videoRestoredToast, "info");
		};

		const timer = setTimeout(async () => {
			deleteTimersRef.current.delete(targetId);
			try {
				const response = await fetch(
					`${process.env.NEXT_PUBLIC_API_URL}/api/v1/videos/${targetId}`,
					{
						method: "DELETE",
					},
				);
				if (!response.ok) {
					throw new Error("Failed to delete video node");
				}
				onIngestSuccess();
			} catch (err) {
				setPendingDeleteIds((prev) => {
					const next = new Set(prev);
					next.delete(targetId);
					return next;
				});
				onShowToast?.(
					err instanceof Error ? err.message : "Failed to delete video",
					"error",
				);
			}
		}, 5000);

		deleteTimersRef.current.set(targetId, timer);

		if (onShowToast) {
			onShowToast(
				t.videoDeletedUndoToast.replace("{title}", targetTitle),
				"info",
				{
					durationMs: 5000,
					action: {
						label: t.undoBtn,
						onClick: restoreVideo,
					},
				},
			);
		}
	};

	const filteredVideos = videos.filter((vid) => {
		if (pendingDeleteIds.has(vid.id)) return false;
		const q = searchQuery.toLowerCase();
		return (
			vid.title?.toLowerCase().includes(q) ||
			vid.youtube_id?.toLowerCase().includes(q)
		);
	});

	return (
		<motion.aside
			animate={{ width: isOpen ? 320 : 0 }}
			transition={{ type: "spring", stiffness: 220, damping: 26 }}
			aria-label={t.sourcesTitle}
			className="h-full border-e border-border bg-background lg:bg-background/80 lg:backdrop-blur-2xl flex flex-col relative shrink-0 z-40 overflow-visible transition-colors duration-300"
		>
			<div
				className="w-[320px] flex-grow flex flex-col overflow-hidden"
				style={{
					opacity: isOpen ? 1 : 0,
					pointerEvents: isOpen ? "auto" : "none",
					transition: "opacity 0.2s ease-in-out",
				}}
			>
				{/* Header */}
				<div className="p-4 border-b border-border flex items-center gap-2">
					<Folder
						className="w-5 h-5 text-accent-cyan shrink-0"
						aria-hidden="true"
					/>
					<span className="font-semibold text-base text-gradient">
						{t.sourcesTitle}
					</span>
				</div>

				{/* Ingestion Form */}
				<div className="p-4 border-b border-border">
					<form onSubmit={handleIngest} className="flex flex-col gap-2">
						<label
							htmlFor="url-input"
							className="text-xs text-muted-foreground font-medium"
						>
							{t.ingestYoutubeVideo}
						</label>
						<div className="flex gap-2">
							<input
								id="url-input"
								type="text"
								value={urlInput}
								onChange={(e) => setUrlInput(e.target.value)}
								placeholder="https://youtube.com/watch?v=..."
								className="flex-1 min-h-[44px] lg:min-h-0 px-3 py-1.5 text-sm rounded-lg bg-muted/60 border border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan text-foreground placeholder-muted-foreground transition-colors"
								disabled={isSubmitting}
							/>
							<button
								type="submit"
								aria-label={t.ingestYoutubeVideo}
								className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-2 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 flex items-center justify-center transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-background"
								disabled={isSubmitting}
							>
								{isSubmitting ? (
									<Loader2
										className="w-4 h-4 animate-spin"
										aria-hidden="true"
									/>
								) : (
									<Plus className="w-4 h-4" aria-hidden="true" />
								)}
							</button>
						</div>
						{errorMsg && (
							<p
								role="alert"
								className="text-xs text-rose-600 dark:text-rose-400 mt-1"
							>
								{errorMsg}
							</p>
						)}
					</form>
				</div>

				{/* Sources & Workspaces */}
				<ScrollArea className="flex-1 min-h-0">
					<div className="p-4 flex flex-col gap-4">
						{/* Multi-video Workspace Folders */}
						{onSelectWorkspace && (
							<WorkspaceManagerSection
								workspaces={workspaces}
								videos={videos}
								selectedWorkspaceId={selectedWorkspaceId}
								onSelectWorkspace={onSelectWorkspace}
								onRefreshWorkspaces={onIngestSuccess}
								locale={locale}
								onShowToast={onShowToast}
							/>
						)}

						{/* Video Search & List */}
						<div className="flex flex-col gap-2 shrink-0">
							<span className="text-xs text-muted-foreground font-semibold tracking-wider">
								{t.historicalVideoNodes}
							</span>

							<div className="relative">
								<label htmlFor="video-search-input" className="sr-only">
									{t.searchPlaceholder}
								</label>
								<Search
									className="w-3.5 h-3.5 text-muted-foreground absolute start-2.5 top-1/2 -translate-y-1/2"
									aria-hidden="true"
								/>
								<input
									id="video-search-input"
									type="text"
									value={searchQuery}
									onChange={(e) => setSearchQuery(e.target.value)}
									placeholder={t.searchPlaceholder}
									className="w-full ps-8 pe-3 py-1.5 text-xs rounded-lg bg-muted/60 border border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan text-foreground placeholder-muted-foreground transition-colors"
								/>
							</div>
						</div>

						{filteredVideos.length === 0 ? (
							<div className="text-xs text-muted-foreground italic p-4 text-center">
								{searchQuery ? t.noMatchingVideos : t.noVideosIngested}
							</div>
						) : (
							<div className="flex flex-col gap-2">
								{filteredVideos.map((vid) => {
									const isLoadedInPlayer = vid.id === selectedVideoId;
									const isInActiveWorkspace = Boolean(
										activeWorkspace?.video_ids.includes(vid.id),
									);
									const stage = getVideoPipelineStage(vid.status);
									const stepLabel = t.stepOfFour.replace(
										"{current}",
										String(stage.stepIndex),
									);

									return (
										<div
											key={vid.id}
											className={`w-full text-start p-3 rounded-xl border text-sm transition flex flex-col gap-1.5 group/card relative ${
												isLoadedInPlayer
													? "bg-cyan-500/10 border-cyan-500/40 text-cyan-800 dark:text-cyan-300"
													: "bg-muted/30 border-border text-foreground hover:bg-muted/60"
											}`}
										>
											<div className="flex items-center justify-between gap-2 w-full">
												<button
													type="button"
													onClick={() => onSelectVideo(vid)}
													className="flex items-center gap-2 font-medium truncate flex-1 min-w-0 min-h-[44px] lg:min-h-0 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan rounded"
												>
													<Film
														className="w-4 h-4 shrink-0 text-muted-foreground group-hover/card:text-accent-cyan transition"
														aria-hidden="true"
													/>
													<span className="truncate">
														{vid.title || vid.youtube_id}
													</span>
												</button>

												{!DEFAULT_YT_IDS.has(vid.youtube_id) && (
													<button
														type="button"
														onClick={() => setVideoToDelete(vid)}
														aria-label={`Delete ${vid.title || vid.youtube_id}`}
														className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center opacity-100 lg:opacity-0 lg:group-hover/card:opacity-100 focus-visible:opacity-100 p-1.5 rounded-lg hover:bg-rose-500/15 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
													>
														<Trash2
															className="w-3.5 h-3.5"
															aria-hidden="true"
														/>
													</button>
												)}
											</div>

											<div className="flex justify-between items-center gap-2 text-xs w-full">
												<div className="flex items-center gap-1.5 min-w-0">
													<span className="text-muted-foreground font-mono truncate">
														{vid.youtube_id}
													</span>
													{isInActiveWorkspace && (
														<span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 shrink-0">
															{t.inWorkspaceBadge}
														</span>
													)}
												</div>

												<div className="flex items-center gap-1.5 shrink-0">
													<span
														aria-hidden="true"
														className={`inline-flex rounded-full h-2 w-2 ${
															stage.isReady
																? "bg-emerald-500"
																: stage.isFailed
																	? "bg-rose-500"
																	: "bg-amber-500"
														} ${stage.isProcessing ? "animate-pulse" : ""}`}
													/>
													<span
														className={`text-xs font-semibold tracking-wide ${
															stage.isReady
																? "text-emerald-700 dark:text-emerald-400"
																: stage.isFailed
																	? "text-rose-700 dark:text-rose-400"
																	: "text-amber-700 dark:text-amber-400"
														}`}
													>
														{t[stage.labelKey]}
													</span>
												</div>
											</div>

											{stage.isProcessing && (
												<div className="flex flex-col gap-1 pt-0.5">
													<div
														role="progressbar"
														aria-valuemin={1}
														aria-valuemax={4}
														aria-valuenow={stage.stepIndex}
														aria-label={`${t[stage.labelKey]} (${stepLabel})`}
														className="grid grid-cols-4 gap-1 h-1"
													>
														{([1, 2, 3, 4] as const).map((step) => (
															<div
																key={step}
																className={`rounded-full transition-colors ${
																	step <= stage.stepIndex
																		? "bg-amber-500"
																		: "bg-muted"
																}`}
															/>
														))}
													</div>
													<span className="text-[10px] text-muted-foreground font-medium">
														{stepLabel}
													</span>
												</div>
											)}

											{stage.isFailed && (
												<button
													type="button"
													onClick={() => setManualPasteVideo(vid)}
													className="mt-1 text-xs w-full min-h-[44px] lg:min-h-[36px] py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-400 hover:bg-accent-cyan hover:text-zinc-950 hover:border-accent-cyan transition flex items-center justify-center font-medium gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
												>
													<Plus className="w-3.5 h-3.5" aria-hidden="true" />
													<span>
														{isRtl ? "إدخال نص يدوي" : "Paste Transcript"}
													</span>
												</button>
											)}
										</div>
									);
								})}
							</div>
						)}
					</div>
				</ScrollArea>

				{/* Mobile-only Footer Actions */}
				<div className="lg:hidden p-4 border-t border-border bg-muted/20 flex flex-col gap-3 shrink-0">
					{selectedVideoId && (
						<div className="flex items-center gap-2 text-xs bg-muted/60 px-3 py-2 rounded-lg border border-border">
							<Library
								className="w-3.5 h-3.5 text-accent-cyan shrink-0"
								aria-hidden="true"
							/>
							<span className="font-mono text-muted-foreground truncate">
								{t.activeYtId}:{" "}
								{videos.find((v) => v.id === selectedVideoId)?.youtube_id || ""}
							</span>
						</div>
					)}
					<div className="grid grid-cols-2 gap-2">
						<Link
							href={`/${locale}/roadmap`}
							className="min-h-[44px] flex items-center justify-center gap-1.5 text-xs font-semibold py-2 px-3 rounded-lg border border-border bg-muted/50 text-foreground"
						>
							<BrainCircuit
								className="w-3.5 h-3.5 text-accent-cyan"
								aria-hidden="true"
							/>
							<span>{locale === "ar" ? "خريطة الطريق" : "Roadmap"}</span>
						</Link>
						<Link
							href={locale === "en" ? "/ar" : "/en"}
							className="min-h-[44px] flex items-center justify-center gap-1.5 text-xs font-semibold py-2 px-3 rounded-lg border border-border bg-muted/50 text-foreground"
						>
							{t.languageLabel}
						</Link>
					</div>
					<a
						href={
							process.env.NEXT_PUBLIC_COFFEE_URL ||
							"https://sociabuzz.com/gabcares/support"
						}
						target="_blank"
						rel="noopener noreferrer"
						className="min-h-[44px] flex items-center justify-center gap-2 text-xs font-semibold py-2 px-4 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400"
					>
						{t.buyMeCoffee}
					</a>
				</div>

				<Footer locale={locale} minimal />
			</div>

			{/* Desktop-only collapse pill */}
			<button
				type="button"
				onClick={onToggleOpen}
				aria-label={
					isOpen ? "Collapse sources drawer" : "Expand sources drawer"
				}
				className={`hidden lg:flex absolute top-1/2 -translate-y-1/2 z-50 w-5 h-10 rounded-full border border-border bg-card/90 text-muted-foreground hover:text-foreground transition shadow-md items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
					isRtl ? "-left-2.5" : "-right-2.5"
				}`}
			>
				{isOpen ? (
					isRtl ? (
						<ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
					) : (
						<ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
					)
				) : isRtl ? (
					<ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
				) : (
					<ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
				)}
			</button>

			{/* Delete Confirmation Modal */}
			<Dialog
				open={videoToDelete !== null}
				onOpenChange={(open) => !open && setVideoToDelete(null)}
			>
				<DialogContent
					showCloseButton={false}
					className="max-w-md p-6 bg-popover border border-border shadow-2xl rounded-2xl flex flex-col gap-4"
				>
					{videoToDelete && (
						<>
							<div className="flex justify-between items-center pb-2 border-b border-border gap-2">
								<div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
									<AlertTriangle className="w-5 h-5" aria-hidden="true" />
									<DialogTitle className="text-base font-semibold text-foreground">
										{isRtl ? "حذف عقدة الفيديو" : "Delete Video Node"}
									</DialogTitle>
								</div>
								<button
									type="button"
									onClick={() => setVideoToDelete(null)}
									aria-label="Close delete dialog"
									className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<X className="w-4 h-4" aria-hidden="true" />
								</button>
							</div>

							<DialogDescription className="text-xs text-muted-foreground leading-relaxed text-start">
								{isRtl
									? "هل أنت متأكد من حذف عقدة هذا الفيديو وجميع المتجهات الدلالية الخاصة بها؟"
									: "Are you sure you want to delete this historical video node and all its semantic vectors?"}
							</DialogDescription>

							<p className="font-mono text-xs bg-muted p-2.5 rounded-lg text-foreground border border-border truncate">
								{videoToDelete.title || videoToDelete.youtube_id}
							</p>

							<div className="flex gap-3 mt-2">
								<button
									type="button"
									onClick={() => setVideoToDelete(null)}
									className="flex-1 min-h-[44px] lg:min-h-0 py-2 text-sm rounded-lg font-semibold border border-border bg-muted/50 text-foreground hover:bg-muted transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									{isRtl ? "إلغاء" : "Cancel"}
								</button>
								<button
									type="button"
									onClick={confirmDeleteVideo}
									className="flex-1 min-h-[44px] lg:min-h-0 py-2 text-sm rounded-lg font-semibold bg-rose-600 hover:bg-rose-700 text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
								>
									{isRtl ? "حذف" : "Delete"}
								</button>
							</div>
						</>
					)}
				</DialogContent>
			</Dialog>

			{/* Manual Transcript Ingestion Modal */}
			<Dialog
				open={manualPasteVideo !== null}
				onOpenChange={(open) => {
					if (!open) {
						setManualPasteVideo(null);
						setTranscriptInput("");
						setManualError("");
					}
				}}
			>
				<DialogContent
					showCloseButton={false}
					className="max-w-xl p-6 bg-popover border border-border shadow-2xl rounded-2xl flex flex-col gap-4 text-start"
				>
					{manualPasteVideo && (
						<>
							<div className="flex justify-between items-center pb-2 border-b border-border gap-2">
								<div className="flex items-center gap-2 text-accent-cyan">
									<Plus className="w-5 h-5" aria-hidden="true" />
									<DialogTitle className="text-base font-semibold text-foreground">
										{isRtl
											? "إدخال نص تفريغ يدوي"
											: "Manual Transcript Ingestion"}
									</DialogTitle>
								</div>
								<button
									type="button"
									onClick={() => {
										setManualPasteVideo(null);
										setTranscriptInput("");
										setManualError("");
									}}
									aria-label="Close manual transcript dialog"
									className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<X className="w-4 h-4" aria-hidden="true" />
								</button>
							</div>

							<DialogDescription className="text-xs text-muted-foreground leading-relaxed">
								{isRtl
									? "واجهت خوادمنا صعوبة في جلب تفريغ الفيديو تلقائيًا. يمكنك لصق النص يدويًا أدناه:"
									: "Our servers could not fetch the transcript automatically. Paste the YouTube transcript below to index it:"}
							</DialogDescription>

							<div className="bg-muted/50 p-3 rounded-lg border border-border text-xs text-muted-foreground">
								<a
									href={`https://www.youtube.com/watch?v=${manualPasteVideo.youtube_id}`}
									target="_blank"
									rel="noopener noreferrer"
									className="text-cyan-700 dark:text-cyan-400 hover:underline font-semibold"
								>
									{isRtl ? "افتح الفيديو على YouTube" : "Open video on YouTube"}
								</a>
							</div>

							<div className="flex flex-col gap-2">
								<label
									htmlFor="transcript-paste"
									className="text-xs text-foreground font-medium"
								>
									{isRtl ? "نص التفريغ الملصق:" : "Pasted Transcript Text:"}
								</label>
								<textarea
									id="transcript-paste"
									rows={8}
									value={transcriptInput}
									onChange={(e) => setTranscriptInput(e.target.value)}
									placeholder={
										isRtl
											? "0:00\nمرحباً بكم في هذا الفيديو...\n0:05\nاليوم سنتحدث عن..."
											: "0:00\nNever gonna give you up\n0:02\nNever gonna let you down"
									}
									className="w-full px-3 py-2 text-xs rounded-lg bg-muted/50 border border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan text-foreground font-mono leading-normal resize-none"
									disabled={isSubmittingManual}
								/>
							</div>

							{manualError && (
								<p
									role="alert"
									className="text-xs text-rose-600 dark:text-rose-400"
								>
									{manualError}
								</p>
							)}

							<div className="flex gap-3 mt-2">
								<button
									type="button"
									onClick={() => {
										setManualPasteVideo(null);
										setTranscriptInput("");
										setManualError("");
									}}
									className="flex-1 min-h-[44px] lg:min-h-0 py-2 text-sm rounded-lg font-semibold border border-border bg-muted/50 text-foreground hover:bg-muted transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
									disabled={isSubmittingManual}
								>
									{isRtl ? "إلغاء" : "Cancel"}
								</button>
								<button
									type="button"
									onClick={handleManualSubmit}
									className="flex-1 min-h-[44px] lg:min-h-0 py-2 text-sm rounded-lg font-semibold bg-accent-cyan hover:bg-cyan-400 text-zinc-950 transition flex items-center justify-center gap-1.5 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
									disabled={isSubmittingManual || !transcriptInput.trim()}
								>
									{isSubmittingManual ? (
										<>
											<Loader2
												className="w-4 h-4 animate-spin"
												aria-hidden="true"
											/>
											<span>{isRtl ? "جاري الإدخال..." : "Ingesting..."}</span>
										</>
									) : (
										<span>
											{isRtl ? "حفظ النص وتفعيل المتجهات" : "Submit & Embed"}
										</span>
									)}
								</button>
							</div>
						</>
					)}
				</DialogContent>
			</Dialog>
		</motion.aside>
	);
}

export default ControlDrawer;
