"use client";

import { BrainCircuit, Loader2, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Bubble, BubbleContent, BubbleGroup } from "@/components/ui/bubble";
import { ScrollArea } from "@/components/ui/scroll-area";
import { type Locale, translations } from "@/lib/translations";
import { CustomMarkdown, type MarkdownSourceChunk } from "./CustomMarkdown";
import SpotlightPanel from "./SpotlightPanel";

interface Message {
	id: string;
	role: "user" | "assistant";
	text: string;
	sources?: MarkdownSourceChunk[];
}

export interface ChatPanelProps {
	videoId: string;
	workspaceId?: string | null;
	workspaceName?: string | null;
	workspaceVideoIds?: string[];
	onSeek: (seconds: number) => void;
	onSeekVideo?: (videoId: string, seconds: number) => void;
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
	workspaceId = null,
	workspaceName = null,
	workspaceVideoIds,
	onSeek,
	onSeekVideo,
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
	const chatEndRef = useRef<HTMLDivElement>(null);
	const abortControllerRef = useRef<AbortController | null>(null);

	// State for hover slide preview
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

		return () => {
			abortControllerRef.current?.abort();
		};
	}, [targetScopeKey, isRtl, workspaceName]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll chat to bottom when message count or loading changes
	useEffect(() => {
		chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages.length, loading]);

	const canSubmit = Boolean(workspaceId || videoId) && !loading;

	const handleSend = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (!input.trim() || !canSubmit) return;

		abortControllerRef.current?.abort();
		const controller = new AbortController();
		abortControllerRef.current = controller;

		const userMsg: Message = {
			id: `user-${Date.now()}`,
			role: "user",
			text: input.trim(),
		};
		setMessages((prev) => [...prev, userMsg]);
		setInput("");
		setLoading(true);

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

			const res = await fetch(
				`${process.env.NEXT_PUBLIC_API_URL}/api/v1/chat/query`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						...(geminiApiKey ? { "X-Gemini-API-Key": geminiApiKey } : {}),
					},
					body: JSON.stringify(payload),
					signal: controller.signal,
				},
			);

			if (!res.ok) {
				if (res.status === 429) {
					onApiKeyExpired?.();
					setMessages((prev) => [
						...prev,
						{
							id: `ai-429-${Date.now()}`,
							role: "assistant",
							text: isRtl
								? "تم استهلاك حصة المفتاح الافتراضي لـ Gemini. يرجى إدخال مفتاح Gemini الخاص بك لتخطي هذا الحد."
								: "Gemini API free tier quota exceeded. Please configure your own Gemini API Key in settings to bypass this limit.",
						},
					]);
					return;
				}
				throw new Error("Chat request failed");
			}
			const data = (await res.json()) as {
				response: string;
				sources?: MarkdownSourceChunk[];
			};

			setMessages((prev) => [
				...prev,
				{
					id: `ai-res-${Date.now()}`,
					role: "assistant",
					text: data.response,
					sources: data.sources,
				},
			]);
		} catch (err) {
			if (err instanceof DOMException && err.name === "AbortError") {
				return;
			}
			setMessages((prev) => [
				...prev,
				{
					id: `ai-err-${Date.now()}`,
					role: "assistant",
					text: isRtl
						? "عذراً، فشل وكيل TubeRAG في معالجة طلبك حالياً."
						: "Apologies, the TubeRAG agent failed to process your request at this time.",
				},
			]);
		} finally {
			if (abortControllerRef.current === controller) {
				abortControllerRef.current = null;
				setLoading(false);
			}
		}
	};

	return (
		<SpotlightPanel className="flex-1 rounded-xl border border-zinc-200 dark:border-zinc-800/40 bg-white/40 dark:bg-zinc-950/20 flex flex-col min-h-0 overflow-hidden relative shadow-inner transition-colors duration-300">
			{/* Hover slide visual preview overlay (viewport-clamped) */}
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

			{/* Header */}
			<div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800/50 flex items-center justify-between gap-2">
				<div className="flex items-center gap-2 min-w-0">
					<BrainCircuit
						className="w-4 h-4 text-accent-cyan shrink-0"
						aria-hidden="true"
					/>
					<span className="font-semibold text-sm text-zinc-800 dark:text-zinc-200 truncate">
						{t.chatEngine}
					</span>
				</div>
				{workspaceName && (
					<span className="text-xs px-2 py-0.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-700 dark:text-cyan-300 truncate max-w-[160px]">
						{workspaceName}
					</span>
				)}
			</div>

			{/* Messages */}
			<ScrollArea className="flex-1 min-h-0">
				<div className="p-4 flex flex-col gap-4">
					{messages.map((msg) => {
						const isUser = msg.role === "user";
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
										</BubbleContent>
									</Bubble>
								</div>
							</BubbleGroup>
						);
					})}
					{loading && (
						<Bubble variant="muted" align="start">
							<BubbleContent className="bg-zinc-100/80 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800/50 px-4 py-3 flex items-center gap-2">
								<Loader2
									className="w-4 h-4 animate-spin text-accent-cyan"
									aria-hidden="true"
								/>
								<span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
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
				className="p-3 border-t border-zinc-200 dark:border-zinc-800/50 flex gap-2"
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
						workspaceId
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
