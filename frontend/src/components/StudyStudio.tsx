"use client";

import {
	AlertTriangle,
	BookOpen,
	Check,
	ChevronLeft,
	ChevronRight,
	Clock,
	Copy,
	Download,
	Lightbulb,
	Linkedin,
	Network,
	PenTool,
	Printer,
	Radio,
	RotateCcw,
	Share2,
	Twitter,
	X,
	ZoomIn,
	ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type Locale, translations } from "@/lib/translations";
import { getVideoPipelineStage } from "@/lib/videoStatus";
import {
	buildShareSummary,
	downloadAudioUrl,
	downloadMindmapSvgElement,
	downloadNotesPng,
	downloadTextFile,
} from "./studystudio/exportHelpers";
import { MindmapSvg } from "./studystudio/MindmapSvg";
import { MindmapTab } from "./studystudio/MindmapTab";
import { NotesTab } from "./studystudio/NotesTab";
import { OutlineTab } from "./studystudio/OutlineTab";
import { PodcastTab } from "./studystudio/PodcastTab";
import {
	computeTurnTimings,
	findActiveTurnIndex,
} from "./studystudio/podcastTiming";
import type {
	DialogueTurn,
	MindmapData,
	StudyStudioProps,
	StudyStudioTab,
} from "./studystudio/types";

