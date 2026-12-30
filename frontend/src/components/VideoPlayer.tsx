"use client";

import {
	forwardRef,
	useEffect,
	useImperativeHandle,
	useRef,
	useState,
} from "react";
import ReactPlayer, { type YouTubeConfig } from "react-player/youtube";

export interface VideoPlayerRef {
	seekTo: (seconds: number) => void;
}

export interface VideoPlayerProps {
	youtubeId: string;
	emptyMessage?: string;
	onProgress?: (state: { playedSeconds: number }) => void;
}

const YOUTUBE_PLAYER_CONFIG: YouTubeConfig = {
	playerVars: { autoplay: 0, rel: 0 },
};

export const VideoPlayer = forwardRef<VideoPlayerRef, VideoPlayerProps>(
	(
		{
			youtubeId,
			emptyMessage = "Select a video from the sources drawer to begin.",
			onProgress,
		},
		ref,
	) => {
		const playerRef = useRef<ReactPlayer>(null);
		const [shouldPlay, setShouldPlay] = useState(false);

		// Reset autoplay state whenever the loaded video changes so loads stay quiet
		// biome-ignore lint/correctness/useExhaustiveDependencies: reset play flag intentionally on youtubeId change
		useEffect(() => {
			setShouldPlay(false);
		}, [youtubeId]);

		useImperativeHandle(ref, () => ({
			seekTo: (seconds: number) => {
				setShouldPlay(true);
				playerRef.current?.seekTo(seconds, "seconds");
			},
		}));

		const videoUrl = `https://www.youtube.com/watch?v=${youtubeId}`;

		return (
			<div className="relative w-full aspect-video rounded-xl overflow-hidden glass-panel flex items-center justify-center">
				{youtubeId ? (
					<ReactPlayer
						ref={playerRef}
						url={videoUrl}
						width="100%"
						height="100%"
						controls
						playing={shouldPlay}
						onPlay={() => setShouldPlay(true)}
						onPause={() => setShouldPlay(false)}
						onProgress={onProgress}
						config={YOUTUBE_PLAYER_CONFIG}
					/>
				) : (
					<div className="text-muted-foreground italic text-sm px-4 text-center">
						{emptyMessage}
					</div>
				)}
			</div>
		);
	},
);

VideoPlayer.displayName = "VideoPlayer";
