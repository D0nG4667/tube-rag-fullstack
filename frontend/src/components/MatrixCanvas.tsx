"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";

const PARTICLE_COUNT = 250;
const MAX_CONNECTION_DISTANCE = 2.4;

interface ParticleFieldProps {
	selectedVideoId?: string;
	isFocused?: boolean;
	active?: boolean;
	isLight?: boolean;
	reducedMotion?: boolean;
}

function ParticleField({
	selectedVideoId,
	isFocused = false,
	active = false,
	isLight = false,
	reducedMotion = false,
}: ParticleFieldProps) {
	const groupRef = useRef<THREE.Group>(null);
	const lightRef = useRef<THREE.PointLight>(null);
	const mouseRef = useRef({ x: 0, y: 0 });
	const zoomOffsetRef = useRef({ z: 0 });
	const { invalidate } = useThree();

	// Generate immutable base positions and theme-aware colors
	const basePositions = useMemo(() => {
		const pos = new Float32Array(PARTICLE_COUNT * 3);
		for (let i = 0; i < PARTICLE_COUNT; i++) {
			pos[i * 3] = (Math.random() - 0.5) * 12;
			pos[i * 3 + 1] = (Math.random() - 0.5) * 12;
			pos[i * 3 + 2] = (Math.random() - 0.5) * 12;
		}
		return pos;
	}, []);

	const colorFlags = useMemo(() => {
		const flags = new Uint8Array(PARTICLE_COUNT);
		for (let i = 0; i < PARTICLE_COUNT; i++) {
			flags[i] = Math.random() > 0.5 ? 1 : 0;
		}
		return flags;
	}, []);

	const colors = useMemo(() => {
		const cols = new Float32Array(PARTICLE_COUNT * 3);
		for (let i = 0; i < PARTICLE_COUNT; i++) {
			const isCyan = colorFlags[i] === 1;
			if (isLight) {
				cols[i * 3] = isCyan ? 0.05 : 0.31;
				cols[i * 3 + 1] = isCyan ? 0.58 : 0.27;
				cols[i * 3 + 2] = isCyan ? 0.53 : 0.9;
			} else {
				cols[i * 3] = isCyan ? 0.02 : 0.48;
				cols[i * 3 + 1] = isCyan ? 0.71 : 0.22;
				cols[i * 3 + 2] = isCyan ? 0.83 : 0.93;
			}
		}
		return cols;
	}, [colorFlags, isLight]);

	const [linePositions, lineColors] = useMemo(() => {
		const linePos: number[] = [];
		const lineCols: number[] = [];
		for (let i = 0; i < PARTICLE_COUNT; i++) {
			const xi = basePositions[i * 3];
			const yi = basePositions[i * 3 + 1];
			const zi = basePositions[i * 3 + 2];
			for (let j = i + 1; j < PARTICLE_COUNT; j++) {
				const xj = basePositions[j * 3];
				const yj = basePositions[j * 3 + 1];
				const zj = basePositions[j * 3 + 2];
				const dx = xi - xj;
				const dy = yi - yj;
				const dz = zi - zj;
				if (Math.sqrt(dx * dx + dy * dy + dz * dz) < MAX_CONNECTION_DISTANCE) {
					linePos.push(xi, yi, zi, xj, yj, zj);
					lineCols.push(
						colors[i * 3],
						colors[i * 3 + 1],
						colors[i * 3 + 2],
						colors[j * 3],
						colors[j * 3 + 1],
						colors[j * 3 + 2],
					);
				}
			}
		}
		return [new Float32Array(linePos), new Float32Array(lineCols)];
	}, [basePositions, colors]);

	// Request a frame whenever theme or state props change
	// biome-ignore lint/correctness/useExhaustiveDependencies: explicit invalidation triggers demand render
	useEffect(() => {
		invalidate();
	}, [isLight, active, isFocused, selectedVideoId, invalidate]);

	// Throttled pointer parallax listener (demand-driven)
	useEffect(() => {
		if (reducedMotion) return;
		let rafId: number | null = null;
		const handleMouseMove = (e: MouseEvent) => {
			mouseRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
			mouseRef.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
			if (rafId === null) {
				rafId = window.requestAnimationFrame(() => {
					rafId = null;
					invalidate();
				});
			}
		};
		window.addEventListener("mousemove", handleMouseMove, { passive: true });
		return () => {
			window.removeEventListener("mousemove", handleMouseMove);
			if (rafId !== null) window.cancelAnimationFrame(rafId);
		};
	}, [reducedMotion, invalidate]);

	// GSAP zoom animation when selecting a video
	useEffect(() => {
		if (!selectedVideoId || reducedMotion) return;
		const tween = gsap.fromTo(
			zoomOffsetRef.current,
			{ z: -2.0 },
			{
				z: 0,
				duration: 1.2,
				ease: "power2.out",
				onUpdate: () => invalidate(),
			},
		);
		return () => {
			tween.kill();
		};
	}, [selectedVideoId, reducedMotion, invalidate]);

	// GSAP light intensity transition on active/focus change
	useEffect(() => {
		if (!lightRef.current) return;
		const baseIntensity = active ? 3.5 : 1.5;
		const targetIntensity = baseIntensity * (isFocused ? 2.2 : 1.0);
		if (reducedMotion) {
			lightRef.current.intensity = targetIntensity;
			invalidate();
			return;
		}
		const tween = gsap.to(lightRef.current, {
			intensity: targetIntensity,
			duration: 0.7,
			ease: "power2.out",
			onUpdate: () => invalidate(),
		});
		return () => {
			tween.kill();
		};
	}, [isFocused, active, reducedMotion, invalidate]);

	// Gentle demand-driven drift only while an ingestion job is active
	useEffect(() => {
		if (!active || reducedMotion) return;
		const id = window.setInterval(() => invalidate(), 100);
		return () => window.clearInterval(id);
	}, [active, reducedMotion, invalidate]);

	useFrame((state) => {
		// Animate whole group together so particles never detach from constellation edges
		if (groupRef.current && !reducedMotion) {
			const time = state.clock.getElapsedTime();
			groupRef.current.rotation.y = time * 0.04;
			groupRef.current.position.y = Math.sin(time * 0.6) * 0.08;
		}

		const targetX = reducedMotion
			? 0
			: mouseRef.current.x * (isFocused ? 0.8 : 1.5);
		const targetY = reducedMotion
			? 0
			: mouseRef.current.y * (isFocused ? 0.6 : 1.2);
		const targetZ = (isFocused ? 3.5 : 5.0) + zoomOffsetRef.current.z;

		state.camera.position.x += (targetX - state.camera.position.x) * 0.12;
		state.camera.position.y += (targetY - state.camera.position.y) * 0.12;
		state.camera.position.z += (targetZ - state.camera.position.z) * 0.12;
		state.camera.lookAt(0, 0, 0);
	});

	return (
		<>
			<pointLight
				ref={lightRef}
				position={[2, 3, 2]}
				intensity={active ? 3.5 : 1.5}
				color={
					isLight
						? active
							? "#0d9488"
							: "#4f46e5"
						: active
							? "#06b6d4"
							: "#7c3aed"
				}
			/>
			<group ref={groupRef}>
				<points>
					<bufferGeometry>
						<bufferAttribute
							attach="attributes-position"
							args={[basePositions, 3]}
						/>
						<bufferAttribute attach="attributes-color" args={[colors, 3]} />
					</bufferGeometry>
					<pointsMaterial
						size={isLight ? 0.11 : 0.08}
						vertexColors
						transparent
						opacity={isLight ? 0.9 : 0.8}
						sizeAttenuation
						depthWrite={false}
					/>
				</points>

				{linePositions.length > 0 && (
					<lineSegments>
						<bufferGeometry>
							<bufferAttribute
								attach="attributes-position"
								args={[linePositions, 3]}
							/>
							<bufferAttribute
								attach="attributes-color"
								args={[lineColors, 3]}
							/>
						</bufferGeometry>
						<lineBasicMaterial
							vertexColors
							transparent
							opacity={isLight ? 0.22 : 0.14}
							depthWrite={false}
						/>
					</lineSegments>
				)}
			</group>
		</>
	);
}

