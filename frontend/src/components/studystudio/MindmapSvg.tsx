import type { MindmapData } from "./types";
import { formatTime } from "./types";

export interface MindmapLayoutNode {
	id: string;
	type: "root" | "branch" | "leaf";
	label: string;
	x: number;
	y: number;
	seconds?: number;
}

export interface MindmapLayoutLink {
	path: string;
	type: "root-branch" | "branch-leaf";
}

export function getMindmapSvgLayout(data: MindmapData) {
	const width = 1200;
	const height = 800;
	const centerX = width / 2;
	const centerY = height / 2;

	const nodes: MindmapLayoutNode[] = [
		{
			id: "root",
			type: "root",
			label: data.subject,
			x: centerX,
			y: centerY,
		},
	];
	const links: MindmapLayoutLink[] = [];

	const placeColumn = (
		colBranches: MindmapData["branches"],
		side: "left" | "right",
	) => {
		const dir = side === "right" ? 1 : -1;
		const totalLeaves = colBranches.reduce(
			(sum, b) => sum + Math.max(1, b.leaves.length),
			0,
		);
		const startY = centerY - (totalLeaves * 60) / 2 + 30;
		let leafIdx = 0;

		colBranches.forEach((branch, bIdx) => {
			const branchId = `branch-${side}-${bIdx}`;
			const leavesCount = branch.leaves.length;
			let firstLeafY = startY + leafIdx * 60;
			let lastLeafY = firstLeafY;
			const branchLeafYs: number[] = [];

			if (leavesCount > 0) {
				branch.leaves.forEach((leaf, lIdx) => {
					const leafY = startY + leafIdx * 60;
					if (lIdx === 0) firstLeafY = leafY;
					lastLeafY = leafY;
					branchLeafYs.push(leafY);

					nodes.push({
						id: `leaf-${side}-${bIdx}-${lIdx}`,
						type: "leaf",
						label: leaf.text,
						x: centerX + dir * 360,
						y: leafY,
						seconds: leaf.seconds,
					});
					leafIdx++;
				});
			} else {
				leafIdx++;
			}

			const branchY = (firstLeafY + lastLeafY) / 2;
			nodes.push({
				id: branchId,
				type: "branch",
				label: branch.title,
				x: centerX + dir * 180,
				y: branchY,
			});

			links.push({
				path: `M ${centerX + dir * 65} ${centerY} C ${centerX + dir * 120} ${centerY}, ${centerX + dir * 120} ${branchY}, ${centerX + dir * (180 - 75)} ${branchY}`,
				type: "root-branch",
			});

			for (const leafY of branchLeafYs) {
				links.push({
					path: `M ${centerX + dir * (180 + 75)} ${branchY} C ${centerX + dir * 260} ${branchY}, ${centerX + dir * 260} ${leafY}, ${centerX + dir * (360 - 70)} ${leafY}`,
					type: "branch-leaf",
				});
			}
		});
	};

	placeColumn(
		data.branches.filter((_, idx) => idx % 2 === 0),
		"right",
	);
	placeColumn(
		data.branches.filter((_, idx) => idx % 2 !== 0),
		"left",
	);

	return { nodes, links, width, height };
}

export interface MindmapSvgProps {
	data: MindmapData;
	id?: string;
	idPrefix?: string;
	className?: string;
	interactive?: boolean;
	onSelectLeaf?: (seconds: number) => void;
}

