"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CATALOG_VIDEOS, type VideoNode, type WorkspaceItem } from "./types";

export function useVideos() {
	const [videos, setVideos] = useState<VideoNode[]>([]);
	const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([]);
	const [selectedVideo, setSelectedVideo] = useState<VideoNode | null>(null);
	const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(
		null,
	);
	const [isRealtimeActive, setIsRealtimeActive] = useState(true);
	const [isOfflineFallback, setIsOfflineFallback] = useState(false);

	const fetchVideos = useCallback(async () => {
		try {
			const { data, error } = await supabase
				.from("videos")
				.select("id, youtube_id, title, status")
				.order("created_at", { ascending: false });

			if (error) throw error;
			setIsOfflineFallback(false);
			if (data && data.length > 0) {
				const processed = data.map((vid) => ({
					...vid,
					title:
						vid.youtube_id === "-9bo8HlSxwQ"
							? "CS50x 2026 - Artificial Intelligence"
							: vid.title,
				}));
				const sorted = processed.sort((a, b) => {
					if (a.youtube_id === "-9bo8HlSxwQ") return -1;
					if (b.youtube_id === "-9bo8HlSxwQ") return 1;
					if (a.youtube_id === "dQw4w9WgXcQ") return -1;
					if (b.youtube_id === "dQw4w9WgXcQ") return 1;
					return 0;
				});
				setVideos(sorted);
				setSelectedVideo((current) => {
					if (current && sorted.some((v) => v.id === current.id)) {
						return current;
					}
					return sorted[0];
				});
			} else {
				setVideos(CATALOG_VIDEOS);
				setSelectedVideo((current) => current || CATALOG_VIDEOS[0]);
			}
		} catch (err) {
			console.error("Error fetching videos:", err);
			setIsOfflineFallback(true);
			setVideos(CATALOG_VIDEOS);
			setSelectedVideo((current) => current || CATALOG_VIDEOS[0]);
		}
	}, []);

	const fetchWorkspaces = useCallback(async () => {
		const apiBase = process.env.NEXT_PUBLIC_API_URL;
		if (!apiBase) return;
		try {
			const res = await fetch(`${apiBase}/api/v1/workspaces`);
			if (!res.ok) return;
			const data = (await res.json()) as { workspaces?: WorkspaceItem[] };
			setWorkspaces(data.workspaces || []);
		} catch {
			// Workspaces remain optional when backend is offline
		}
	}, []);

	useEffect(() => {
		fetchVideos();
		fetchWorkspaces();

		const channel = supabase
			.channel("video_changes")
			.on(
				"postgres_changes",
				{ event: "*", schema: "public", table: "videos" },
				() => {
					fetchVideos();
				},
			)
			.subscribe((status) => {
				setIsRealtimeActive(status === "SUBSCRIBED");
			});

		return () => {
			supabase.removeChannel(channel);
		};
	}, [fetchVideos, fetchWorkspaces]);

	const hasActiveJob = videos.some(
		(vid) => vid.status !== "completed" && vid.status !== "failed",
	);

	// Polling fallback when there is an active ingestion job and Realtime is disconnected
	useEffect(() => {
		if (!hasActiveJob || isRealtimeActive) return;
		const interval = setInterval(() => {
			fetchVideos();
		}, 5000);
		return () => clearInterval(interval);
	}, [hasActiveJob, isRealtimeActive, fetchVideos]);

	const selectedWorkspace =
		workspaces.find((ws) => ws.id === selectedWorkspaceId) || null;

	return {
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
	};
}
