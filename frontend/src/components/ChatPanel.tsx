"use client";

import {
	AlertTriangle,
	BrainCircuit,
	Check,
	Clock,
	Copy,
	Layers,
	RotateCcw,
	Send,
	Sparkles,
	X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Bubble, BubbleContent, BubbleGroup } from "@/components/ui/bubble";
import { ScrollArea } from "@/components/ui/scroll-area";
import { streamChatQuery } from "@/lib/sseChat";
import { type Locale, translations } from "@/lib/translations";
import { getVideoPipelineStage } from "@/lib/videoStatus";
import { CustomMarkdown, type MarkdownSourceChunk } from "./CustomMarkdown";
import SpotlightPanel from "./SpotlightPanel";

interface Message {
	id: string;
	role: "user" | "assistant";
	text: string;
	sources?: MarkdownSourceChunk[];
	isError?: boolean;
	isStreaming?: boolean;
	retryPrompt?: string;
}

export interface ChatPanelProps {
	videoId: string;
	videoTitle?: string;
	videoStatus?: string;
	workspaceId?: string | null;
	workspaceName?: string | null;
	workspaceVideoIds?: string[];
	onSeek: (seconds: number) => void;
	onSeekVideo?: (videoId: string, seconds: number) => void;
	onExitWorkspace?: () => void;
	onFocusChange?: (focused: boolean) => void;
	geminiApiKey?: string;
	locale?: string;
	onApiKeyExpired?: () => void;
}

const PREVIEW_WIDTH = 256;
const PREVIEW_HEIGHT = 144;
const VIEWPORT_MARGIN = 12;

function clampPreviewPosition(x: number, y: number, isRtl: boolean) {
	if (typeof window === "undefined") {
		return { left: x, top: y };
	}
	const desiredLeft = isRtl ? x - PREVIEW_WIDTH - 15 : x + 15;
	const desiredTop = y - PREVIEW_HEIGHT - 16;
	const maxLeft = Math.max(
		VIEWPORT_MARGIN,
		window.innerWidth - PREVIEW_WIDTH - VIEWPORT_MARGIN,
	);
	const maxTop = Math.max(
		VIEWPORT_MARGIN,
		window.innerHeight - PREVIEW_HEIGHT - VIEWPORT_MARGIN,
	);
	return {
		left: Math.min(Math.max(VIEWPORT_MARGIN, desiredLeft), maxLeft),
		top: Math.min(Math.max(VIEWPORT_MARGIN, desiredTop), maxTop),
	};
}

function getWelcomeMessage(
	isRtl: boolean,
	workspaceName?: string | null,
): Message {
	if (workspaceName) {
		return {
			id: "welcome-msg",
			role: "assistant",
			text: isRtl
				? `مرحباً! أنت الآن في وضع البحث متعدد الفيديوهات لمساحة العمل "${workspaceName}". اسألني أي سؤال للمقارنة أو التلخيص عبر جميع الفيديوهات المفهرسة.`
				: `Hello! You are in multi-video research mode for workspace "${workspaceName}". Ask me to compare, contrast, or synthesize across all indexed videos.`,
		};
	}
	return {
		id: "welcome-msg",
		role: "assistant",
		text: isRtl
			? "مرحباً! أنا TubeRAG، مساعد الفيديو الإبداعي بالذكاء الاصطناعي. اسألني أي شيء عن الشرائح أو النص التلقائي لهذا الفيديو، وسأقوم بالبحث في العقد الدلالية والإجابة بشارات اقتباس تفاعلية."
			: "Hello! I am TubeRAG, your creative AI video assistant. Ask me anything about the slide decks or transcript of this video, and I will search semantic nodes and answer with interactive playback citation badges.",
	};
}

