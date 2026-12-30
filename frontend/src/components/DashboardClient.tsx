"use client";

import {
	Brain,
	CheckCircle2,
	Eye,
	EyeOff,
	Info,
	RefreshCw,
	Tv,
	WifiOff,
	XCircle,
} from "lucide-react";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PanelImperativeHandle } from "react-resizable-panels";
import ChatPanel from "@/components/ChatPanel";
import ControlDrawer from "@/components/ControlDrawer";
import MatrixCanvas from "@/components/MatrixCanvas";
import StudyStudio from "@/components/StudyStudio";
import {
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VideoPlayer, type VideoPlayerRef } from "@/components/VideoPlayer";
import { decryptApiKey, encryptApiKey } from "@/lib/crypto";
import { type Locale, translations } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { ByokSettingsDialog } from "./dashboard/ByokSettingsDialog";
import type { ShowToastFn, ToastMessage } from "./dashboard/types";
import { UnlockKeyDialog } from "./dashboard/UnlockKeyDialog";
import { useVideos } from "./dashboard/useVideos";
import { WorkspaceHeader } from "./dashboard/WorkspaceHeader";
import { WorkspaceSkeleton } from "./dashboard/WorkspaceSkeleton";

export function DashboardClient({ locale }: { locale: string }) {
	const t = translations[locale as Locale] || translations.en;
	const {
		videos,
		workspaces,
		selectedVideo,
		setSelectedVideo,
		selectedWorkspace,
		selectedWorkspaceId,
		setSelectedWorkspaceId,
		hasActiveJob,
		isOfflineFallback,
		fetchVideos,
		fetchWorkspaces,
	} = useVideos();

	const playerRef = useRef<VideoPlayerRef>(null);
	const rightPanelRef = useRef<PanelImperativeHandle>(null);
	const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const pendingSeekRef = useRef<number | null>(null);

	const [isChatFocused, setIsChatFocused] = useState(false);
	const [isDraggingLayout, setIsDraggingLayout] = useState(false);
	const [mounted, setMounted] = useState(false);
	const [isMobile, setIsMobile] = useState(false);
	const [isLeftOpen, setIsLeftOpen] = useState(true);
	const [isRightOpen, setIsRightOpen] = useState(true);
	const [isMobileVideoCollapsed, setIsMobileVideoCollapsed] = useState(false);

	// Custom Gemini API Key state (decrypted strictly in-memory only)
	const [geminiApiKey, setGeminiApiKey] = useState("");
	const [isSettingsOpen, setIsSettingsOpen] = useState(false);
	const [tempApiKey, setTempApiKey] = useState("");
	const [passphrase, setPassphrase] = useState("");
	const [showApiKey, setShowApiKey] = useState(false);
	const [hasSavedKey, setHasSavedKey] = useState(false);
	const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);
	const [unlockPassphrase, setUnlockPassphrase] = useState("");
	const [unlockError, setUnlockError] = useState("");
	const [toastMessage, setToastMessage] = useState<ToastMessage | null>(null);

	useEffect(() => {
		setMounted(true);
	}, []);

	// Use matchMedia change listener so mobile keyboard / address-bar resizes never close open drawers
	useEffect(() => {
		const mq = window.matchMedia("(max-width: 1023px)");
		const applyBreakpoint = (mobile: boolean) => {
			setIsMobile(mobile);
			setIsLeftOpen(!mobile);
			setIsRightOpen(!mobile);
		};
		applyBreakpoint(mq.matches);
		const onChange = (event: MediaQueryListEvent) => {
			applyBreakpoint(event.matches);
		};
		mq.addEventListener("change", onChange);
		return () => mq.removeEventListener("change", onChange);
	}, []);

	useEffect(() => {
		if (!isDraggingLayout) return;
		const handlePointerUp = () => setIsDraggingLayout(false);
		window.addEventListener("pointerup", handlePointerUp);
		return () => window.removeEventListener("pointerup", handlePointerUp);
	}, [isDraggingLayout]);

	// Cleanup pending toast timer on unmount
	useEffect(() => {
		return () => {
			if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		};
	}, []);

	const showToast = useCallback<ShowToastFn>(
		(text, type = "success", options) => {
			if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
			setToastMessage({ text, type, action: options?.action });
			toastTimerRef.current = setTimeout(() => {
				setToastMessage(null);
				toastTimerRef.current = null;
			}, options?.durationMs ?? 3000);
		},
		[],
	);

	// Detect locally encrypted BYOK envelope on load without blocking entry
	useEffect(() => {
		const saved = localStorage.getItem("tuberag_encrypted_gemini_key");
		if (saved) {
			setHasSavedKey(true);
		}
	}, []);

	// Ready (completed) video IDs in the currently active workspace
	const readyWorkspaceVideoIds = useMemo(() => {
		if (!selectedWorkspace) return undefined;
		const statusById = new Map(videos.map((v) => [v.id, v.status]));
		return selectedWorkspace.video_ids.filter((id) => {
			const st = statusById.get(id);
			return st === undefined ? true : st === "completed";
		});
	}, [selectedWorkspace, videos]);

	const handleSelectVideo = useCallback(
		(video: (typeof videos)[number]) => {
			setSelectedVideo(video);
			// Stay in workspace mode if the clicked video belongs to the active workspace
			if (
				selectedWorkspace &&
				!selectedWorkspace.video_ids.includes(video.id)
			) {
				setSelectedWorkspaceId(null);
			}
		},
		[selectedWorkspace, setSelectedVideo, setSelectedWorkspaceId],
	);

	const handleApiKeyExpired = useCallback(() => {
		if (hasSavedKey && !geminiApiKey) {
			setIsUnlockModalOpen(true);
		} else {
			setIsSettingsOpen(true);
		}
	}, [hasSavedKey, geminiApiKey]);

	// Apply queued seek after switching video via cross-video citation
	useEffect(() => {
		if (selectedVideo && pendingSeekRef.current !== null) {
			const seconds = pendingSeekRef.current;
			pendingSeekRef.current = null;
			setTimeout(() => playerRef.current?.seekTo(seconds), 350);
		}
	}, [selectedVideo]);

	const handleSaveKey = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (!tempApiKey.trim() || !passphrase.trim()) return;
		try {
			const encrypted = await encryptApiKey(
				tempApiKey.trim(),
				passphrase.trim(),
			);
			localStorage.setItem("tuberag_encrypted_gemini_key", encrypted);
			setGeminiApiKey(tempApiKey.trim());
			setHasSavedKey(true);
			setIsSettingsOpen(false);
			setTempApiKey("");
			setPassphrase("");
			showToast(
				locale === "ar"
					? "تم تشفير وحفظ مفتاحك بنجاح!"
					: "Gemini API key encrypted and saved successfully!",
				"success",
			);
		} catch (err) {
			console.error(err);
			showToast(
				locale === "ar" ? "فشل تشفير المفتاح." : "Error encrypting key.",
				"error",
			);
		}
	};

	const handleUnlockKey = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const saved = localStorage.getItem("tuberag_encrypted_gemini_key");
		if (!saved || !unlockPassphrase.trim()) return;
		setUnlockError("");
		try {
			const decrypted = await decryptApiKey(saved, unlockPassphrase.trim());
			setGeminiApiKey(decrypted);
			setIsUnlockModalOpen(false);
			setUnlockPassphrase("");
			showToast(
				locale === "ar"
					? "تم فك تشفير المفتاح بنجاح!"
					: "Key unlocked successfully!",
				"success",
			);
		} catch {
			setUnlockError(
				locale === "ar"
					? "فشل فك التشفير. يرجى التحقق من العبارة."
					: "Decryption failed. Please check your passphrase.",
			);
		}
	};

	const handleClearKey = () => {
		localStorage.removeItem("tuberag_encrypted_gemini_key");
		setGeminiApiKey("");
		setHasSavedKey(false);
		setIsSettingsOpen(false);
		showToast(
			locale === "ar"
				? "تم مسح مفتاح API من متصفحك."
				: "Custom API key cleared from browser storage.",
			"info",
		);
	};

	const handleSeek = useCallback((seconds: number) => {
		playerRef.current?.seekTo(seconds);
	}, []);

	const handleSeekVideo = useCallback(
		(targetVideoId: string, seconds: number) => {
			if (selectedVideo?.id === targetVideoId) {
				playerRef.current?.seekTo(seconds);
				return;
			}
			const found = videos.find((v) => v.id === targetVideoId);
			if (found) {
				pendingSeekRef.current = seconds;
				setSelectedVideo(found);
			}
		},
		[selectedVideo, videos, setSelectedVideo],
	);

	const handleToggleRightPanel = () => {
		if (isRightOpen) {
			rightPanelRef.current?.collapse();
		} else {
			rightPanelRef.current?.expand();
		}
	};

	if (!mounted) {
		return <WorkspaceSkeleton />;
	}

	return (
		<main className="relative h-screen w-full flex text-foreground overflow-hidden bg-background safe-area-inset">
			<MatrixCanvas
				active={hasActiveJob}
				selectedVideoId={selectedVideo?.id || ""}
				isFocused={isChatFocused}
			/>

			{!isMobile && (
				<ControlDrawer
					videos={videos}
					workspaces={workspaces}
					selectedVideoId={selectedVideo?.id || ""}
					selectedWorkspaceId={selectedWorkspaceId}
					onSelectVideo={handleSelectVideo}
					onSelectWorkspace={setSelectedWorkspaceId}
					onIngestSuccess={() => {
						fetchVideos();
						fetchWorkspaces();
					}}
					geminiApiKey={geminiApiKey}
					isOpen={isLeftOpen}
					onToggleOpen={() => setIsLeftOpen(!isLeftOpen)}
					locale={locale}
					onShowToast={showToast}
				/>
			)}

			<div className="flex-1 flex flex-col p-3 lg:p-6 overflow-hidden h-screen gap-3 lg:gap-5 z-10">
				<WorkspaceHeader
					locale={locale}
					isMobile={isMobile}
					isLeftOpen={isLeftOpen}
					setIsLeftOpen={setIsLeftOpen}
					isRightOpen={isRightOpen}
					onToggleRightPanel={handleToggleRightPanel}
					videos={videos}
					workspaces={workspaces}
					selectedVideo={selectedVideo}
					selectedWorkspaceId={selectedWorkspaceId}
					onSelectVideo={handleSelectVideo}
					onSelectWorkspace={setSelectedWorkspaceId}
					onRefreshVideos={fetchVideos}
					onRefreshWorkspaces={fetchWorkspaces}
					geminiApiKey={geminiApiKey}
					hasSavedKey={hasSavedKey}
					onOpenSettings={() => setIsSettingsOpen(true)}
					onOpenUnlock={() => setIsUnlockModalOpen(true)}
					onShowToast={showToast}
				/>

				{isOfflineFallback && (
					<div
						role="status"
						className="shrink-0 flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-medium"
					>
						<div className="flex items-center gap-2 min-w-0">
							<WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
							<span className="truncate">{t.offlineCatalogBanner}</span>
						</div>
						<button
							type="button"
							onClick={() => void fetchVideos()}
							className="min-h-[36px] lg:min-h-[28px] px-2.5 py-1 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
						>
							<RefreshCw className="w-3 h-3" aria-hidden="true" />
							<span>{t.retryBtn}</span>
						</button>
					</div>
				)}

				<div className="flex-1 flex flex-col lg:flex-row min-h-0 relative">
					{isMobile ? (
						<Tabs
							defaultValue="workspace"
							className="flex-grow flex flex-col min-h-0 w-full"
						>
							{/* Content area fills available height; single scroller per tab */}
							<div className="flex-1 min-h-0 relative">
								<TabsContent
									value="workspace"
									keepMounted
									className="absolute inset-0 flex flex-col gap-2.5 overflow-hidden data-hidden:hidden"
								>
									<div
										className={cn(
											"shrink-0 transition-all duration-300",
											isMobileVideoCollapsed ? "h-[52px]" : "",
										)}
									>
										<div className="glass-panel p-2.5 rounded-xl flex flex-col">
											<div className="flex items-center justify-between gap-2">
												<span className="text-xs text-muted-foreground font-semibold tracking-widest uppercase truncate">
													{selectedVideo?.title || t.videoPlayerEngine}
												</span>
												<button
													type="button"
													onClick={() =>
														setIsMobileVideoCollapsed(!isMobileVideoCollapsed)
													}
													aria-label={
														isMobileVideoCollapsed
															? t.expandVideo
															: t.collapseVideo
													}
													className="min-h-[44px] min-w-[44px] p-1.5 rounded-lg border border-border bg-muted/50 text-muted-foreground hover:text-foreground transition flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
												>
													{isMobileVideoCollapsed ? (
														<Eye className="w-4 h-4" aria-hidden="true" />
													) : (
														<EyeOff className="w-4 h-4" aria-hidden="true" />
													)}
												</button>
											</div>
											<div
												className={cn(
													"mt-2 w-full",
													isMobileVideoCollapsed && "hidden",
												)}
											>
												<VideoPlayer
													ref={playerRef}
													youtubeId={selectedVideo?.youtube_id || ""}
													emptyMessage={t.playerEmptyState}
												/>
											</div>
										</div>
									</div>

									<div className="flex-1 min-h-0 flex flex-col">
										<ChatPanel
											videoId={selectedVideo?.id || ""}
											videoTitle={selectedVideo?.title}
											videoStatus={selectedVideo?.status}
											workspaceId={selectedWorkspace?.id || null}
											workspaceName={selectedWorkspace?.name || null}
											workspaceVideoIds={readyWorkspaceVideoIds}
											onSeek={handleSeek}
											onSeekVideo={handleSeekVideo}
											onExitWorkspace={() => setSelectedWorkspaceId(null)}
											onFocusChange={setIsChatFocused}
											geminiApiKey={geminiApiKey}
											locale={locale}
											onApiKeyExpired={handleApiKeyExpired}
										/>
									</div>
								</TabsContent>

								<TabsContent
									value="studystudio"
									keepMounted
									className="absolute inset-0 flex flex-col overflow-hidden data-hidden:hidden"
								>
									<div className="flex-1 flex flex-col min-h-0 rounded-xl overflow-hidden border border-border">
										<StudyStudio
											videoId={selectedVideo?.id || ""}
											videoTitle={selectedVideo?.title || ""}
											videoStatus={selectedVideo?.status}
											onSeek={handleSeek}
											geminiApiKey={geminiApiKey}
											isOpen={true}
											onToggleOpen={() => {}}
											locale={locale}
											onApiKeyExpired={handleApiKeyExpired}
											onShowToast={showToast}
										/>
									</div>
								</TabsContent>
							</div>

							{/* Docked thumb-zone bottom navigation bar */}
							<div className="mt-2 shrink-0 safe-area-bottom">
								<TabsList className="grid w-full grid-cols-2 h-auto p-1 bg-muted/60 border border-border backdrop-blur-md rounded-xl shadow-lg">
									<TabsTrigger
										value="workspace"
										className="min-h-[48px] text-xs font-semibold py-2 flex items-center justify-center gap-1.5 rounded-lg"
									>
										<Tv
											className="w-4 h-4 text-accent-cyan"
											aria-hidden="true"
										/>
										<span>{t.playAndChatTab}</span>
									</TabsTrigger>
									<TabsTrigger
										value="studystudio"
										className="min-h-[48px] text-xs font-semibold py-2 flex items-center justify-center gap-1.5 rounded-lg"
									>
										<Brain
											className="w-4 h-4 text-accent-cyan"
											aria-hidden="true"
										/>
										<span>{t.studyStudio}</span>
									</TabsTrigger>
								</TabsList>
							</div>
						</Tabs>
					) : (
						<ResizablePanelGroup
							orientation="horizontal"
							className="flex-grow min-h-0 w-full"
						>
							<ResizablePanel
								defaultSize="45%"
								minSize="25%"
								maxSize="65%"
								className="flex flex-col min-h-0 px-3"
							>
								<div
									className="glass-panel p-4 rounded-xl flex-grow flex flex-col justify-center min-h-0 h-full"
									style={{ pointerEvents: isDraggingLayout ? "none" : "auto" }}
								>
									<span className="text-xs text-muted-foreground font-semibold tracking-widest mb-3 block">
										{t.videoPlayerEngine}
									</span>
									<VideoPlayer
										ref={playerRef}
										youtubeId={selectedVideo?.youtube_id || ""}
										emptyMessage={t.playerEmptyState}
									/>
								</div>
							</ResizablePanel>

							<ResizableHandle
								withHandle
								onPointerDown={() => setIsDraggingLayout(true)}
							/>

							<ResizablePanel
								defaultSize="30%"
								minSize="20%"
								className="flex flex-col min-h-0 px-3"
							>
								<div
									className="flex flex-col flex-1 min-h-0 h-full"
									style={{ pointerEvents: isDraggingLayout ? "none" : "auto" }}
								>
									<ChatPanel
										videoId={selectedVideo?.id || ""}
										videoTitle={selectedVideo?.title}
										videoStatus={selectedVideo?.status}
										workspaceId={selectedWorkspace?.id || null}
										workspaceName={selectedWorkspace?.name || null}
										workspaceVideoIds={readyWorkspaceVideoIds}
										onSeek={handleSeek}
										onSeekVideo={handleSeekVideo}
										onExitWorkspace={() => setSelectedWorkspaceId(null)}
										onFocusChange={setIsChatFocused}
										geminiApiKey={geminiApiKey}
										locale={locale}
										onApiKeyExpired={handleApiKeyExpired}
									/>
								</div>
							</ResizablePanel>

							<ResizableHandle
								withHandle
								onPointerDown={() => setIsDraggingLayout(true)}
							/>

							<ResizablePanel
								panelRef={rightPanelRef}
								defaultSize="25%"
								minSize="20%"
								maxSize="40%"
								collapsible={true}
								onResize={(size) => {
									const collapsed = size.asPercentage === 0;
									if (collapsed && isRightOpen) setIsRightOpen(false);
									else if (!collapsed && !isRightOpen) setIsRightOpen(true);
								}}
								className="flex flex-col min-h-0 px-3"
							>
								<div
									className="flex flex-col flex-1 min-h-0 h-full rounded-xl overflow-hidden border border-border"
									style={{ pointerEvents: isDraggingLayout ? "none" : "auto" }}
								>
									<StudyStudio
										videoId={selectedVideo?.id || ""}
										videoTitle={selectedVideo?.title || ""}
										videoStatus={selectedVideo?.status}
										onSeek={handleSeek}
										geminiApiKey={geminiApiKey}
										isOpen={isRightOpen}
										onToggleOpen={handleToggleRightPanel}
										locale={locale}
										onApiKeyExpired={handleApiKeyExpired}
										onShowToast={showToast}
									/>
								</div>
							</ResizablePanel>
						</ResizablePanelGroup>
					)}
				</div>
			</div>

			<ByokSettingsDialog
				open={isSettingsOpen}
				onOpenChange={setIsSettingsOpen}
				locale={locale}
				tempApiKey={tempApiKey}
				setTempApiKey={setTempApiKey}
				passphrase={passphrase}
				setPassphrase={setPassphrase}
				showApiKey={showApiKey}
				setShowApiKey={setShowApiKey}
				hasSavedKey={hasSavedKey}
				isKeyLocked={hasSavedKey && !geminiApiKey}
				onOpenUnlock={() => setIsUnlockModalOpen(true)}
				onSave={handleSaveKey}
				onClear={handleClearKey}
			/>

			<UnlockKeyDialog
				open={isUnlockModalOpen}
				onOpenChange={setIsUnlockModalOpen}
				locale={locale}
				unlockPassphrase={unlockPassphrase}
				setUnlockPassphrase={setUnlockPassphrase}
				unlockError={unlockError}
				onUnlock={handleUnlockKey}
				onSkip={() => {
					setIsUnlockModalOpen(false);
					showToast(
						locale === "ar"
							? "المتابعة باستخدام إعدادات مفتاح الخادم الافتراضي."
							: "Proceeding using default server API key settings.",
						"info",
					);
				}}
			/>

			{toastMessage && (
				<div
					role="status"
					aria-live="polite"
					className="fixed bottom-20 lg:bottom-6 end-4 lg:end-6 z-[100] animate-slide-up safe-area-bottom"
				>
					<div
						className={cn(
							"px-4 py-3 rounded-xl border backdrop-blur-md shadow-2xl flex items-center gap-3 text-xs font-semibold tracking-wide bg-popover/95 text-popover-foreground",
							toastMessage.type === "success" && "border-emerald-500/30",
							toastMessage.type === "error" && "border-rose-500/30",
							toastMessage.type === "info" && "border-cyan-500/30",
						)}
					>
						{toastMessage.type === "success" && (
							<CheckCircle2
								className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
								aria-hidden="true"
							/>
						)}
						{toastMessage.type === "error" && (
							<XCircle
								className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0"
								aria-hidden="true"
							/>
						)}
						{toastMessage.type === "info" && (
							<Info
								className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0"
								aria-hidden="true"
							/>
						)}
						<span>{toastMessage.text}</span>
						{toastMessage.action && (
							<button
								type="button"
								onClick={() => {
									const action = toastMessage.action;
									if (toastTimerRef.current) {
										clearTimeout(toastTimerRef.current);
										toastTimerRef.current = null;
									}
									setToastMessage(null);
									action?.onClick();
								}}
								className="min-h-[36px] lg:min-h-0 px-2.5 py-1 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 font-bold text-xs transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								{toastMessage.action.label}
							</button>
						)}
					</div>
				</div>
			)}
		</main>
	);
}

export default DashboardClient;
