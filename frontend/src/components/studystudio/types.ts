import type { ShowToastFn } from "@/components/dashboard/types";

export interface DialogueTurn {
	host: string;
	text: string;
}

export interface MindmapLeaf {
	text: string;
	seconds: number;
}

export interface MindmapBranch {
	title: string;
	leaves: MindmapLeaf[];
}

export interface MindmapData {
	subject: string;
	branches: MindmapBranch[];
}

export type StudyStudioTab = "outline" | "podcast" | "mindmap" | "notes";

export interface StudyStudioProps {
	videoId: string;
	videoTitle: string;
	videoStatus?: string;
	onSeek: (seconds: number) => void;
	geminiApiKey?: string;
	isOpen: boolean;
	onToggleOpen: () => void;
	locale?: string;
	onApiKeyExpired?: () => void;
	onShowToast?: ShowToastFn;
}

export function formatTime(secs: number): string {
	const total = Math.max(0, Math.floor(secs));
	const m = Math.floor(total / 60);
	const s = total % 60;
	return `${m}:${s < 10 ? "0" : ""}${s}`;
}
