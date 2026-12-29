import type { DialogueTurn, MindmapData, StudyStudioTab } from "./types";
import { formatTime } from "./types";

function triggerDownload(url: string, filename: string, revoke: boolean) {
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	if (revoke) {
		setTimeout(() => URL.revokeObjectURL(url), 0);
	}
}

export function buildShareSummary(params: {
	videoTitle: string;
	activeTab: StudyStudioTab;
	outline: string;
	podcastScript: DialogueTurn[];
	mindmap: MindmapData | null;
	notes: string;
}): string {
	const { videoTitle, activeTab, outline, podcastScript, mindmap, notes } =
		params;

	let body = "Insights and outlines prepared in StudyStudio.";
	if (activeTab === "outline" && outline) {
		body = `LECTURE OUTLINE:\n\n${outline}`;
	} else if (activeTab === "podcast" && podcastScript.length > 0) {
		body = `PODCAST SCRIPT:\n\n${podcastScript
			.map((turn) => `${turn.host.toUpperCase()}:\n"${turn.text}"`)
			.join("\n\n")}`;
	} else if (activeTab === "mindmap" && mindmap) {
		body = `CONCEPT MINDMAP:\nSubject: ${mindmap.subject}\n\n${mindmap.branches
			.map(
				(b) =>
					`${b.title}\n${b.leaves
						.map((l) => `  - ${l.text} (${formatTime(l.seconds)})`)
						.join("\n")}`,
			)
			.join("\n\n")}`;
	} else if (activeTab === "notes" && notes) {
		body = `STUDY NOTES:\n\n${notes}`;
	}

	return [
		"TubeRAG StudyStudio Insights",
		`Video: ${videoTitle}`,
		"----------------------------------------",
		body,
		"----------------------------------------",
		"Prepared with TubeRAG.",
	].join("\n\n");
}

export function downloadTextFile(
	content: string,
	filename: string,
	mimeType: string,
) {
	const blob = new Blob([content], { type: mimeType });
	const url = URL.createObjectURL(blob);
	triggerDownload(url, filename, true);
}

export function downloadAudioUrl(audioUrl: string, videoId: string) {
	triggerDownload(audioUrl, `podcast-${videoId}.wav`, false);
}

export function downloadMindmapSvgElement(videoId: string): boolean {
	const svgEl = document.getElementById("mindmap-export-svg");
	if (!svgEl) return false;
	const serializer = new XMLSerializer();
	const source = serializer.serializeToString(svgEl);
	const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
	triggerDownload(url, `mindmap-${videoId}.svg`, false);
	return true;
}

export function downloadNotesPng(
	notes: string,
	videoId: string,
	isRtl: boolean,
) {
	if (!notes) return;
	const canvas = document.createElement("canvas");
	const ctx = canvas.getContext("2d");
	if (!ctx) return;

	const lines = notes.split("\n");
	const lineHeight = 35;
	const padding = 50;
	canvas.width = 850;
	canvas.height = Math.max(600, lines.length * lineHeight + 120);

	ctx.fillStyle = "#09090b";
	ctx.fillRect(0, 0, canvas.width, canvas.height);

	ctx.fillStyle = "rgba(6, 182, 212, 0.7)";
	ctx.font = "bold 14px sans-serif";
	ctx.fillText("TubeRAG STUDY NOTES", padding + 50, 45);

	ctx.strokeStyle = "rgba(63, 63, 70, 0.45)";
	ctx.lineWidth = 1;
	for (let y = 90; y < canvas.height - 30; y += lineHeight) {
		ctx.beginPath();
		ctx.moveTo(padding, y);
		ctx.lineTo(canvas.width - padding, y);
		ctx.stroke();
	}

	ctx.strokeStyle = "rgba(239, 68, 68, 0.35)";
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	const marginX = isRtl ? canvas.width - 90 : 90;
	ctx.moveTo(marginX, 0);
	ctx.lineTo(marginX, canvas.height);
	ctx.stroke();

	ctx.fillStyle = isRtl
		? "rgba(6, 182, 212, 0.95)"
		: "rgba(165, 243, 252, 0.95)";
	if (isRtl) {
		ctx.font = "20px 'Aref Ruqaa', serif";
		ctx.textAlign = "right";
		for (let i = 0; i < lines.length; i++) {
			ctx.fillText(lines[i], canvas.width - 110, 80 + i * lineHeight);
		}
	} else {
		ctx.font = "22px 'Caveat', cursive, sans-serif";
		ctx.textAlign = "left";
		for (let i = 0; i < lines.length; i++) {
			ctx.fillText(lines[i], 110, 80 + i * lineHeight);
		}
	}

	const dataUrl = canvas.toDataURL("image/png");
	triggerDownload(dataUrl, `notes-${videoId}.png`, false);
}
