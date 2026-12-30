"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { type Locale, translations } from "@/lib/translations";

export interface ModeToggleProps {
	locale?: string;
}

export function ModeToggle({ locale = "en" }: ModeToggleProps) {
	const t = translations[locale as Locale] || translations.en;
	const { theme, setTheme } = useTheme();
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);
	}, []);

	if (!mounted) {
		return (
			<div
				aria-hidden="true"
				className="w-11 h-11 lg:w-9 lg:h-9 rounded-lg border border-border bg-muted/50"
			/>
		);
	}

	const currentTheme = theme === "system" ? "dark" : theme;
	const label =
		currentTheme === "dark" ? t.switchToLightMode : t.switchToDarkMode;

	return (
		<button
			type="button"
			onClick={() => setTheme(currentTheme === "dark" ? "light" : "dark")}
			aria-label={label}
			title={label}
			className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 lg:w-9 lg:h-9 rounded-lg border border-border bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
		>
			{currentTheme === "dark" ? (
				<Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
			) : (
				<Moon className="w-4 h-4 text-cyan-600" aria-hidden="true" />
			)}
		</button>
	);
}
