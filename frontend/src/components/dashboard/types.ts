export interface VideoNode {
	id: string;
	youtube_id: string;
	title: string;
	status: string;
}

export interface WorkspaceItem {
	id: string;
	name: string;
	video_ids: string[];
	created_at?: string | null;
}

export interface ToastMessage {
	text: string;
	type: "success" | "error" | "info";
}

export const CATALOG_VIDEOS: VideoNode[] = [
	{
		id: "00000000-0000-0000-0000-000000000001",
		youtube_id: "-9bo8HlSxwQ",
		title: "CS50x 2026 - Artificial Intelligence",
		status: "pending",
	},
	{
		id: "00000000-0000-0000-0000-000000000002",
		youtube_id: "dQw4w9WgXcQ",
		title: "Rick Astley - Never Gonna Give You Up (Official Music Video)",
		status: "completed",
	},
];