export interface MatrixCanvasProps {
	active?: boolean;
	selectedVideoId?: string;
	isFocused?: boolean;
}

export function MatrixCanvas({
	active = false,
	selectedVideoId,
	isFocused = false,
}: MatrixCanvasProps) {
	const { resolvedTheme } = useTheme();
	const [mounted, setMounted] = useState(false);
	const [reducedMotion, setReducedMotion] = useState(false);

	useEffect(() => {
		setMounted(true);
		const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
		setReducedMotion(mq.matches);
		const onChange = (event: MediaQueryListEvent) => {
			setReducedMotion(event.matches);
		};
		mq.addEventListener("change", onChange);
		return () => mq.removeEventListener("change", onChange);
	}, []);

	const isLight = mounted && resolvedTheme === "light";

	return (
		<div
			aria-hidden="true"
			className="fixed inset-0 -z-10 bg-zinc-50 dark:bg-zinc-950 transition-colors duration-500"
		>
			<Canvas
				frameloop="demand"
				camera={{ position: [0, 0, 5], fov: 60 }}
				gl={{ antialias: true }}
			>
				<ambientLight intensity={isLight ? 0.85 : 0.4} />
				<ParticleField
					selectedVideoId={selectedVideoId}
					isFocused={isFocused}
					active={active}
					isLight={isLight}
					reducedMotion={reducedMotion}
				/>
			</Canvas>
		</div>
	);
}

export default MatrixCanvas;
