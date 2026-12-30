"use client";

import {
	AlertTriangle,
	Check,
	Layers,
	ListChecks,
	Loader2,
	Plus,
	Trash2,
	X,
} from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import type {
	ShowToastFn,
	VideoNode,
	WorkspaceItem,
} from "@/components/dashboard/types";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { type Locale, translations } from "@/lib/translations";
import { getVideoPipelineStage } from "@/lib/videoStatus";

const MAX_WORKSPACE_VIDEOS = 10;

export interface WorkspaceManagerSectionProps {
	workspaces: WorkspaceItem[];
	videos: VideoNode[];
	selectedWorkspaceId: string | null;
	onSelectWorkspace: (workspaceId: string | null) => void;
	onRefreshWorkspaces: () => void;
	locale?: string;
	onShowToast?: ShowToastFn;
}

export function WorkspaceManagerSection({
	workspaces,
	videos,
	selectedWorkspaceId,
	onSelectWorkspace,
	onRefreshWorkspaces,
	locale = "en",
	onShowToast,
}: WorkspaceManagerSectionProps) {
	const t = translations[locale as Locale] || translations.en;
	const [isCreateOpen, setIsCreateOpen] = useState(false);
	const [newWorkspaceName, setNewWorkspaceName] = useState("");
	const [creatingWorkspace, setCreatingWorkspace] = useState(false);
	const [expandedWorkspaceId, setExpandedWorkspaceId] = useState<string | null>(
		null,
	);
	const [togglingKey, setTogglingKey] = useState<string | null>(null);
	const [workspaceToDelete, setWorkspaceToDelete] =
		useState<WorkspaceItem | null>(null);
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

	const handleCreateWorkspace = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const name = newWorkspaceName.trim();
		if (!name || creatingWorkspace) return;
		setCreatingWorkspace(true);
		try {
			const res = await fetch(
				`${process.env.NEXT_PUBLIC_API_URL}/api/v1/workspaces`,
				{
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ name }),
				},
			);
			if (!res.ok) throw new Error("Failed to create workspace");
			setNewWorkspaceName("");
			setIsCreateOpen(false);
			onRefreshWorkspaces();
			onShowToast?.(t.workspaceCreatedToast, "success");
		} catch (err) {
			const msg =
				err instanceof Error ? err.message : "Failed to create workspace";
			onShowToast?.(msg, "error");
		} finally {
			setCreatingWorkspace(false);
		}
	};

	const handleToggleVideoMembership = async (
		workspace: WorkspaceItem,
		video: VideoNode,
	) => {
		const isMember = workspace.video_ids.includes(video.id);
		if (!isMember && workspace.video_ids.length >= MAX_WORKSPACE_VIDEOS) {
			onShowToast?.(t.workspaceCapReached, "info");
			return;
		}
		const opKey = `${workspace.id}:${video.id}`;
		if (togglingKey) return;
		setTogglingKey(opKey);
		try {
			const baseUrl = `${process.env.NEXT_PUBLIC_API_URL}/api/v1/workspaces/${workspace.id}/videos`;
			const res = isMember
				? await fetch(`${baseUrl}/${video.id}`, { method: "DELETE" })
				: await fetch(baseUrl, {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({ video_id: video.id }),
					});
			if (!res.ok) {
				const errBody = (await res.json().catch(() => ({}))) as {
					detail?: string;
				};
				throw new Error(errBody.detail || "Failed to update workspace");
			}
			onRefreshWorkspaces();
			onShowToast?.(t.workspaceUpdatedToast, "success");
		} catch (err) {
			const msg =
				err instanceof Error ? err.message : "Failed to update workspace";
			onShowToast?.(msg, "error");
		} finally {
			setTogglingKey(null);
		}
	};

	const confirmDeleteWorkspace = () => {
		if (!workspaceToDelete) return;
		const target = workspaceToDelete;
		setWorkspaceToDelete(null);

		setPendingDeleteIds((prev) => {
			const next = new Set(prev);
			next.add(target.id);
			return next;
		});

		const wasSelected = selectedWorkspaceId === target.id;
		if (wasSelected) {
			onSelectWorkspace(null);
		}
		if (expandedWorkspaceId === target.id) {
			setExpandedWorkspaceId(null);
		}

		const restoreWorkspace = () => {
			const existingTimer = deleteTimersRef.current.get(target.id);
			if (existingTimer) {
				clearTimeout(existingTimer);
				deleteTimersRef.current.delete(target.id);
			}
			setPendingDeleteIds((prev) => {
				const next = new Set(prev);
				next.delete(target.id);
				return next;
			});
			if (wasSelected) {
				onSelectWorkspace(target.id);
			}
			onShowToast?.(t.workspaceRestoredToast, "info");
		};

		const timer = setTimeout(async () => {
			deleteTimersRef.current.delete(target.id);
			try {
				const res = await fetch(
					`${process.env.NEXT_PUBLIC_API_URL}/api/v1/workspaces/${target.id}`,
					{ method: "DELETE" },
				);
				if (!res.ok) {
					const errBody = (await res.json().catch(() => ({}))) as {
						detail?: string;
					};
					throw new Error(errBody.detail || "Failed to delete workspace");
				}
				onRefreshWorkspaces();
			} catch (err) {
				setPendingDeleteIds((prev) => {
					const next = new Set(prev);
					next.delete(target.id);
					return next;
				});
				if (wasSelected) {
					onSelectWorkspace(target.id);
				}
				const msg =
					err instanceof Error ? err.message : "Failed to delete workspace";
				onShowToast?.(msg, "error");
			}
		}, 5000);

		deleteTimersRef.current.set(target.id, timer);

		onShowToast?.(
			t.workspaceDeletedUndoToast.replace("{name}", target.name),
			"info",
			{
				durationMs: 5000,
				action: {
					label: t.undoBtn,
					onClick: restoreWorkspace,
				},
			},
		);
	};

	const visibleWorkspaces = workspaces.filter(
		(ws) => !pendingDeleteIds.has(ws.id),
	);

	return (
		<div className="flex flex-col gap-2 pb-3 border-b border-border">
			<div className="flex items-center justify-between gap-2">
				<span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase flex items-center gap-1.5 truncate">
					<Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
					<span className="truncate">{t.workspacesTitle}</span>
				</span>

				<button
					type="button"
					onClick={() => setIsCreateOpen((prev) => !prev)}
					aria-expanded={isCreateOpen}
					aria-label={t.createWorkspaceLabel}
					className="min-h-[36px] lg:min-h-[26px] px-2 py-1 rounded-md border border-border bg-muted/50 hover:bg-muted text-foreground text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
				>
					{isCreateOpen ? (
						<X className="w-3 h-3" aria-hidden="true" />
					) : (
						<Plus className="w-3 h-3" aria-hidden="true" />
					)}
					<span>{isCreateOpen ? t.cancelBtn : t.newWorkspaceBtn}</span>
				</button>
			</div>

			{isCreateOpen && (
				<form onSubmit={handleCreateWorkspace} className="flex gap-1.5">
					<label htmlFor="workspace-name-input" className="sr-only">
						{t.newWorkspacePlaceholder}
					</label>
					<input
						id="workspace-name-input"
						type="text"
						value={newWorkspaceName}
						onChange={(e) => setNewWorkspaceName(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Escape") {
								setIsCreateOpen(false);
								setNewWorkspaceName("");
							}
						}}
						placeholder={t.newWorkspacePlaceholder}
						className="flex-1 min-h-[44px] lg:min-h-0 px-2.5 py-1.5 text-xs rounded-lg bg-muted/60 border border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan text-foreground"
					/>
					<button
						type="submit"
						disabled={creatingWorkspace || !newWorkspaceName.trim()}
						aria-label={t.createWorkspaceLabel}
						className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 px-2.5 py-1.5 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 disabled:opacity-50 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						{creatingWorkspace ? (
							<Loader2
								className="w-3.5 h-3.5 animate-spin"
								aria-hidden="true"
							/>
						) : (
							<Plus className="w-3.5 h-3.5" aria-hidden="true" />
						)}
					</button>
				</form>
			)}

			{visibleWorkspaces.length > 0 && (
				<div className="flex flex-col gap-1.5">
					{visibleWorkspaces.map((ws) => {
						const active = selectedWorkspaceId === ws.id;
						const expanded = expandedWorkspaceId === ws.id;
						const atCap = ws.video_ids.length >= MAX_WORKSPACE_VIDEOS;

						return (
							<div
								key={ws.id}
								className={`rounded-lg border transition overflow-hidden ${
									active
										? "bg-cyan-500/10 border-cyan-500/40"
										: "bg-muted/30 border-border"
								}`}
							>
								<div className="flex items-center gap-1 p-1">
									<button
										type="button"
										onClick={() => onSelectWorkspace(active ? null : ws.id)}
										className={`flex-1 min-w-0 text-start px-2 py-2 lg:py-1.5 rounded-md text-xs flex items-center justify-between gap-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
											active
												? "text-cyan-700 dark:text-cyan-300 font-semibold"
												: "text-foreground hover:bg-muted/60"
										}`}
									>
										<span className="truncate">{ws.name}</span>
										<span className="text-xs font-mono text-muted-foreground shrink-0">
											{ws.video_ids.length}/{MAX_WORKSPACE_VIDEOS}
										</span>
									</button>

									<button
										type="button"
										onClick={() =>
											setExpandedWorkspaceId(expanded ? null : ws.id)
										}
										aria-expanded={expanded}
										aria-label={`${t.manageWorkspaceVideos}: ${ws.name}`}
										title={t.manageWorkspaceVideos}
										className={`min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 lg:w-7 lg:h-7 rounded-md flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
											expanded
												? "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300"
												: "text-muted-foreground hover:text-foreground hover:bg-muted"
										}`}
									>
										<ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
									</button>

									<button
										type="button"
										onClick={() => setWorkspaceToDelete(ws)}
										aria-label={`${t.deleteWorkspaceTitle}: ${ws.name}`}
										title={t.deleteWorkspaceTitle}
										className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 lg:w-7 lg:h-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/15 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
									>
										<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
									</button>
								</div>

								{expanded && (
									<div className="border-t border-border/80 bg-background/60 p-2 flex flex-col gap-1.5">
										{atCap && (
											<p className="text-[11px] font-medium text-amber-700 dark:text-amber-400 px-1">
												{t.workspaceCapReached}
											</p>
										)}
										{videos.length === 0 ? (
											<p className="text-xs text-muted-foreground italic px-1 py-1">
												{t.manageVideosEmpty}
											</p>
										) : (
											videos.map((vid) => {
												const isMember = ws.video_ids.includes(vid.id);
												const isToggling = togglingKey === `${ws.id}:${vid.id}`;
												const disabled =
													Boolean(togglingKey) || (!isMember && atCap);
												const stage = getVideoPipelineStage(vid.status);

												return (
													<button
														key={vid.id}
														type="button"
														onClick={() => handleToggleVideoMembership(ws, vid)}
														disabled={disabled}
														aria-pressed={isMember}
														aria-label={`${
															isMember
																? t.removeVideoFromWorkspace
																: t.addVideoToWorkspace
														}: ${vid.title || vid.youtube_id}`}
														className={`w-full min-h-[44px] lg:min-h-[34px] px-2 py-1.5 rounded-md border text-start flex items-center gap-2 text-xs transition disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
															isMember
																? "bg-cyan-500/10 border-cyan-500/30 text-foreground"
																: "bg-muted/30 border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
														}`}
													>
														<span
															aria-hidden="true"
															className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
																isMember
																	? "bg-accent-cyan border-accent-cyan text-zinc-950"
																	: "border-muted-foreground/40"
															}`}
														>
															{isToggling ? (
																<Loader2 className="w-3 h-3 animate-spin" />
															) : isMember ? (
																<Check className="w-3 h-3 stroke-[3]" />
															) : null}
														</span>
														<span className="flex-1 min-w-0 truncate">
															{vid.title || vid.youtube_id}
														</span>
														<span
															className={`text-[10px] font-semibold shrink-0 px-1.5 py-0.5 rounded ${
																stage.isReady
																	? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
																	: stage.isFailed
																		? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
																		: "bg-amber-500/15 text-amber-700 dark:text-amber-400"
															}`}
														>
															{t[stage.labelKey]}
														</span>
													</button>
												);
											})
										)}
									</div>
								)}
							</div>
						);
					})}
				</div>
			)}

			<Dialog
				open={workspaceToDelete !== null}
				onOpenChange={(open) => !open && setWorkspaceToDelete(null)}
			>
				<DialogContent
					showCloseButton={false}
					className="max-w-md p-6 bg-popover border border-border shadow-2xl rounded-2xl flex flex-col gap-4"
				>
					{workspaceToDelete && (
						<>
							<div className="flex justify-between items-center pb-2 border-b border-border gap-2">
								<div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
									<AlertTriangle className="w-5 h-5" aria-hidden="true" />
									<DialogTitle className="text-base font-semibold text-foreground">
										{t.deleteWorkspaceTitle}
									</DialogTitle>
								</div>
								<button
									type="button"
									onClick={() => setWorkspaceToDelete(null)}
									aria-label="Close delete workspace dialog"
									className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									<X className="w-4 h-4" aria-hidden="true" />
								</button>
							</div>

							<DialogDescription className="text-xs text-muted-foreground leading-relaxed text-start">
								{t.deleteWorkspaceDesc}
							</DialogDescription>

							<p className="font-semibold text-xs bg-muted p-2.5 rounded-lg text-foreground border border-border truncate">
								{workspaceToDelete.name}
							</p>

							<div className="flex gap-3 mt-2">
								<button
									type="button"
									onClick={() => setWorkspaceToDelete(null)}
									className="flex-1 min-h-[44px] lg:min-h-0 py-2 text-sm rounded-lg font-semibold border border-border bg-muted/50 text-foreground hover:bg-muted transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
								>
									{t.cancelBtn}
								</button>
								<button
									type="button"
									onClick={confirmDeleteWorkspace}
									className="flex-1 min-h-[44px] lg:min-h-0 py-2 text-sm rounded-lg font-semibold bg-rose-600 hover:bg-rose-700 text-white transition flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
								>
									<span>{t.deleteBtn}</span>
								</button>
							</div>
						</>
					)}
				</DialogContent>
			</Dialog>
		</div>
	);
}
