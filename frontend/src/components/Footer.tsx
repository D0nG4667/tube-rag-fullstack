import { Heart } from "lucide-react";
import type React from "react";

export interface FooterProps {
	locale?: string;
	minimal?: boolean;
}

export const Footer: React.FC<FooterProps> = ({
	locale = "en",
	minimal = false,
}) => {
	const creationYear = 2026;
	const currentYear = new Date().getFullYear();
	const isRtl = locale === "ar";
	const yearLabel =
		currentYear !== creationYear
			? `${creationYear} - ${currentYear}`
			: `${creationYear}`;

	if (minimal) {
		return (
			<footer className="w-full mt-auto py-3 px-4 border-t border-border bg-muted/30 backdrop-blur-md text-xs text-muted-foreground flex flex-col items-center gap-1 shrink-0 select-none">
				<div className="flex items-center gap-1">
					<span>{isRtl ? "صنع بـ" : "Made with"}</span>
					<Heart
						className="w-3 h-3 text-rose-500 fill-rose-500 inline-block"
						aria-hidden="true"
					/>
					<span>{isRtl ? "بواسطة" : "by"}</span>
					<a
						href="https://linkedin.com/in/dr-gabriel-okundaye"
						target="_blank"
						rel="noreferrer"
						className="text-cyan-700 dark:text-cyan-400 hover:underline font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan rounded"
					>
						Gabriel Okundaye
					</a>
				</div>
				<div>
					© {yearLabel}{" "}
					{isRtl ? "جميع الحقوق محفوظة." : "TubeRAG. All rights reserved."}
				</div>
			</footer>
		);
	}

	return (
		<footer className="w-full mt-auto py-8 border-t border-border bg-background/60 backdrop-blur-lg text-center z-10 relative">
			<div className="max-w-4xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
				<div className="flex items-center gap-1">
					<span>{isRtl ? "صنع بـ" : "Made with"}</span>
					<Heart
						className="w-3.5 h-3.5 text-rose-500 fill-rose-500 inline-block"
						aria-hidden="true"
					/>
					<span>{isRtl ? "بواسطة" : "by"}</span>
					<a
						href="https://linkedin.com/in/dr-gabriel-okundaye"
						target="_blank"
						rel="noreferrer"
						className="text-cyan-700 dark:text-cyan-400 hover:underline font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan rounded"
					>
						Gabriel Okundaye
					</a>
				</div>
				<div className="flex items-center gap-1.5">
					<span>© {yearLabel}</span>
					<span aria-hidden="true">•</span>
					<span>
						{isRtl ? "جميع الحقوق محفوظة." : "TubeRAG. All rights reserved."}
					</span>
				</div>
			</div>
		</footer>
	);
};

export default Footer;