export function ChatPanel({
	videoId,
	videoStatus,
	workspaceId = null,
	workspaceName = null,
	workspaceVideoIds,
	onSeek,
	onSeekVideo,
	onExitWorkspace,
	onFocusChange,
	geminiApiKey,
	locale = "en",
	onApiKeyExpired,
}: ChatPanelProps) {
	const t = translations[locale as Locale] || translations.en;
	const isRtl = locale === "ar";

	const [messages, setMessages] = useState<Message[]>(() => [
		getWelcomeMessage(isRtl, workspaceName),
	]);
	const [input, setInput] = useState("");
	const [loading, setLoading] = useState(false);
	const [copiedId, setCopiedId] = useState<string | null>(null);
	const chatEndRef = useRef<HTMLDivElement>(null);
	const abortControllerRef = useRef<AbortController | null>(null);

	// State for hover/focus slide preview
	const [hoveredSlideUrl, setHoveredSlideUrl] = useState<string | null>(null);
	const [mousePos, setMousePos] = useState({ left: 0, top: 0 });

	const targetScopeKey = workspaceId ? `ws:${workspaceId}` : `vid:${videoId}`;

	// Reset conversation, clear hover preview, and abort in-flight request when target video/workspace changes
	// biome-ignore lint/correctness/useExhaustiveDependencies: reset intentionally whenever target scope or locale changes
	useEffect(() => {
		abortControllerRef.current?.abort();
		abortControllerRef.current = null;
		setMessages([getWelcomeMessage(isRtl, workspaceName)]);
		setInput("");
		setHoveredSlideUrl(null);
		setLoading(false);
		setCopiedId(null);

		return () => {
			abortControllerRef.current?.abort();
		};
	}, [targetScopeKey, isRtl, workspaceName]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll chat to bottom when message count or loading changes
	useEffect(() => {
		chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages.length, loading]);

	const readyWorkspaceCount = workspaceVideoIds?.length ?? 0;
	const isWorkspaceEmpty = Boolean(workspaceId) && readyWorkspaceCount === 0;
	const singleVideoStage = videoStatus
		? getVideoPipelineStage(videoStatus)
		: null;
	const isSingleVideoBlocked = Boolean(
		!workspaceId && videoId && singleVideoStage && !singleVideoStage.isReady,
	);
	const canSubmit =
		Boolean(workspaceId || videoId) &&
		!loading &&
		!isWorkspaceEmpty &&
		!isSingleVideoBlocked;

	const starterPrompts = workspaceId
		? [t.starterWorkspace1, t.starterWorkspace2, t.starterWorkspace3]
		: [t.starterSingle1, t.starterSingle2, t.starterSingle3];

	const handleClearChat = () => {
		abortControllerRef.current?.abort();
		abortControllerRef.current = null;
		setLoading(false);
		setHoveredSlideUrl(null);
		setMessages([getWelcomeMessage(isRtl, workspaceName)]);
	};

	const handleCopyMessage = (msgId: string, text: string) => {
		navigator.clipboard
			?.writeText(text)
			.then(() => {
				setCopiedId(msgId);
				setTimeout(() => {
					setCopiedId((current) => (current === msgId ? null : current));
				}, 2000);
			})
			.catch(() => {});
	};

	const submitPrompt = async (rawPrompt: string) => {
		const trimmed = rawPrompt.trim();
		if (!trimmed || !canSubmit) return;

		abortControllerRef.current?.abort();
		const controller = new AbortController();
		abortControllerRef.current = controller;

		const userMsg: Message = {
			id: `user-${Date.now()}`,
			role: "user",
			text: trimmed,
		};
		const streamMsgId = `ai-stream-${Date.now()}`;
		let hasStreamBubble = false;
		let streamFailed = false;

		setMessages((prev) => [...prev, userMsg]);
		setInput("");
		setLoading(true);

		const ensureStreamBubble = (initialSources?: MarkdownSourceChunk[]) => {
			if (hasStreamBubble) return;
			hasStreamBubble = true;
			setMessages((prev) => [
				...prev,
				{
					id: streamMsgId,
					role: "assistant",
					text: "",
					sources: initialSources,
					isStreaming: true,
				},
			]);
		};

		try {
			const payload = workspaceId
				? {
						workspace_id: workspaceId,
						...(workspaceVideoIds?.length
							? { video_ids: workspaceVideoIds }
							: {}),
						message: userMsg.text,
					}
				: {
						video_id: videoId,
						message: userMsg.text,
					};

			await streamChatQuery({
				apiBaseUrl: process.env.NEXT_PUBLIC_API_URL || "",
				payload,
				geminiApiKey,
				signal: controller.signal,
				callbacks: {
					onSources: (sources) => {
						ensureStreamBubble(sources);
						setMessages((prev) =>
							prev.map((m) => (m.id === streamMsgId ? { ...m, sources } : m)),
						);
					},
					onDelta: (chunk) => {
						ensureStreamBubble();
						setMessages((prev) =>
							prev.map((m) =>
								m.id === streamMsgId ? { ...m, text: `${m.text}${chunk}` } : m,
							),
						);
					},
					onDone: (fullResponse) => {
						ensureStreamBubble();
						setMessages((prev) =>
							prev.map((m) =>
								m.id === streamMsgId
									? {
											...m,
											text: fullResponse || m.text,
											isStreaming: false,
										}
									: m,
							),
						);
					},
					onError: (err) => {
						streamFailed = true;
						const errorText =
							err.status === 429
								? isRtl
									? "تم استهلاك حصة المفتاح الافتراضي لـ Gemini. يرجى إدخال مفتاح Gemini الخاص بك لتخطي هذا الحد."
									: "Gemini API free tier quota exceeded. Please configure your own Gemini API Key in settings to bypass this limit."
								: isRtl
									? "عذراً، فشل وكيل TubeRAG في معالجة طلبك حالياً."
									: "Apologies, the TubeRAG agent failed to process your request at this time.";
						if (err.status === 429) {
							onApiKeyExpired?.();
						}
						setMessages((prev) => {
							if (hasStreamBubble) {
								return prev.map((m) =>
									m.id === streamMsgId
										? {
												...m,
												text: errorText,
												isError: true,
												isStreaming: false,
												retryPrompt: userMsg.text,
											}
										: m,
								);
							}
							return [
								...prev,
								{
									id: `ai-err-${Date.now()}`,
									role: "assistant",
									text: errorText,
									isError: true,
									retryPrompt: userMsg.text,
								},
							];
						});
					},
				},
			});
		} catch (err) {
			if (err instanceof DOMException && err.name === "AbortError") {
				return;
			}
			if (!streamFailed) {
				const fallbackText = isRtl
					? "عذراً، فشل وكيل TubeRAG في معالجة طلبك حالياً."
					: "Apologies, the TubeRAG agent failed to process your request at this time.";
				setMessages((prev) => {
					if (hasStreamBubble) {
						return prev.map((m) =>
							m.id === streamMsgId
								? {
										...m,
										text: fallbackText,
										isError: true,
										isStreaming: false,
										retryPrompt: userMsg.text,
									}
								: m,
						);
					}
					return [
						...prev,
						{
							id: `ai-err-${Date.now()}`,
							role: "assistant",
							text: fallbackText,
							isError: true,
							retryPrompt: userMsg.text,
						},
					];
				});
			}
		} finally {
			if (abortControllerRef.current === controller) {
				abortControllerRef.current = null;
				setLoading(false);
			}
		}
	};

	const handleSend = (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		void submitPrompt(input);
	};

	return (
		<SpotlightPanel className="flex-1 rounded-xl border border-zinc-200 dark:border-zinc-800/40 bg-white/40 dark:bg-zinc-950/20 flex flex-col min-h-0 overflow-hidden relative shadow-inner transition-colors duration-300">
			{/* Hover/focus slide visual preview overlay (viewport-clamped) */}
			{hoveredSlideUrl && (
				<div
					className="fixed z-50 w-64 h-36 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-900 shadow-2xl overflow-hidden pointer-events-none"
					style={{
						left: mousePos.left,
						top: mousePos.top,
					}}
				>
					{/* biome-ignore lint/performance/noImgElement: dynamic external Supabase Storage slide preview thumbnail */}
					<img
						src={hoveredSlideUrl}
						alt="Slide Preview"
						loading="lazy"
						className="w-full h-full object-cover"
					/>
				</div>
			)}

			{/* Header with explicit scope badge & Clear Chat control */}
			<div className="px-3 lg:px-4 py-2.5 lg:py-3 border-b border-zinc-200 dark:border-zinc-800/50 flex items-center justify-between gap-2 shrink-0">
				<div className="flex items-center gap-2 min-w-0">
					<BrainCircuit
						className="w-4 h-4 text-accent-cyan shrink-0"
						aria-hidden="true"
					/>
					<span className="font-semibold text-sm text-zinc-800 dark:text-zinc-200 truncate">
						{t.chatEngine}
					</span>
				</div>

				<div className="flex items-center gap-1.5 shrink-0">
					{workspaceId && workspaceName ? (
						<span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-cyan-700 dark:text-cyan-300 max-w-[175px]">
							<Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
							<span className="truncate">
								{t.scopeWorkspace}: {workspaceName} ({readyWorkspaceCount})
							</span>
							{onExitWorkspace && (
								<button
									type="button"
									onClick={onExitWorkspace}
									aria-label={t.exitWorkspaceMode}
									title={t.exitWorkspaceMode}
									className="ms-0.5 p-0.5 rounded hover:bg-cyan-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<X className="w-3 h-3" aria-hidden="true" />
								</button>
							)}
						</span>
					) : (
						<span className="hidden sm:inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-lg bg-muted/70 border border-border text-muted-foreground">
							{t.scopeSingleVideo}
						</span>
					)}

					{messages.length > 1 && (
						<button
							type="button"
							onClick={handleClearChat}
							aria-label={t.clearChat}
							title={t.clearChat}
							className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 lg:w-7 lg:h-7 rounded-lg border border-border bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
						>
							<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
						</button>
					)}
				</div>
			</div>

			{/* Messages */}
			<ScrollArea className="flex-1 min-h-0">
				<div className="p-4 flex flex-col gap-4">
					{isWorkspaceEmpty && (
						<div
							role="status"
							className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2"
						>
							<AlertTriangle
								className="w-4 h-4 shrink-0 mt-0.5"
								aria-hidden="true"
							/>
							<span>{t.workspaceEmptyHint}</span>
						</div>
					)}

					{isSingleVideoBlocked && singleVideoStage && (
						<div
							role="status"
							className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
								singleVideoStage.isFailed
									? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
									: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
							}`}
						>
							{singleVideoStage.isFailed ? (
								<AlertTriangle
									className="w-4 h-4 shrink-0 mt-0.5"
									aria-hidden="true"
								/>
							) : (
								<Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
							)}
							<div className="flex flex-col gap-0.5">
								<span className="font-semibold">
									{singleVideoStage.isFailed
										? t.videoFailedGateTitle
										: `${t.videoIndexingGateTitle} — ${t[singleVideoStage.labelKey]}`}
								</span>
								<span>
									{singleVideoStage.isFailed
										? t.videoFailedGateDesc
										: t.videoIndexingGateDesc}
								</span>
							</div>
						</div>
					)}

					{messages.map((msg) => {
						const isUser = msg.role === "user";
						const isWelcome = msg.id === "welcome-msg";
						return (
							<BubbleGroup
								key={msg.id}
								className={isUser ? "items-end" : "items-start"}
							>
								<div
									className={`flex gap-2.5 items-end ${isUser ? "flex-row-reverse" : "flex-row"}`}
								>
									<div
										aria-hidden="true"
										className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold ${
											isUser
												? "bg-accent-cyan/20 border border-accent-cyan/40 text-cyan-700 dark:text-cyan-300"
												: "bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300"
										}`}
									>
										{isUser ? "U" : "AI"}
									</div>
									<Bubble
										variant={isUser ? "default" : "secondary"}
										align={isUser ? "end" : "start"}
										className="max-w-[85%]"
									>
										<BubbleContent
											className={
												isUser
													? "bg-cyan-500/10 border-cyan-500/25 text-zinc-800 dark:text-zinc-200"
													: msg.isError
														? "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200"
														: "bg-zinc-100/80 dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800/50 text-zinc-800 dark:text-zinc-200"
											}
										>
											{isUser ? (
												msg.text
											) : (
												<CustomMarkdown
													content={msg.text}
													onSeek={onSeek}
													onSeekVideo={onSeekVideo}
													sources={msg.sources || []}
													onHoverSlide={(url, x, y) => {
														if (!url) {
															setHoveredSlideUrl(null);
															return;
														}
														setHoveredSlideUrl(url);
														setMousePos(clampPreviewPosition(x, y, isRtl));
													}}
													isRtl={isRtl}
												/>
											)}

											{!isUser && msg.isStreaming && (
												<div className="flex items-center gap-1.5 mt-2 text-[11px] font-medium text-cyan-700 dark:text-cyan-400">
													<span
														aria-hidden="true"
														className="inline-block w-1.5 h-3.5 rounded-sm bg-accent-cyan animate-pulse"
													/>
													<span>{t.streamingStatus}</span>
												</div>
											)}

											{!isUser && !isWelcome && !msg.isStreaming && (
												<div className="flex items-center gap-2 mt-2 pt-2 border-t border-border/60">
													<button
														type="button"
														onClick={() => handleCopyMessage(msg.id, msg.text)}
														aria-label={t.copyMessage}
														className="min-h-[36px] lg:min-h-0 px-2 py-1 rounded-md border border-border/70 bg-background/60 hover:bg-muted text-[11px] font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
													>
														{copiedId === msg.id ? (
															<>
																<Check
																	className="w-3 h-3 text-emerald-500"
																	aria-hidden="true"
																/>
																<span>{t.copiedMessage}</span>
															</>
														) : (
															<>
																<Copy className="w-3 h-3" aria-hidden="true" />
																<span>{t.copyMessage}</span>
															</>
														)}
													</button>

													{msg.isError && msg.retryPrompt && (
														<button
															type="button"
															disabled={!canSubmit}
															onClick={() => {
																if (msg.retryPrompt) {
																	void submitPrompt(msg.retryPrompt);
																}
															}}
															className="min-h-[36px] lg:min-h-0 px-2.5 py-1 rounded-md bg-accent-cyan hover:bg-cyan-400 text-zinc-950 text-[11px] font-semibold inline-flex items-center gap-1 transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
														>
															<RotateCcw
																className="w-3 h-3"
																aria-hidden="true"
															/>
															<span>{t.retryBtn}</span>
														</button>
													)}
												</div>
											)}
										</BubbleContent>
									</Bubble>
								</div>
							</BubbleGroup>
						);
					})}

					{messages.length === 1 && canSubmit && !loading && (
						<div className="flex flex-col gap-2 pt-1">
							<span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
								<Sparkles
									className="w-3.5 h-3.5 text-accent-cyan"
									aria-hidden="true"
								/>
								{t.starterPromptsLabel}
							</span>
							<div className="flex flex-wrap gap-2">
								{starterPrompts.map((prompt) => (
									<button
										key={prompt}
										type="button"
										onClick={() => void submitPrompt(prompt)}
										className="min-h-[40px] px-3 py-1.5 rounded-xl border border-border bg-muted/40 hover:bg-cyan-500/10 hover:border-cyan-500/40 text-xs text-foreground text-start transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
									>
										{prompt}
									</button>
								))}
							</div>
						</div>
					)}

					{loading && !messages.some((m) => m.isStreaming) && (
						<Bubble variant="muted" align="start">
							<BubbleContent className="bg-zinc-100/80 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800/50 px-4 py-3 flex flex-col gap-2 min-w-[210px] animate-pulse">
								<div className="h-2.5 w-4/5 rounded bg-muted-foreground/25" />
								<div className="h-2.5 w-3/5 rounded bg-muted-foreground/20" />
								<div className="h-2.5 w-2/3 rounded bg-muted-foreground/15" />
								<span className="text-[11px] font-medium text-muted-foreground pt-1">
									{isRtl
										? "جاري البحث عن المقاطع وصياغة الإجابة..."
										: "Retrieving segments & generating grounded answer..."}
								</span>
							</BubbleContent>
						</Bubble>
					)}
					<div ref={chatEndRef} />
				</div>
			</ScrollArea>

			{/* Input form */}
			<form
				onSubmit={handleSend}
				className="p-3 border-t border-zinc-200 dark:border-zinc-800/50 flex gap-2 shrink-0"
			>
				<label htmlFor="chat-query-input" className="sr-only">
					{t.chatInputPlaceholder}
				</label>
				<input
					id="chat-query-input"
					type="text"
					value={input}
					onChange={(e) => setInput(e.target.value)}
					onFocus={() => onFocusChange?.(true)}
					onBlur={() => onFocusChange?.(false)}
					placeholder={
						isWorkspaceEmpty
							? t.workspaceEmptyHint
							: isSingleVideoBlocked && singleVideoStage
								? t[singleVideoStage.labelKey]
								: workspaceId
									? isRtl
										? "اسأل عبر جميع فيديوهات مساحة العمل..."
										: "Ask across all workspace videos..."
									: videoId
										? t.chatInputPlaceholder
										: isRtl
											? "اختر فيديو لبدء الدردشة..."
											: "Select a video to chat..."
					}
					disabled={!canSubmit}
					className="flex-1 min-h-[44px] lg:min-h-0 px-4 py-2 text-sm rounded-lg bg-zinc-100 dark:bg-zinc-900/80 border border-zinc-300 dark:border-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan text-zinc-800 dark:text-zinc-200 placeholder-zinc-500 disabled:opacity-50 transition-colors duration-300"
				/>
				<button
					type="submit"
					disabled={!canSubmit}
					aria-label={t.askAgentBtn}
					className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-2 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 flex items-center justify-center transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-background"
				>
					<Send className="w-4 h-4" aria-hidden="true" />
				</button>
			</form>
		</SpotlightPanel>
	);
}

export default ChatPanel;
