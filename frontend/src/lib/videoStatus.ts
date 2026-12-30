import type { TranslationKey } from "@/lib/translations";

export interface VideoPipelineStage {
	labelKey: TranslationKey;
	stepIndex: 1 | 2 | 3 | 4;
	isReady: boolean;
	isFailed: boolean;
	isProcessing: boolean;
}

export function getVideoPipelineStage(status: string): VideoPipelineStage {
	switch (status) {
		case "completed":
			return {
				labelKey: "statusReady",
				stepIndex: 4,
				isReady: true,
				isFailed: false,
				isProcessing: false,
			};
		case "failed":
			return {
				labelKey: "statusFailed",
				stepIndex: 1,
				isReady: false,
				isFailed: true,
				isProcessing: false,
			};
		case "processing_frames":
			return {
				labelKey: "statusAnalyzingSlides",
				stepIndex: 3,
				isReady: false,
				isFailed: false,
				isProcessing: true,
			};
		case "transcribing":
		case "processing":
			return {
				labelKey: "statusTranscribing",
				stepIndex: 2,
				isReady: false,
				isFailed: false,
				isProcessing: true,
			};
		default:
			return {
				labelKey: "statusQueued",
				stepIndex: 1,
				isReady: false,
				isFailed: false,
				isProcessing: true,
			};
	}
}
