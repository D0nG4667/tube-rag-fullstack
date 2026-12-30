"use client";

import {
	BookOpen,
	BrainCircuit,
	Coffee,
	Globe,
	Key,
	Layers,
	Library,
	Lock,
	Menu,
	MoreHorizontal,
	Settings as SettingsIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ControlDrawer from "@/components/ControlDrawer";
import { ModeToggle } from "@/components/ModeToggle";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { type Locale, translations } from "@/lib/translations";
import type { ShowToastFn, VideoNode, WorkspaceItem } from "./types";

interface WorkspaceHeaderProps {
	locale: string;
	isMobile: boolean;
	isLeftOpen: boolean;
	setIsLeftOpen: (open: boolean) => void;
	isRightOpen: boolean;
	onToggleRightPanel: () => void;
	videos: VideoNode[];
	workspaces: WorkspaceItem[];
	selectedVideo: VideoNode | null;
	selectedWorkspaceId: string | null;
	onSelectVideo: (video: VideoNode) => void;
	onSelectWorkspace: (workspaceId: string | null) => void;
	onRefreshVideos: () => void;
	onRefreshWorkspaces: () => void;
	geminiApiKey: string;
	hasSavedKey: boolean;
	onOpenSettings: () => void;
	onOpenUnlock: () => void;
	onShowToast: ShowToastFn;
}

export function WorkspaceHeader({
	locale,
	isMobile,
	isLeftOpen,
	setIsLeftOpen,
	isRightOpen,
	onToggleRightPanel,
	videos,
	workspaces,
	selectedVideo,
	selectedWorkspaceId,
	onSelectVideo,
	onSelectWorkspace,
	onRefreshVideos,
	onRefreshWorkspaces,
	geminiApiKey,
	hasSavedKey,
	onOpenSettings,
	onOpenUnlock,
	onShowToast,
}: WorkspaceHeaderProps) {
	const t = translations[locale as Locale] || translations.en;
	const [isMoreOpen, setIsMoreOpen] = useState(false);
	const moreMenuRef = useRef<HTMLDivElement>(null);

	const activeWorkspace =
		workspaces.find((ws) => ws.id === selectedWorkspaceId) || null;

	useEffect(() => {
		if (!isMoreOpen) return;
		const handleClickOutside = (event: MouseEvent) => {
			if (
				moreMenuRef.current &&
				!moreMenuRef.current.contains(event.target as Node)
			) {
				setIsMoreOpen(false);
			}
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setIsMoreOpen(false);
		};
		document.addEventListener("mousedown", handleClickOutside);
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [isMoreOpen]);

	return (
		<header className="flex justify-between items-center glass-panel p-3 lg:p-4 rounded-xl shrink-0 gap-2 relative z-30">
			<div className="flex items-center gap-2 min-w-0">
				{isMobile ? (
					<Sheet open={isLeftOpen} onOpenChange={setIsLeftOpen}>
						<SheetTrigger
							render={
								<button
									type="button"
									aria-label={t.toggleSources}
									className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<Menu className="w-5 h-5" aria-hidden="true" />
								</button>
							}
						/>
						<SheetContent
							side={locale === "ar" ? "right" : "left"}
							className="p-0 border-e border-border bg-background w-[320px] h-full"
						>
							<ControlDrawer
								videos={videos}
								workspaces={workspaces}
								selectedVideoId={selectedVideo?.id || ""}
								selectedWorkspaceId={selectedWorkspaceId}
								onSelectVideo={(video) => {
									onSelectVideo(video);
									setIsLeftOpen(false);
								}}
								onSelectWorkspace={(wsId) => {
									onSelectWorkspace(wsId);
									if (wsId) setIsLeftOpen(false);
								}}
								onIngestSuccess={() => {
									onRefreshVideos();
									onRefreshWorkspaces();
								}}
								geminiApiKey={geminiApiKey}
								isOpen={true}
								onToggleOpen={() => setIsLeftOpen(false)}
								locale={locale}
								onShowToast={onShowToast}
							/>
						</SheetContent>
					</Sheet>
				) : (
					<BrainCircuit
						className="w-5 h-5 text-accent-cyan shrink-0"
						aria-hidden="true"
					/>
				)}
				<h1 className="text-xs lg:text-sm font-semibold tracking-wider uppercase text-foreground truncate">
					{t.headerTitle}
				</h1>
			</div>

			<div className="flex items-center gap-2 lg:gap-2.5 shrink-0">
				{activeWorkspace ? (
					<div
						title={`${t.scopeWorkspace}: ${activeWorkspace.name}`}
						className="hidden md:flex items-center gap-2 text-xs bg-cyan-500/10 px-3 py-1.5 rounded-lg border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 max-w-[240px] xl:max-w-[320px]"
					>
						<Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
						<span className="font-semibold truncate">
							{t.scopeWorkspace}: {activeWorkspace.name} (
							{activeWorkspace.video_ids.length})
						</span>
					</div>
				) : selectedVideo ? (
					<div
						title={selectedVideo.title || selectedVideo.youtube_id}
						className="hidden md:flex items-center gap-2 text-xs bg-muted/60 px-3 py-1.5 rounded-lg border border-border max-w-[220px] xl:max-w-[300px]"
					>
						<Library
							className="w-3.5 h-3.5 text-accent-cyan shrink-0"
							aria-hidden="true"
						/>
						<span className="font-medium text-foreground truncate">
							{selectedVideo.title || selectedVideo.youtube_id}
						</span>
					</div>
				) : null}

				{geminiApiKey ? (
					<button
						type="button"
						onClick={onOpenSettings}
						aria-label={t.customKeyActive}
						title={t.settingsTitle}
						className="min-h-[44px] lg:min-h-0 flex items-center gap-1.5 text-xs bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 px-2.5 py-1.5 rounded-lg border border-emerald-500/20 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						<Key className="w-3.5 h-3.5" aria-hidden="true" />
						<span className="hidden sm:inline">{t.customKeyActive}</span>
					</button>
				) : hasSavedKey ? (
					<button
						type="button"
						onClick={onOpenUnlock}
						aria-label={t.unlockSavedKeyBtn}
						title={t.unlockSavedKeyBtn}
						className="min-h-[44px] lg:min-h-0 flex items-center gap-1.5 text-xs bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 px-2.5 py-1.5 rounded-lg border border-amber-500/25 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						<Lock className="w-3.5 h-3.5" aria-hidden="true" />
						<span className="hidden sm:inline">{t.lockedKey}</span>
					</button>
				) : null}

				<button
					type="button"
					onClick={onOpenSettings}
					aria-label={t.settingsTitle}
					title={t.settingsTitle}
					className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 lg:w-9 lg:h-9 rounded-lg border border-border bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
				>
					<SettingsIcon className="w-4 h-4" aria-hidden="true" />
				</button>

				<ModeToggle locale={locale} />

				<button
					type="button"
					onClick={onToggleRightPanel}
					aria-label={t.toggleStudyStudio}
					title={t.toggleStudyStudio}
					className={`hidden lg:inline-flex w-9 h-9 rounded-lg border transition-colors items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
						isRightOpen
							? "border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400"
							: "border-border bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted"
					}`}
				>
					<BookOpen className="w-4 h-4" aria-hidden="true" />
				</button>

				<div ref={moreMenuRef} className="hidden lg:block relative">
					<button
						type="button"
						onClick={() => setIsMoreOpen((prev) => !prev)}
						aria-label={t.moreMenuLabel}
						title={t.moreMenuLabel}
						aria-haspopup="menu"
						aria-expanded={isMoreOpen}
						className="w-9 h-9 rounded-lg border border-border bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						<MoreHorizontal className="w-4 h-4" aria-hidden="true" />
					</button>

					{isMoreOpen && (
						<div
							role="menu"
							className="absolute end-0 mt-2 w-48 rounded-xl border border-border bg-popover/95 backdrop-blur-xl p-1.5 flex flex-col gap-1 z-50 shadow-2xl"
						>
							<Link
								href={`/${locale}/roadmap`}
								role="menuitem"
								onClick={() => setIsMoreOpen(false)}
								className="w-full text-start px-3 py-2 text-xs font-medium rounded-lg hover:bg-muted flex items-center gap-2 text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								<BrainCircuit
									className="w-3.5 h-3.5 text-accent-cyan shrink-0"
									aria-hidden="true"
								/>
								<span>{t.roadmapLabel}</span>
							</Link>
							<Link
								href={locale === "en" ? "/ar" : "/en"}
								role="menuitem"
								onClick={() => setIsMoreOpen(false)}
								className="w-full text-start px-3 py-2 text-xs font-medium rounded-lg hover:bg-muted flex items-center gap-2 text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								<Globe
									className="w-3.5 h-3.5 text-accent-cyan shrink-0"
									aria-hidden="true"
								/>
								<span>{t.languageLabel}</span>
							</Link>
							<a
								href={
									process.env.NEXT_PUBLIC_COFFEE_URL ||
									"https://sociabuzz.com/gabcares/support"
								}
								target="_blank"
								rel="noopener noreferrer"
								role="menuitem"
								onClick={() => setIsMoreOpen(false)}
								className="w-full text-start px-3 py-2 text-xs font-medium rounded-lg hover:bg-muted flex items-center gap-2 text-cyan-700 dark:text-cyan-400 border-t border-border mt-0.5 pt-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								<Coffee className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
								<span>{t.buyMeCoffee}</span>
							</a>
						</div>
					)}
				</div>
			</div>
		</header>
	);
}
