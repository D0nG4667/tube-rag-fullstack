"use client";

import { forwardRef, useImperativeHandle, useRef } from "react";
import ReactPlayer, { type YouTubeConfig } from "react-player/youtube";

export interface VideoPlayerRef {
	seekTo: (seconds: number) => void;
}

export interface VideoPlayerProps {
	youtubeId: string;
	onProgress?: (state: { playedSeconds: number }) => void;
}

const YOUTUBE_PLAYER_CONFIG: YouTubeConfig = {
	playerVars: { autoplay: 1, rel: 0 },
};

export const VideoPlayer = forwardRef<VideoPlayerRef, VideoPlayerProps>(
	({ youtubeId, onProgress }, ref) => {
		const playerRef = useRef<ReactPlayer>(null);

		useImperativeHandle(ref, () => ({
			seekTo: (seconds: number) => {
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
						playing
						onProgress={onProgress}
						config={YOUTUBE_PLAYER_CONFIG}
					/>
				) : (
					<div className="text-zinc-500 italic text-sm px-4 text-center">
						Select a video from the control drawer to begin.
					</div>
				)}
			</div>
		);
	},
);

VideoPlayer.displayName = "VideoPlayer";
