export function WorkspaceSkeleton() {
	return (
		<output
			aria-busy="true"
			aria-label="Loading workspace"
			className="h-screen w-full flex bg-background overflow-hidden safe-area-inset"
		>
			{/* Desktop left drawer placeholder */}
			<div className="hidden lg:flex w-[320px] shrink-0 border-e border-border bg-card/50 p-4 flex-col gap-4 animate-pulse">
				<div className="h-6 w-36 rounded-lg bg-muted" />
				<div className="h-10 w-full rounded-lg bg-muted/80" />
				<div className="h-px w-full bg-border" />
				<div className="h-4 w-28 rounded bg-muted/70" />
				<div className="h-16 w-full rounded-xl bg-muted/60" />
				<div className="h-16 w-full rounded-xl bg-muted/60" />
				<div className="h-16 w-full rounded-xl bg-muted/60" />
			</div>

			{/* Main console area */}
			<div className="flex-1 flex flex-col p-3 lg:p-6 gap-4 lg:gap-6 min-w-0 animate-pulse">
				{/* Header bar skeleton */}
				<div className="glass-panel rounded-xl p-3 lg:p-4 flex items-center justify-between gap-3">
					<div className="flex items-center gap-2">
						<div className="h-7 w-7 rounded-lg bg-muted" />
						<div className="h-4 w-36 rounded bg-muted" />
					</div>
					<div className="flex items-center gap-2">
						<div className="hidden md:block h-7 w-32 rounded-lg bg-muted/70" />
						<div className="h-9 w-9 rounded-lg bg-muted" />
						<div className="h-9 w-9 rounded-lg bg-muted" />
					</div>
				</div>

				{/* Content panes skeleton */}
				<div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-0">
					<div className="lg:col-span-5 glass-panel rounded-xl p-4 flex flex-col gap-3">
						<div className="h-3 w-28 rounded bg-muted/70" />
						<div className="w-full aspect-video rounded-xl bg-muted/60" />
					</div>
					<div className="lg:col-span-4 glass-panel rounded-xl p-4 flex flex-col gap-3 min-h-0">
						<div className="h-4 w-24 rounded bg-muted/70" />
						<div className="flex-1 flex flex-col gap-3 pt-2">
							<div className="h-16 w-4/5 rounded-xl bg-muted/60" />
							<div className="h-10 w-2/3 rounded-xl bg-muted/50 self-end" />
							<div className="h-20 w-5/6 rounded-xl bg-muted/60" />
						</div>
						<div className="h-10 w-full rounded-lg bg-muted/70" />
					</div>
					<div className="hidden lg:flex lg:col-span-3 glass-panel rounded-xl p-4 flex-col gap-3">
						<div className="h-4 w-28 rounded bg-muted/70" />
						<div className="grid grid-cols-4 gap-1.5">
							<div className="h-8 rounded-lg bg-muted/60" />
							<div className="h-8 rounded-lg bg-muted/50" />
							<div className="h-8 rounded-lg bg-muted/50" />
							<div className="h-8 rounded-lg bg-muted/50" />
						</div>
						<div className="h-32 w-full rounded-xl bg-muted/60 mt-2" />
					</div>
				</div>
			</div>
		</output>
	);
}
