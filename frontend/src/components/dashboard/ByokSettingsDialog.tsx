"use client";

import {
	AlertTriangle,
	Eye,
	EyeOff,
	Key,
	Trash2,
	Unlock,
	X,
} from "lucide-react";
import type React from "react";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { type Locale, translations } from "@/lib/translations";

interface ByokSettingsDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	locale: string;
	tempApiKey: string;
	setTempApiKey: (val: string) => void;
	passphrase: string;
	setPassphrase: (val: string) => void;
	showApiKey: boolean;
	setShowApiKey: (val: boolean) => void;
	hasSavedKey: boolean;
	isKeyLocked?: boolean;
	onOpenUnlock?: () => void;
	onSave: (e: React.FormEvent<HTMLFormElement>) => void;
	onClear: () => void;
}

export function ByokSettingsDialog({
	open,
	onOpenChange,
	locale,
	tempApiKey,
	setTempApiKey,
	passphrase,
	setPassphrase,
	showApiKey,
	setShowApiKey,
	hasSavedKey,
	isKeyLocked = false,
	onOpenUnlock,
	onSave,
	onClear,
}: ByokSettingsDialogProps) {
	const t = translations[locale as Locale] || translations.en;

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				showCloseButton={false}
				className="max-w-md p-6 bg-popover border border-border shadow-2xl rounded-2xl flex flex-col gap-4"
			>
				<div className="flex justify-between items-center pb-2 border-b border-border gap-2">
					<div className="flex items-center gap-2">
						<Key className="w-5 h-5 text-accent-cyan" aria-hidden="true" />
						<DialogTitle className="text-base font-semibold text-foreground">
							{t.settingsTitle}
						</DialogTitle>
					</div>
					<button
						type="button"
						onClick={() => onOpenChange(false)}
						aria-label="Close settings"
						className="min-h-[44px] min-w-[44px] lg:min-h-[36px] lg:min-w-[36px] p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						<X className="w-4 h-4" aria-hidden="true" />
					</button>
				</div>

				<DialogDescription className="text-xs text-muted-foreground leading-relaxed">
					{t.settingsDesc}
				</DialogDescription>

				{isKeyLocked && onOpenUnlock && (
					<button
						type="button"
						onClick={() => {
							onOpenChange(false);
							onOpenUnlock();
						}}
						className="w-full min-h-[44px] lg:min-h-[38px] px-3 py-2 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center justify-center gap-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						<Unlock className="w-4 h-4" aria-hidden="true" />
						<span>{t.unlockSavedKeyBtn}</span>
					</button>
				)}

				<form onSubmit={onSave} className="flex flex-col gap-4">
					<div className="flex flex-col gap-1.5">
						<label
							htmlFor="gemini-api-key"
							className="text-xs text-foreground font-semibold"
						>
							{locale === "ar" ? "مفتاح GEMINI API" : "GEMINI API KEY"}
						</label>
						<div className="relative">
							<input
								id="gemini-api-key"
								type={showApiKey ? "text" : "password"}
								value={tempApiKey}
								onChange={(e) => setTempApiKey(e.target.value)}
								placeholder={t.keyPlaceholder}
								className="w-full ps-3 pe-11 py-2 text-sm rounded-lg bg-muted/50 border border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan text-foreground"
								required
							/>
							<button
								type="button"
								onClick={() => setShowApiKey(!showApiKey)}
								aria-label={showApiKey ? "Hide API key" : "Show API key"}
								className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center absolute end-0.5 lg:end-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
							>
								{showApiKey ? (
									<EyeOff className="w-4 h-4" aria-hidden="true" />
								) : (
									<Eye className="w-4 h-4" aria-hidden="true" />
								)}
							</button>
						</div>
					</div>

					<div className="flex flex-col gap-1.5">
						<label
							htmlFor="passphrase"
							className="text-xs text-foreground font-semibold"
						>
							{t.passphraseLabel}
						</label>
						<input
							id="passphrase"
							type="password"
							value={passphrase}
							onChange={(e) => setPassphrase(e.target.value)}
							placeholder={t.passphraseSetupPlaceholder}
							className="w-full px-3 py-2 text-sm rounded-lg bg-muted/50 border border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan text-foreground"
							required
						/>
						<span className="text-xs text-amber-700 dark:text-amber-400 font-medium leading-normal flex items-start gap-1.5 mt-0.5">
							<AlertTriangle
								className="w-3.5 h-3.5 shrink-0 mt-0.5"
								aria-hidden="true"
							/>
							<span>
								{locale === "ar"
									? "تحذير: لا يتم حفظ عبارة المرور على أي خادم مطلقًا. في حال فقدانها، يجب مسح المفتاح وإعادة إدخاله."
									: "Warning: The passphrase is never stored on any server. If lost, you must clear and re-enter your API key."}
							</span>
						</span>
					</div>

					<div className="flex gap-3 mt-2">
						<button
							type="submit"
							className="flex-1 min-h-[44px] lg:min-h-0 py-2 text-sm rounded-lg font-semibold bg-accent-cyan hover:bg-cyan-400 text-zinc-950 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
						>
							{t.saveSettingsBtn}
						</button>
						{hasSavedKey && (
							<button
								type="button"
								onClick={onClear}
								aria-label={t.clearSettingsBtn}
								title={t.clearSettingsBtn}
								className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 px-3 py-2 text-sm rounded-lg font-semibold border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400 hover:bg-rose-500/20 transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
							>
								<Trash2 className="w-4 h-4" aria-hidden="true" />
							</button>
						)}
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
