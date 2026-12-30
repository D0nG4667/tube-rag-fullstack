import type { DialogueTurn } from "./types";

export interface TurnTiming {
	index: number;
	startTime: number;
	endTime: number;
}

function getTurnWeight(turn: DialogueTurn): number {
	const cleaned = turn.text.replace(/\[[^\]]+\]\s*/g, "").trim();
	return Math.max(12, cleaned.length);
}

/**
 * Partition an audio duration proportionally across dialogue turns based on cleaned text length.
 */
export function computeTurnTimings(
	script: DialogueTurn[],
	duration: number,
): TurnTiming[] {
	if (script.length === 0 || !Number.isFinite(duration) || duration <= 0) {
		return [];
	}

	const weights = script.map(getTurnWeight);
	const totalWeight = weights.reduce((sum, w) => sum + w, 0);
	let cursor = 0;

	return weights.map((weight, index) => {
		const isLast = index === weights.length - 1;
		const span = isLast ? duration - cursor : (weight / totalWeight) * duration;
		const startTime = cursor;
		const endTime = isLast ? duration : cursor + span;
		cursor = endTime;
		return { index, startTime, endTime };
	});
}

/**
 * Return the active dialogue turn index for a given playback timestamp, or -1 if unavailable.
 */
export function findActiveTurnIndex(
	timings: TurnTiming[],
	currentTime: number,
): number {
	if (
		timings.length === 0 ||
		!Number.isFinite(currentTime) ||
		currentTime < 0
	) {
		return -1;
	}

	for (const timing of timings) {
		if (currentTime >= timing.startTime && currentTime < timing.endTime) {
			return timing.index;
		}
	}

	return timings[timings.length - 1].index;
}