export function MindmapSvg({
	data,
	id,
	idPrefix = "mindmap",
	className,
	interactive = false,
	onSelectLeaf,
}: MindmapSvgProps) {
	const { nodes, links, width, height } = getMindmapSvgLayout(data);
	const glowId = `${idPrefix}-glow`;
	const gradientId = `${idPrefix}-gradient`;

	return (
		<svg
			id={id}
			viewBox={`0 0 ${width} ${height}`}
			width={id ? width : undefined}
			height={id ? height : undefined}
			xmlns="http://www.w3.org/2000/svg"
			className={className}
		>
			<title>{data.subject}</title>
			<defs>
				<filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
					<feGaussianBlur stdDeviation="6" result="blur" />
					<feComposite in="SourceGraphic" in2="blur" operator="over" />
				</filter>
				<linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
					<stop offset="0%" stopColor="#06b6d4" />
					<stop offset="100%" stopColor="#0891b2" />
				</linearGradient>
			</defs>

			<rect width={width} height={height} fill="#09090b" rx={16} />

			{links.map((link, idx) => (
				<path
					// biome-ignore lint/suspicious/noArrayIndexKey: deterministic layout order
					key={`${idPrefix}-link-${idx}`}
					d={link.path}
					fill="none"
					stroke={link.type === "root-branch" ? "#06b6d4" : "#52525b"}
					strokeWidth={link.type === "root-branch" ? 2.5 : 1.25}
					strokeDasharray={link.type === "branch-leaf" ? "4,4" : undefined}
					opacity={link.type === "root-branch" ? 0.75 : 0.45}
				/>
			))}

			{nodes.map((node) => {
				const isInteractiveLeaf =
					interactive && node.type === "leaf" && node.seconds !== undefined;

				const handleActivate = () => {
					if (isInteractiveLeaf && node.seconds !== undefined) {
						onSelectLeaf?.(node.seconds);
					}
				};

				return (
					// biome-ignore lint/a11y/noStaticElementInteractions: role="button" applied dynamically only when interactive leaf
					<g
						key={`${idPrefix}-${node.id}`}
						transform={`translate(${node.x}, ${node.y})`}
						role={isInteractiveLeaf ? "button" : undefined}
						tabIndex={isInteractiveLeaf ? 0 : undefined}
						aria-label={
							isInteractiveLeaf && node.seconds !== undefined
								? `${node.label} at ${formatTime(node.seconds)}`
								: undefined
						}
						onClick={isInteractiveLeaf ? handleActivate : undefined}
						onKeyDown={
							isInteractiveLeaf
								? (e) => {
										if (e.key === "Enter" || e.key === " ") {
											e.preventDefault();
											handleActivate();
										}
									}
								: undefined
						}
						className={
							isInteractiveLeaf
								? "cursor-pointer group focus-visible:outline-none"
								: undefined
						}
					>
						{node.type === "root" && (
							<>
								<circle
									r={65}
									fill="#09090b"
									stroke={`url(#${gradientId})`}
									strokeWidth={3}
									filter={`url(#${glowId})`}
									opacity={0.9}
								/>
								<foreignObject x={-55} y={-45} width={110} height={90}>
									<div
										style={{
											width: "100%",
											height: "100%",
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
											textAlign: "center",
											fontSize: "12px",
											fontWeight: 700,
											color: "#f4f4f5",
											lineHeight: 1.35,
											padding: "0 4px",
											overflow: "hidden",
										}}
									>
										{node.label}
									</div>
								</foreignObject>
							</>
						)}

						{node.type === "branch" && (
							<>
								<rect
									x={-75}
									y={-22}
									width={150}
									height={44}
									rx={10}
									fill="#18181b"
									stroke="#06b6d4"
									strokeWidth={2}
									opacity={0.95}
								/>
								<foreignObject x={-70} y={-18} width={140} height={36}>
									<div
										style={{
											width: "100%",
											height: "100%",
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
											textAlign: "center",
											fontSize: "11px",
											fontWeight: 600,
											color: "#67e8f9",
											lineHeight: 1.25,
											padding: "0 4px",
											overflow: "hidden",
										}}
									>
										{node.label}
									</div>
								</foreignObject>
							</>
						)}

						{node.type === "leaf" && (
							<>
								<rect
									x={-70}
									y={-18}
									width={140}
									height={36}
									rx={8}
									fill="#09090b"
									stroke="#52525b"
									strokeWidth={1.2}
									className={
										isInteractiveLeaf
											? "group-hover:stroke-cyan-400 group-focus-visible:stroke-cyan-400 group-hover:fill-cyan-950/30 transition-colors"
											: undefined
									}
								/>
								<foreignObject x={-65} y={-14} width={130} height={28}>
									<div
										style={{
											width: "100%",
											height: "100%",
											display: "flex",
											flexDirection: "column",
											alignItems: "center",
											justifyContent: "center",
											textAlign: "center",
											lineHeight: 1.1,
											padding: "0 2px",
											overflow: "hidden",
										}}
									>
										<span
											style={{
												fontSize: "10px",
												color: "#e4e4e7",
												fontWeight: 500,
												textOverflow: "ellipsis",
												whiteSpace: "nowrap",
												overflow: "hidden",
												width: "100%",
											}}
										>
											{node.label}
										</span>
										{node.seconds !== undefined && (
											<span
												style={{
													fontSize: "9px",
													color: "#a1a1aa",
													fontFamily: "monospace",
													marginTop: "2px",
												}}
											>
												{formatTime(node.seconds)}
											</span>
										)}
									</div>
								</foreignObject>
							</>
						)}
					</g>
				);
			})}
		</svg>
	);
}