export function StudyStudio({
	videoId,
	videoTitle,
	videoStatus,
	onSeek,
	geminiApiKey,
	isOpen,
	onToggleOpen,
	locale = "en",
	onApiKeyExpired,
	onShowToast,
}: StudyStudioProps) {
	const t = translations[locale as Locale] || translations.en;
	const isRtl = locale === "ar";
	const [activeTab, setActiveTab] = useState<StudyStudioTab>("outline");

	const pipelineStage = videoStatus ? getVideoPipelineStage(videoStatus) : null;
	const isVideoBlocked = Boolean(
		videoId && pipelineStage && !pipelineStage.isReady,
	);

	// Outline State
	const [outline, setOutline] = useState("");
	const [loadingOutline, setLoadingOutline] = useState(false);
	const [outlineError, setOutlineError] = useState<string | null>(null);

	// Podcast State
	const [podcastScript, setPodcastScript] = useState<DialogueTurn[]>([]);
	const [loadingPodcast, setLoadingPodcast] = useState(false);
	const [isPlayingPodcast, setIsPlayingPodcast] = useState(false);
	const [isUsingSpeechFallback, setIsUsingSpeechFallback] = useState(false);
	const [currentPodcastIndex, setCurrentPodcastIndex] = useState(-1);
	const [isMuted, setIsMuted] = useState(false);
	const [podcastAudioUrl, setPodcastAudioUrl] = useState<string | null>(null);
	const [loadingAudio, setLoadingAudio] = useState(false);
	const [audioError, setAudioError] = useState<string | null>(null);
	const [currentTime, setCurrentTime] = useState(0);
	const [duration, setDuration] = useState(0);
	const [podcastScriptError, setPodcastScriptError] = useState<string | null>(
		null,
	);
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const podcastAudioUrlRef = useRef<string | null>(null);
	const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
	const speechCancelledRef = useRef(false);

	// Notes & Mindmap State
	const [notes, setNotes] = useState("");
	const [loadingNotes, setLoadingNotes] = useState(false);
	const [notesError, setNotesError] = useState<string | null>(null);
	const [mindmap, setMindmap] = useState<MindmapData | null>(null);
	const [loadingMindmap, setLoadingMindmap] = useState(false);
	const [mindmapError, setMindmapError] = useState<string | null>(null);
	const [isFullscreenMindmap, setIsFullscreenMindmap] = useState(false);
	const [mindmapZoom, setMindmapZoom] = useState(1);
	const [mindmapPan, setMindmapPan] = useState({ x: 0, y: 0 });
	const [isPanningMindmap, setIsPanningMindmap] = useState(false);
	const panStartRef = useRef<{
		pointerX: number;
		pointerY: number;
		originX: number;
		originY: number;
		moved: boolean;
	} | null>(null);

	const turnTimings = useMemo(
		() => computeTurnTimings(podcastScript, duration),
		[podcastScript, duration],
	);

	const effectiveTurnIndex = isUsingSpeechFallback
		? currentPodcastIndex
		: podcastAudioUrl && duration > 0 && (isPlayingPodcast || currentTime > 0)
			? findActiveTurnIndex(turnTimings, currentTime)
			: currentPodcastIndex;

	// Share menu & print state
	const [isShareOpen, setIsShareOpen] = useState(false);
	const [copied, setCopied] = useState(false);
	const [linkedinCopied, setLinkedinCopied] = useState(false);
	const [printMode, setPrintMode] = useState<"none" | "tab" | "mindmap">(
		"none",
	);
	const shareMenuRef = useRef<HTMLDivElement>(null);

	const stopSpeechSynthesis = useCallback(() => {
		speechCancelledRef.current = true;
		speechUtteranceRef.current = null;
		if (typeof window !== "undefined" && "speechSynthesis" in window) {
			window.speechSynthesis.cancel();
		}
		setIsUsingSpeechFallback(false);
		setCurrentPodcastIndex(-1);
		setIsPlayingPodcast(false);
	}, []);

	const replacePodcastAudioUrl = useCallback((nextUrl: string | null) => {
		if (podcastAudioUrlRef.current && podcastAudioUrlRef.current !== nextUrl) {
			URL.revokeObjectURL(podcastAudioUrlRef.current);
		}
		podcastAudioUrlRef.current = nextUrl;
		setPodcastAudioUrl(nextUrl);
	}, []);

	// Reset all tab states and revoke object URLs when switching videos
	// biome-ignore lint/correctness/useExhaustiveDependencies: explicit reset triggered on videoId changes
	useEffect(() => {
		if (audioRef.current) {
			audioRef.current.pause();
			audioRef.current.src = "";
		}
		stopSpeechSynthesis();
		replacePodcastAudioUrl(null);
		setOutline("");
		setLoadingOutline(false);
		setOutlineError(null);
		setPodcastScript([]);
		setLoadingPodcast(false);
		setLoadingAudio(false);
		setAudioError(null);
		setPodcastScriptError(null);
		setCurrentTime(0);
		setDuration(0);
		setNotes("");
		setLoadingNotes(false);
		setNotesError(null);
		setMindmap(null);
		setLoadingMindmap(false);
		setMindmapError(null);
		setIsFullscreenMindmap(false);
		setIsShareOpen(false);
		setPrintMode("none");
	}, [videoId, stopSpeechSynthesis, replacePodcastAudioUrl]);

	// Cleanup audio & object URLs on unmount
	useEffect(() => {
		return () => {
			if (audioRef.current) audioRef.current.pause();
			stopSpeechSynthesis();
			if (podcastAudioUrlRef.current) {
				URL.revokeObjectURL(podcastAudioUrlRef.current);
				podcastAudioUrlRef.current = null;
			}
		};
	}, [stopSpeechSynthesis]);

	// Close share dropdown on outside click or Escape
	useEffect(() => {
		if (!isShareOpen) return;
		const handleClickOutside = (event: MouseEvent) => {
			if (
				shareMenuRef.current &&
				!shareMenuRef.current.contains(event.target as Node)
			) {
				setIsShareOpen(false);
			}
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setIsShareOpen(false);
		};
		document.addEventListener("mousedown", handleClickOutside);
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [isShareOpen]);

	// Close fullscreen mindmap on Escape and reset pan/zoom state when toggled
	useEffect(() => {
		setMindmapZoom(1);
		setMindmapPan({ x: 0, y: 0 });
		setIsPanningMindmap(false);
		panStartRef.current = null;
		if (!isFullscreenMindmap) return;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setIsFullscreenMindmap(false);
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [isFullscreenMindmap]);

	const clampZoom = (val: number) => Math.min(2.5, Math.max(0.5, val));
	const handleResetMindmapView = () => {
		setMindmapZoom(1);
		setMindmapPan({ x: 0, y: 0 });
	};

	// Restore printMode after print dialog finishes
	useEffect(() => {
		const handleAfterPrint = () => {
			setPrintMode("none");
			document.body.removeAttribute("data-print-mode");
		};
		window.addEventListener("afterprint", handleAfterPrint);
		return () => {
			window.removeEventListener("afterprint", handleAfterPrint);
			document.body.removeAttribute("data-print-mode");
		};
	}, []);

	// Sync mute state with active Web Speech utterance
	useEffect(() => {
		if (speechUtteranceRef.current) {
			speechUtteranceRef.current.volume = isMuted ? 0 : 1;
		}
	}, [isMuted]);

	const headers = (): HeadersInit => ({
		"Content-Type": "application/json",
		...(geminiApiKey ? { "X-Gemini-API-Key": geminiApiKey } : {}),
	});

	const generateOutline = async () => {
		if (!videoId || isVideoBlocked) return;
		setLoadingOutline(true);
		setOutlineError(null);
		try {
			const res = await fetch(
				`${process.env.NEXT_PUBLIC_API_URL}/api/v1/notebook/outline`,
				{
					method: "POST",
					headers: headers(),
					body: JSON.stringify({ video_id: videoId }),
				},
			);
			if (!res.ok) {
				if (res.status === 429) onApiKeyExpired?.();
				throw new Error();
			}
			const data = (await res.json()) as { outline: string };
			setOutline(data.outline);
		} catch {
			setOutlineError(t.outlineErrorMsg);
		} finally {
			setLoadingOutline(false);
		}
	};

	const generateNotes = async () => {
		if (!videoId || isVideoBlocked) return;
		setLoadingNotes(true);
		setNotesError(null);
		try {
			const res = await fetch(
				`${process.env.NEXT_PUBLIC_API_URL}/api/v1/notebook/notes`,
				{
					method: "POST",
					headers: headers(),
					body: JSON.stringify({ video_id: videoId }),
				},
			);
			if (!res.ok) {
				if (res.status === 429) onApiKeyExpired?.();
				throw new Error();
			}
			const data = (await res.json()) as { notes: string };
			setNotes(data.notes);
		} catch {
			setNotesError(t.notesErrorMsg);
		} finally {
			setLoadingNotes(false);
		}
	};

	const generatePodcastScript = async () => {
		if (!videoId || isVideoBlocked) return;
		setLoadingPodcast(true);
		setAudioError(null);
		setPodcastScriptError(null);
		stopSpeechSynthesis();
		replacePodcastAudioUrl(null);
		try {
			const res = await fetch(
				`${process.env.NEXT_PUBLIC_API_URL}/api/v1/notebook/podcast`,
				{
					method: "POST",
					headers: headers(),
					body: JSON.stringify({ video_id: videoId }),
				},
			);
			if (!res.ok) {
				if (res.status === 429) onApiKeyExpired?.();
				throw new Error();
			}
			const data = (await res.json()) as { script: DialogueTurn[] };
			setPodcastScript(data.script);
		} catch {
			setPodcastScriptError(
				isRtl
					? "فشل في إنشاء سيناريو البودكاست. يرجى التحقق من إعدادات المفتاح والمحاولة لاحقاً."
					: "Failed to generate Podcast Script. Please check your API key configuration and try again.",
			);
		} finally {
			setLoadingPodcast(false);
		}
	};

	// Browser SpeechSynthesis fallback when Gemini TTS audio is unavailable
	const playWithSpeechFallback = (startIndex = 0) => {
		if (
			typeof window === "undefined" ||
			!("speechSynthesis" in window) ||
			podcastScript.length === 0
		) {
			return false;
		}
		window.speechSynthesis.cancel();
		speechCancelledRef.current = false;
		setIsUsingSpeechFallback(true);
		setIsPlayingPodcast(true);

		const voices = window.speechSynthesis.getVoices();
		const speakTurn = (idx: number) => {
			if (speechCancelledRef.current || idx >= podcastScript.length) {
				setCurrentPodcastIndex(-1);
				setIsPlayingPodcast(false);
				setIsUsingSpeechFallback(false);
				speechUtteranceRef.current = null;
				return;
			}
			const turn = podcastScript[idx];
			setCurrentPodcastIndex(idx);
			const cleanedText = turn.text.replace(/\[[^\]]+\]\s*/g, "");
			const utterance = new SpeechSynthesisUtterance(cleanedText);
			utterance.volume = isMuted ? 0 : 1;
			utterance.lang = isRtl ? "ar-SA" : "en-US";
			const isRachel = turn.host === "Rachel" || turn.host === "Host A";
			if (voices.length > 0) {
				utterance.voice = isRachel ? voices[0] : voices[1] || voices[0];
			}
			utterance.pitch = isRachel ? 1.08 : 0.92;
			utterance.onend = () => speakTurn(idx + 1);
			utterance.onerror = () => {
				setCurrentPodcastIndex(-1);
				setIsPlayingPodcast(false);
				setIsUsingSpeechFallback(false);
			};
			speechUtteranceRef.current = utterance;
			window.speechSynthesis.speak(utterance);
		};
		speakTurn(Math.max(0, Math.min(startIndex, podcastScript.length - 1)));
		return true;
	};

	const handleSelectPodcastTurn = (index: number) => {
		if (podcastAudioUrl && audioRef.current && turnTimings[index]) {
			const targetTime = turnTimings[index].startTime;
			audioRef.current.currentTime = targetTime;
			setCurrentTime(targetTime);
			setCurrentPodcastIndex(index);
			audioRef.current.play().catch(() => {});
			setIsPlayingPodcast(true);
			return;
		}
		playWithSpeechFallback(index);
	};

	const generatePodcastAudio = async () => {
		if (podcastScript.length === 0) return;
		setLoadingAudio(true);
		setAudioError(null);
		setCurrentTime(0);
		setDuration(0);
		stopSpeechSynthesis();
		try {
			const res = await fetch(
				`${process.env.NEXT_PUBLIC_API_URL}/api/v1/notebook/podcast-audio`,
				{
					method: "POST",
					headers: headers(),
					body: JSON.stringify({ script: podcastScript }),
				},
			);
			if (!res.ok) {
				if (res.status === 429) {
					onApiKeyExpired?.();
					throw new Error("QUOTA_ERROR");
				}
				throw new Error("GENERAL_ERROR");
			}
			const blob = await res.blob();
			const url = URL.createObjectURL(blob);
			replacePodcastAudioUrl(url);

			if (audioRef.current) {
				audioRef.current.src = url;
				audioRef.current.play().catch(() => {});
				setIsPlayingPodcast(true);
			}
		} catch (err) {
			const isQuota = err instanceof Error && err.message === "QUOTA_ERROR";
			const startedFallback = playWithSpeechFallback();
			if (isQuota) {
				setAudioError(
					isRtl
						? startedFallback
							? "انتهت حصة Gemini المجانية؛ تم التبديل إلى صوت المتصفح الاحتياطي."
							: "انتهت حصة Gemini المجانية. يرجى توفير مفتاح Gemini الخاص بك."
						: startedFallback
							? "Gemini TTS quota reached; using browser SpeechSynthesis fallback."
							: "Gemini Free Tier quota exceeded. Please configure your own Gemini API key.",
				);
			} else {
				setAudioError(
					isRtl
						? startedFallback
							? "تعذر توليد صوت Gemini؛ تم التبديل إلى صوت المتصفح الاحتياطي."
							: "فشل في توليد الصوت الطبيعي للبودكاست."
						: startedFallback
							? "Gemini TTS unavailable; playing via browser SpeechSynthesis fallback."
							: "Failed to generate natural podcast audio.",
				);
			}
		} finally {
			setLoadingAudio(false);
		}
	};

	const handlePlayPodcastAudio = () => {
		if (isUsingSpeechFallback) {
			stopSpeechSynthesis();
			return;
		}
		if (!podcastAudioUrl) {
			generatePodcastAudio();
			return;
		}
		if (audioRef.current) {
			if (isPlayingPodcast) {
				audioRef.current.pause();
				setIsPlayingPodcast(false);
			} else {
				audioRef.current.play().catch(() => {});
				setIsPlayingPodcast(true);
			}
		}
	};

	const generateMindmap = async () => {
		if (!videoId || isVideoBlocked) return;
		setLoadingMindmap(true);
		setMindmapError(null);
		try {
			const res = await fetch(
				`${process.env.NEXT_PUBLIC_API_URL}/api/v1/notebook/mindmap`,
				{
					method: "POST",
					headers: headers(),
					body: JSON.stringify({ video_id: videoId }),
				},
			);
			if (!res.ok) {
				if (res.status === 429) onApiKeyExpired?.();
				throw new Error();
			}
			const data = (await res.json()) as MindmapData;
			setMindmap(data);
		} catch {
			setMindmapError(
				isRtl
					? "فشل في إنشاء خريطة المفاهيم. يرجى التحقق من إعدادات المفتاح والمحاولة لاحقاً."
					: "Failed to generate Concept Map. Please check your API key configuration and try again.",
			);
		} finally {
			setLoadingMindmap(false);
		}
	};

	const handleCopy = () => {
		const shareText = buildShareSummary({
			videoTitle,
			activeTab,
			outline,
			podcastScript,
			mindmap,
			notes,
		});
		navigator.clipboard.writeText(shareText);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
		onShowToast?.(
			isRtl
				? "تم نسخ ملخص الدراسة بنجاح!"
				: "Study insights copied to clipboard!",
			"success",
		);
	};

	const printActiveTab = () => {
		onShowToast?.(
			isRtl ? "فتح نافذة الطباعة..." : "Opening print dialog...",
			"info",
		);
		document.body.dataset.printMode = "tab";
		setPrintMode("tab");
		setTimeout(() => window.print(), 100);
	};

	const printMindmapGraph = () => {
		if (!document.getElementById("mindmap-export-svg")) return;
		onShowToast?.(
			isRtl
				? "فتح نافذة طباعة خريطة المفاهيم..."
				: "Opening Mindmap print dialog...",
			"info",
		);
		document.body.dataset.printMode = "mindmap";
		setPrintMode("mindmap");
		setTimeout(() => window.print(), 100);
	};

	return (
		<div className="h-full w-full border-s border-border bg-card/80 backdrop-blur-2xl flex flex-col relative min-w-0 z-40 overflow-hidden transition-colors duration-300">
			<div
				className="h-full w-full flex flex-col overflow-hidden"
				style={{
					opacity: isOpen ? 1 : 0,
					pointerEvents: isOpen ? "auto" : "none",
					transition: "opacity 0.2s ease-in-out",
				}}
			>
				{/* Header */}
				<div className="p-4 border-b border-border flex items-center justify-between gap-2">
					<div className="flex flex-col gap-0.5 min-w-0">
						<div className="flex items-center gap-2 min-w-0">
							<BookOpen
								className="w-5 h-5 text-accent-cyan shrink-0"
								aria-hidden="true"
							/>
							<span className="font-semibold text-gradient text-sm uppercase tracking-wider truncate">
								{t.studyStudio}
							</span>
						</div>
						{videoTitle && (
							<span className="text-[11px] text-muted-foreground truncate ps-7">
								{t.scopeSingleVideo}: {videoTitle}
							</span>
						)}
					</div>

					<div className="flex items-center gap-2">
						<div ref={shareMenuRef} className="relative">
							<button
								type="button"
								onClick={() => setIsShareOpen(!isShareOpen)}
								aria-label={t.shareInsights}
								aria-haspopup="menu"
								aria-expanded={isShareOpen}
								className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 lg:w-9 lg:h-9 rounded-lg border border-border bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								<Share2 className="w-4 h-4" aria-hidden="true" />
							</button>

							{isShareOpen && (
								<div
									role="menu"
									className="absolute end-0 mt-2 w-52 rounded-xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 flex flex-col gap-1 z-50 shadow-2xl"
								>
									<button
										type="button"
										role="menuitem"
										onClick={handleCopy}
										className="w-full text-start px-3 py-2 text-xs rounded-lg hover:bg-muted flex items-center justify-between text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
									>
										<span className="flex items-center gap-2">
											<Copy className="w-3.5 h-3.5" aria-hidden="true" />
											{t.copyToClipboard}
										</span>
										{copied && (
											<Check
												className="w-3.5 h-3.5 text-emerald-500"
												aria-hidden="true"
											/>
										)}
									</button>
									<button
										type="button"
										role="menuitem"
										onClick={() => {
											const shareUrl =
												typeof window !== "undefined" &&
												!window.location.host.includes("localhost")
													? window.location.href
													: "https://tube-rag.gabcares.xyz";
											const xText = `Synthesized study insights for "${videoTitle.slice(0, 62)}" with TubeRAG! ${shareUrl}`;
											window.open(
												`https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}`,
												"_blank",
												"noopener,noreferrer",
											);
										}}
										className="w-full text-start px-3 py-2 text-xs rounded-lg hover:bg-muted flex items-center gap-2 text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
									>
										<Twitter
											className="w-3.5 h-3.5 text-accent-cyan"
											aria-hidden="true"
										/>
										{t.shareOnX}
									</button>
									<button
										type="button"
										role="menuitem"
										onClick={() => {
											const shareUrl =
												typeof window !== "undefined" &&
												!window.location.host.includes("localhost")
													? window.location.href
													: "https://tube-rag.gabcares.xyz";
											navigator.clipboard
												.writeText(
													`Generated structured study insights for "${videoTitle}" using TubeRAG.`,
												)
												.then(() => {
													setLinkedinCopied(true);
													setTimeout(() => setLinkedinCopied(false), 2000);
													onShowToast?.(
														isRtl
															? "تم نسخ وصف المنشور! يمكنك لصقه على LinkedIn."
															: "Post description copied for LinkedIn!",
														"success",
													);
												})
												.catch(() => {});
											window.open(
												`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`,
												"_blank",
												"noopener,noreferrer",
											);
										}}
										className="w-full text-start px-3 py-2 text-xs rounded-lg hover:bg-muted flex items-center justify-between text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
									>
										<span className="flex items-center gap-2">
											<Linkedin
												className="w-3.5 h-3.5 text-accent-cyan"
												aria-hidden="true"
											/>
											{t.shareOnLinkedIn}
										</span>
										{linkedinCopied && (
											<Check
												className="w-3.5 h-3.5 text-emerald-500"
												aria-hidden="true"
											/>
										)}
									</button>

									{activeTab === "outline" && outline && (
										<button
											type="button"
											role="menuitem"
											onClick={() => {
												downloadTextFile(
													outline,
													`outline-${videoId}.md`,
													"text/markdown",
												);
												onShowToast?.(
													isRtl
														? "تم تحميل المخطط التفصيلي!"
														: "Outline downloaded!",
													"success",
												);
											}}
											className="w-full text-start px-3 py-2 text-xs rounded-lg hover:bg-muted flex items-center gap-2 text-foreground transition border-t border-border mt-1 pt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
										>
											<Download
												className="w-3.5 h-3.5 text-accent-cyan"
												aria-hidden="true"
											/>
											Download Markdown (.md)
										</button>
									)}
									{activeTab === "podcast" && podcastAudioUrl && (
										<button
											type="button"
											role="menuitem"
											onClick={() => {
												downloadAudioUrl(podcastAudioUrl, videoId);
												onShowToast?.(
													isRtl
														? "تم تحميل الملف الصوتي!"
														: "Podcast audio downloaded!",
													"success",
												);
											}}
											className="w-full text-start px-3 py-2 text-xs rounded-lg hover:bg-muted flex items-center gap-2 text-foreground transition border-t border-border mt-1 pt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
										>
											<Download
												className="w-3.5 h-3.5 text-accent-cyan"
												aria-hidden="true"
											/>
											Download Audio (.wav)
										</button>
									)}
									{activeTab === "mindmap" && mindmap && (
										<button
											type="button"
											role="menuitem"
											onClick={() => {
												if (downloadMindmapSvgElement(videoId)) {
													onShowToast?.(
														isRtl
															? "تم تحميل خريطة المفاهيم!"
															: "Mindmap SVG downloaded!",
														"success",
													);
												}
											}}
											className="w-full text-start px-3 py-2 text-xs rounded-lg hover:bg-muted flex items-center gap-2 text-foreground transition border-t border-border mt-1 pt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
										>
											<Download
												className="w-3.5 h-3.5 text-accent-cyan"
												aria-hidden="true"
											/>
											Download SVG (.svg)
										</button>
									)}
									{activeTab === "notes" && notes && (
										<>
											<button
												type="button"
												role="menuitem"
												onClick={() => {
													downloadNotesPng(notes, videoId, isRtl);
													onShowToast?.(
														isRtl
															? "تم تحميل الملاحظات المصورة!"
															: "Notes image downloaded!",
														"success",
													);
												}}
												className="w-full text-start px-3 py-2 text-xs rounded-lg hover:bg-muted flex items-center gap-2 text-foreground transition border-t border-border mt-1 pt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
											>
												<Download
													className="w-3.5 h-3.5 text-accent-cyan"
													aria-hidden="true"
												/>
												Download Notes (.png)
											</button>
											<button
												type="button"
												role="menuitem"
												onClick={() => {
													downloadTextFile(
														notes,
														`notes-${videoId}.txt`,
														"text/plain",
													);
													onShowToast?.(
														isRtl
															? "تم تحميل الملاحظات النصية!"
															: "Text notes downloaded!",
														"success",
													);
												}}
												className="w-full text-start px-3 py-2 text-xs rounded-lg hover:bg-muted flex items-center gap-2 text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
											>
												<Download
													className="w-3.5 h-3.5 text-accent-cyan"
													aria-hidden="true"
												/>
												Download Notes (.txt)
											</button>
										</>
									)}

									<button
										type="button"
										role="menuitem"
										onClick={() => {
											printActiveTab();
											setIsShareOpen(false);
										}}
										className="w-full text-start px-3 py-2 text-xs rounded-lg hover:bg-muted flex items-center gap-2 text-foreground transition border-t border-border mt-1 pt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
									>
										<Printer
											className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
											aria-hidden="true"
										/>
										{t.downloadPdf}
									</button>
								</div>
							)}
						</div>

						<button
							type="button"
							onClick={onToggleOpen}
							aria-label={t.closeStudyStudio}
							className="hidden lg:flex w-9 h-9 rounded-lg border border-border bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
						>
							<X className="w-4 h-4" aria-hidden="true" />
						</button>
					</div>
				</div>

				{/* Tabs */}
				<Tabs
					value={activeTab}
					onValueChange={(val) => {
						setActiveTab(val as StudyStudioTab);
						setIsShareOpen(false);
					}}
					className="flex-grow flex flex-col min-h-0"
				>
					<TabsList className="w-full flex justify-start overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] border-b border-border p-1 bg-muted/30 gap-1 shrink-0 rounded-none">
						<TabsTrigger
							value="outline"
							className="flex-1 shrink-0 min-w-[110px] md:min-w-0 min-h-[44px] lg:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 data-active:bg-cyan-500/10 data-active:text-cyan-700 dark:data-active:text-cyan-400 data-active:border-cyan-500/30"
						>
							<BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
							{t.outlineTab}
						</TabsTrigger>
						<TabsTrigger
							value="podcast"
							className="flex-1 shrink-0 min-w-[110px] md:min-w-0 min-h-[44px] lg:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 data-active:bg-cyan-500/10 data-active:text-cyan-700 dark:data-active:text-cyan-400 data-active:border-cyan-500/30"
						>
							<Radio className="w-3.5 h-3.5" aria-hidden="true" />
							{t.podcastTab}
						</TabsTrigger>
						<TabsTrigger
							value="mindmap"
							className="flex-1 shrink-0 min-w-[110px] md:min-w-0 min-h-[44px] lg:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 data-active:bg-cyan-500/10 data-active:text-cyan-700 dark:data-active:text-cyan-400 data-active:border-cyan-500/30"
						>
							<Network className="w-3.5 h-3.5" aria-hidden="true" />
							{t.conceptMapTab}
						</TabsTrigger>
						<TabsTrigger
							value="notes"
							className="flex-1 shrink-0 min-w-[110px] md:min-w-0 min-h-[44px] lg:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 data-active:bg-cyan-500/10 data-active:text-cyan-700 dark:data-active:text-cyan-400 data-active:border-cyan-500/30"
						>
							<PenTool className="w-3.5 h-3.5" aria-hidden="true" />
							{t.notesTab}
						</TabsTrigger>
					</TabsList>

					<div className="flex-1 min-h-0 flex flex-col relative">
						{isVideoBlocked && pipelineStage ? (
							<div
								role="status"
								className="m-4 p-5 rounded-xl border border-dashed border-border bg-muted/30 flex flex-col items-center justify-center text-center gap-2.5"
							>
								{pipelineStage.isFailed ? (
									<AlertTriangle
										className="w-8 h-8 text-rose-500"
										aria-hidden="true"
									/>
								) : (
									<Clock
										className="w-8 h-8 text-amber-500"
										aria-hidden="true"
									/>
								)}
								<span className="text-xs font-bold uppercase tracking-wider text-foreground">
									{pipelineStage.isFailed
										? t.videoFailedGateTitle
										: `${t.videoIndexingGateTitle} — ${t[pipelineStage.labelKey]}`}
								</span>
								<p className="text-xs text-muted-foreground leading-relaxed max-w-xs">
									{pipelineStage.isFailed
										? t.videoFailedGateDesc
										: t.videoIndexingGateDesc}
								</p>
							</div>
						) : (
							<>
								<TabsContent
									value="outline"
									keepMounted
									className="absolute inset-0 flex flex-col outline-none data-hidden:hidden"
								>
									<OutlineTab
										outline={outline}
										loading={loadingOutline}
										error={outlineError}
										isRtl={isRtl}
										tabLabel={t.outlineTab}
										emptyLabel={t.noOutline}
										generateLabel={t.generateOutlineBtn}
										regenerateLabel={t.regenerateBtn}
										retryLabel={t.retryBtn}
										onGenerate={generateOutline}
										onSeek={onSeek}
									/>
								</TabsContent>

								<TabsContent
									value="podcast"
									keepMounted
									className="absolute inset-0 flex flex-col outline-none data-hidden:hidden"
								>
									<PodcastTab
										script={podcastScript}
										loadingScript={loadingPodcast}
										scriptError={podcastScriptError}
										audioUrl={podcastAudioUrl}
										loadingAudio={loadingAudio}
										audioError={audioError}
										isPlaying={isPlayingPodcast}
										isUsingSpeechFallback={isUsingSpeechFallback}
										currentTurnIndex={effectiveTurnIndex}
										isMuted={isMuted}
										currentTime={currentTime}
										duration={duration}
										audioRef={audioRef}
										isRtl={isRtl}
										emptyLabel={t.noPodcast}
										generateLabel={t.generatePodcastBtn}
										regenerateLabel={t.regenerateBtn}
										retryLabel={t.retryBtn}
										discussionLabel={t.audioOverviewDiscussion}
										onGenerateScript={generatePodcastScript}
										onPlayToggle={handlePlayPodcastAudio}
										onMuteToggle={() => {
											const next = !isMuted;
											setIsMuted(next);
											if (audioRef.current) audioRef.current.muted = next;
										}}
										onDownloadAudio={() => {
											if (podcastAudioUrl) {
												downloadAudioUrl(podcastAudioUrl, videoId);
												onShowToast?.(
													isRtl
														? "تم تحميل الملف الصوتي!"
														: "Podcast audio downloaded!",
													"success",
												);
											}
										}}
										onSeekAudio={(e) => {
											const val = Number(e.target.value);
											setCurrentTime(val);
											if (audioRef.current) audioRef.current.currentTime = val;
										}}
										onSelectTurn={handleSelectPodcastTurn}
										onAudioStateChange={setIsPlayingPodcast}
										onAudioEnded={() => {
											setIsPlayingPodcast(false);
											setCurrentPodcastIndex(-1);
											setCurrentTime(0);
										}}
										onTimeUpdate={setCurrentTime}
										onDurationChange={setDuration}
									/>
								</TabsContent>

								<TabsContent
									value="mindmap"
									keepMounted
									className="absolute inset-0 flex flex-col outline-none data-hidden:hidden"
								>
									<MindmapTab
										mindmap={mindmap}
										loading={loadingMindmap}
										error={mindmapError}
										isRtl={isRtl}
										tabLabel={t.conceptMapTab}
										emptyLabel={t.noMindmap}
										generateLabel={t.generateMindmapBtn}
										regenerateLabel={t.regenerateBtn}
										retryLabel={t.retryBtn}
										fullscreenLabel={t.fullscreenGraph}
										previewLabel={t.mindmapPreviewLabel}
										seekToLabel={t.seekPlaybackTo}
										onGenerate={generateMindmap}
										onDownloadSvg={() => {
											if (downloadMindmapSvgElement(videoId)) {
												onShowToast?.(
													isRtl
														? "تم تحميل خريطة المفاهيم!"
														: "Mindmap SVG downloaded!",
													"success",
												);
											}
										}}
										onOpenFullscreen={() => setIsFullscreenMindmap(true)}
										onSeek={onSeek}
									/>
								</TabsContent>

								<TabsContent
									value="notes"
									keepMounted
									className="absolute inset-0 flex flex-col outline-none data-hidden:hidden"
								>
									<NotesTab
										notes={notes}
										loading={loadingNotes}
										error={notesError}
										isRtl={isRtl}
										tabLabel={t.notesTab}
										emptyLabel={t.noNotes}
										generateLabel={t.generateNotesBtn}
										regenerateLabel={t.regenerateBtn}
										retryLabel={t.retryBtn}
										onGenerate={generateNotes}
										onDownloadImage={() => {
											downloadNotesPng(notes, videoId, isRtl);
											onShowToast?.(
												isRtl
													? "تم تحميل الملاحظات المصورة!"
													: "Notes image downloaded!",
												"success",
											);
										}}
									/>
								</TabsContent>
							</>
						)}
					</div>
				</Tabs>
			</div>

			{/* Desktop-only collapse pill toggle */}
			<button
				type="button"
				onClick={onToggleOpen}
				aria-label={isOpen ? "Collapse StudyStudio" : "Expand StudyStudio"}
				className={`hidden lg:flex absolute top-1/2 -translate-y-1/2 z-50 w-5 h-10 rounded-full border border-border bg-card/90 text-muted-foreground hover:text-foreground transition shadow-md items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
					isRtl ? "-right-2.5" : "-left-2.5"
				}`}
			>
				{isOpen ? (
					isRtl ? (
						<ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
					) : (
						<ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
					)
				) : isRtl ? (
					<ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
				) : (
					<ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
				)}
			</button>

			{/* Fullscreen Mindmap Dialog (keyboard accessible) */}
			{isFullscreenMindmap && mindmap && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label={t.conceptMapTab}
					className="fixed inset-0 z-50 bg-zinc-950/95 backdrop-blur-xl flex flex-col p-6 overflow-hidden safe-area-inset"
				>
					<div className="flex items-center justify-between border-b border-zinc-800 pb-4 mb-4 shrink-0 gap-3">
						<div className="flex flex-col gap-1 min-w-0">
							<h3 className="text-sm font-bold uppercase tracking-widest text-cyan-400 flex items-center gap-2">
								<Network className="w-4 h-4 shrink-0" aria-hidden="true" />
								{t.conceptMapTab}
							</h3>
							<span className="text-xs text-zinc-400 truncate max-w-xl">
								{videoTitle}
							</span>
						</div>
						<div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
							<div className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 p-0.5">
								<button
									type="button"
									onClick={() =>
										setMindmapZoom((z) =>
											clampZoom(Number((z - 0.2).toFixed(2))),
										)
									}
									aria-label={t.zoomOut}
									title={t.zoomOut}
									className="min-h-[44px] min-w-[44px] lg:min-h-[30px] lg:min-w-[30px] rounded-md text-zinc-200 hover:bg-zinc-800 flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<ZoomOut className="w-4 h-4" aria-hidden="true" />
								</button>
								<span className="text-[11px] font-mono text-zinc-300 min-w-[42px] text-center select-none">
									{Math.round(mindmapZoom * 100)}%
								</span>
								<button
									type="button"
									onClick={() =>
										setMindmapZoom((z) =>
											clampZoom(Number((z + 0.2).toFixed(2))),
										)
									}
									aria-label={t.zoomIn}
									title={t.zoomIn}
									className="min-h-[44px] min-w-[44px] lg:min-h-[30px] lg:min-w-[30px] rounded-md text-zinc-200 hover:bg-zinc-800 flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<ZoomIn className="w-4 h-4" aria-hidden="true" />
								</button>
								<button
									type="button"
									onClick={handleResetMindmapView}
									aria-label={t.resetZoom}
									title={t.resetZoom}
									className="min-h-[44px] min-w-[44px] lg:min-h-[30px] lg:min-w-[30px] rounded-md text-zinc-200 hover:bg-zinc-800 flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
								</button>
							</div>
							<button
								type="button"
								onClick={printMindmapGraph}
								className="min-h-[44px] lg:min-h-[34px] px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								{t.downloadPdf}
							</button>
							<button
								type="button"
								onClick={() => setIsFullscreenMindmap(false)}
								className="min-h-[44px] lg:min-h-[34px] px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
							>
								{t.closeFullscreen}
							</button>
						</div>
					</div>

					<div
						onWheel={(e) => {
							e.preventDefault();
							const delta = e.deltaY < 0 ? 0.12 : -0.12;
							setMindmapZoom((z) => clampZoom(Number((z + delta).toFixed(2))));
						}}
						onPointerDown={(e) => {
							if (e.button !== 0) return;
							panStartRef.current = {
								pointerX: e.clientX,
								pointerY: e.clientY,
								originX: mindmapPan.x,
								originY: mindmapPan.y,
								moved: false,
							};
							setIsPanningMindmap(true);
						}}
						onPointerMove={(e) => {
							const start = panStartRef.current;
							if (!start) return;
							const dx = e.clientX - start.pointerX;
							const dy = e.clientY - start.pointerY;
							if (Math.hypot(dx, dy) > 5) {
								start.moved = true;
							}
							if (start.moved) {
								setMindmapPan({
									x: start.originX + dx,
									y: start.originY + dy,
								});
							}
						}}
						onPointerUp={() => {
							setIsPanningMindmap(false);
							if (panStartRef.current && !panStartRef.current.moved) {
								panStartRef.current = null;
							} else {
								setTimeout(() => {
									panStartRef.current = null;
								}, 0);
							}
						}}
						onPointerLeave={() => {
							setIsPanningMindmap(false);
							panStartRef.current = null;
						}}
						className={`flex-1 flex items-center justify-center bg-zinc-950/40 rounded-2xl border border-zinc-800 shadow-inner relative overflow-hidden select-none touch-none ${
							isPanningMindmap ? "cursor-grabbing" : "cursor-grab"
						}`}
					>
						<div
							style={{
								transform: `translate(${mindmapPan.x}px, ${mindmapPan.y}px) scale(${mindmapZoom})`,
								transformOrigin: "center center",
							}}
							className={`w-full h-full flex items-center justify-center ${
								isPanningMindmap ? "" : "transition-transform duration-150"
							}`}
						>
							<MindmapSvg
								data={mindmap}
								idPrefix="fullscreen"
								className="w-full h-full max-w-5xl max-h-[85vh]"
								interactive
								onSelectLeaf={(seconds) => {
									if (panStartRef.current?.moved) return;
									onSeek(seconds);
									setIsFullscreenMindmap(false);
								}}
							/>
						</div>
					</div>

					<div className="text-xs text-zinc-400 text-center mt-3 font-medium flex items-center justify-center gap-1.5">
						<Lightbulb
							className="w-3.5 h-3.5 text-accent-cyan shrink-0"
							aria-hidden="true"
						/>
						<span>{t.panZoomHint}</span>
					</div>
				</div>
			)}

			{/* React-rendered print report (XSS-safe) */}
			<div
				id="studystudio-print-root"
				className={`hidden print:block text-zinc-950 bg-white p-8 max-w-4xl mx-auto font-sans leading-relaxed ${printMode === "mindmap" ? "print:hidden" : ""}`}
			>
				<div className="border-b-2 border-zinc-900 pb-6 mb-8 text-center">
					<h1 className="text-3xl font-black uppercase tracking-wider mb-2">
						TubeRAG Study Report
					</h1>
					<p className="text-sm font-semibold text-zinc-600">{videoTitle}</p>
					<p className="text-xs text-zinc-500 font-mono mt-1">
						Generated dynamically via TubeRAG
					</p>
				</div>

				{activeTab === "outline" && outline && (
					<div className="mb-10">
						<h2 className="text-xl font-bold border-b border-zinc-300 pb-2 mb-4 text-zinc-800 uppercase tracking-wide">
							I. Lecture Outline
						</h2>
						<div className="text-sm text-zinc-800 whitespace-pre-wrap leading-relaxed">
							{outline}
						</div>
					</div>
				)}

				{activeTab === "podcast" && podcastScript.length > 0 && (
					<div className="mb-10">
						<h2 className="text-xl font-bold border-b border-zinc-300 pb-2 mb-4 text-zinc-800 uppercase tracking-wide">
							II. Podcast Transcript
						</h2>
						<div className="flex flex-col gap-4">
							{podcastScript.map((turn, idx) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: static print transcript order
								<div key={idx} className="text-sm">
									<strong className="text-zinc-900 uppercase tracking-wider text-xs block mb-1">
										{turn.host}:
									</strong>
									<p className="text-zinc-700 leading-relaxed italic">
										{turn.text}
									</p>
								</div>
							))}
						</div>
					</div>
				)}

				{activeTab === "notes" && notes && (
					<div className="mb-10">
						<h2 className="text-xl font-bold border-b border-zinc-300 pb-2 mb-4 text-zinc-800 uppercase tracking-wide">
							III. Study Notes
						</h2>
						<div className="text-base text-zinc-800 whitespace-pre-wrap leading-relaxed border border-zinc-200 p-6 rounded-xl bg-zinc-50">
							{notes}
						</div>
					</div>
				)}

				{activeTab === "mindmap" && mindmap && (
					<div className="mb-10">
						<h2 className="text-xl font-bold border-b border-zinc-300 pb-2 mb-4 text-zinc-800 uppercase tracking-wide">
							IV. Concept Mindmap Graph
						</h2>
						<div className="w-full flex justify-center bg-zinc-950 p-5 rounded-xl overflow-hidden">
							<MindmapSvg
								data={mindmap}
								idPrefix="print-report"
								className="w-full h-auto max-w-full"
							/>
						</div>
					</div>
				)}
			</div>

			{/* Single shared SVG used for exports and landscape mindmap printing */}
			{mindmap && (
				<div id="mindmap-export-svg-container" className="hidden">
					<MindmapSvg
						data={mindmap}
						id="mindmap-export-svg"
						idPrefix="export"
						className="w-full h-full max-w-[95vw] max-h-[95vh]"
					/>
				</div>
			)}
		</div>
	);
}

export default StudyStudio;
