import type { Metadata } from "next";
import "./globals.css";
import { Aref_Ruqaa, Caveat, Inter } from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const inter = Inter({
	subsets: ["latin"],
	weight: ["300", "400", "500", "600", "700"],
	variable: "--font-sans",
});

const caveat = Caveat({
	subsets: ["latin"],
	weight: ["400", "500", "600", "700"],
	variable: "--font-caveat",
});

const arefRuqaa = Aref_Ruqaa({
	subsets: ["arabic"],
	weight: ["400", "700"],
	variable: "--font-aref-ruqaa",
});

export const metadata: Metadata = {
	title: "TubeRAG - AI Video Analysis & Chat Engine",
	description:
		"Interact with your video sources via an advanced StudyStudio, presentation outlines, alternating voice podcasts, and concept mindmaps.",
	metadataBase: new URL(
		process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
	),
	openGraph: {
		title: "TubeRAG - AI Video Analysis & Chat Engine",
		description:
			"Interact with your video sources via an advanced StudyStudio, presentation outlines, alternating voice podcasts, and concept mindmaps.",
		url: "/",
		siteName: "TubeRAG",
		images: [
			{
				url: "/og-image.png",
				width: 1200,
				height: 630,
				alt: "TubeRAG Platform Social Card Preview",
			},
		],
		type: "website",
	},
	twitter: {
		card: "summary_large_image",
		title: "TubeRAG - AI Video Analysis & Chat Engine",
		description:
			"Interact with your video sources via an advanced StudyStudio, presentation outlines, alternating voice podcasts, and concept mindmaps.",
		images: ["/og-image.png"],
	},
	icons: {
		icon: "/favicon.ico",
		apple: "/logo.png",
	},
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html
			lang="en"
			suppressHydrationWarning
			className={cn(
				"font-sans",
				inter.variable,
				caveat.variable,
				arefRuqaa.variable,
			)}
		>
			<body
				className="antialiased bg-background text-foreground transition-colors duration-300"
				suppressHydrationWarning
			>
				<ThemeProvider
					attribute="class"
					defaultTheme="dark"
					enableSystem
					disableTransitionOnChange
				>
					<TooltipProvider>{children}</TooltipProvider>
				</ThemeProvider>
			</body>
		</html>
	);
}
