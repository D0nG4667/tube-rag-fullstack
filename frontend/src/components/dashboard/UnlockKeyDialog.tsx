"use client";

import { Unlock } from "lucide-react";
import type React from "react";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { type Locale, translations } from "@/lib/translations";

interface UnlockKeyDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	locale: string;
	unlockPassphrase: string;
	setUnlockPassphrase: (val: string) => void;
	unlockError: string;
	onUnlock: (e: React.FormEvent<HTMLFormElement>) => void;
	onSkip: () => void;
}

export function UnlockKeyDialog({
	open,
	onOpenChange,
	locale,
	unlockPassphrase,
	setUnlockPassphrase,
	unlockError,
	onUnlock,
	onSkip,
}: UnlockKeyDialogProps) {
	const t = translations[locale as Locale] || translations.en;

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				showCloseButton={false}
				className="max-w-sm p-6 bg-popover border border-border shadow-2xl rounded-2xl flex flex-col gap-4 text-center"
			>
				<div className="mx-auto p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 w-fit">
					<Unlock className="w-6 h-6 text-accent-cyan" aria-hidden="true" />
				</div>

				<div className="flex flex-col gap-1">
					<DialogTitle className="text-base font-semibold text-foreground">
						{t.lockedOverlayTitle}
					</DialogTitle>
					<DialogDescription className="text-xs text-muted-foreground">
						{t.lockedOverlayDesc}
					</DialogDescription>
				</div>

				<form onSubmit={onUnlock} className="flex flex-col gap-3">
					<label htmlFor="unlock-passphrase-input" className="sr-only">
						{t.passphrasePlaceholder}
					</label>
					<input
						id="unlock-passphrase-input"
						type="password"
						value={unlockPassphrase}
						onChange={(e) => setUnlockPassphrase(e.target.value)}
						placeholder={t.passphrasePlaceholder}
						className="w-full px-3 py-2 text-sm rounded-lg bg-muted/50 border border-input text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan text-foreground"
						required
					/>
					{unlockError && (
						<p
							role="alert"
							className="text-xs text-rose-600 dark:text-rose-400"
						>
							{unlockError}
						</p>
					)}
					<button
						type="submit"
						className="w-full min-h-[44px] lg:min-h-0 py-2 text-sm rounded-lg font-semibold bg-accent-cyan hover:bg-cyan-400 text-zinc-950 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						{t.unlockBtn}
					</button>
					<button
						type="button"
						onClick={onSkip}
						className="text-xs text-muted-foreground hover:text-foreground mt-1 transition py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan rounded"
					>
						{locale === "ar"
							? "تخطي / استخدام مفتاح الخادم"
							: "Skip / Use Server Key"}
					</button>
				</form>
			</DialogContent>
		</Dialog>
	);
}
