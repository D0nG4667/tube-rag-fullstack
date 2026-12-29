"use client";
import {
	ArrowLeft,
	BookOpen,
	BrainCircuit,
	Coffee,
	Database,
	Download,
	Eye,
	History,
	Key,
	Layers,
	Lock,
	Network,
	Radio,
	Rocket,
	ShieldCheck,
	Tv,
	Users,
	X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import Footer from "@/components/Footer";
import { ModeToggle } from "@/components/ModeToggle";
import { Badge } from "@/components/ui/badge";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";

interface RoadmapItem {
	title: string;
	titleAr: string;
	desc: string;
	descAr: string;
	status: "completed" | "in-dev" | "planned";
	icon: React.ComponentType<{ className?: string }>;
}

interface RoadmapPhase {
	phaseTitle: string;
	phaseTitleAr: string;
	timeline: string;
	timelineAr: string;
	status: "completed" | "in-progress" | "planned";
	items: RoadmapItem[];
}

export default function RoadmapPage() {
	const params = useParams();
	const locale = (params?.locale as string) || "en";
	const isRtl = locale === "ar";
	const [isCoffeeModalOpen, setIsCoffeeModalOpen] = useState(false);

	const coffeeUrl =
		process.env.NEXT_PUBLIC_COFFEE_URL ||
		"https://sociabuzz.com/gabcares/support";

	const phases: RoadmapPhase[] = [
		{
			phaseTitle: "Phase 1: Core Synthesis & Pipeline",
			phaseTitleAr: "المرحلة الأولى: التوليد والبحث الأساسي",
			timeline: "Q1 - Q2 2026",
			timelineAr: "الربع الأول - الثاني 2026",
			status: "completed",
			items: [
				{
					title: "Public Video Ingestion",
					titleAr: "استيراد مقاطع الفيديو العامة",
					desc: "Asynchronous processing queue powered by serverless Upstash QStash, returning instant 202 responses.",
					descAr:
						"طابور معالجة غير متزامن مدعوم بـ Upstash QStash اللاسيرفري، مع استجابة 202 فورية.",
					status: "completed",
					icon: Tv,
				},
				{
					title: "Supabase pgvector Database",
					titleAr: "تكامل قاعدة بيانات pgvector",
					desc: "Chunking and embedding transcript text structures for semantic vector-aware querying and citations.",
					descAr:
						"تقسيم وتضمين نصوص النصوص للبحث الدلالي الفائق المبني على النواقل والاستشهاد بالمصادر.",
					status: "completed",
					icon: Database,
				},
				{
					title: "Interactive Study Studio",
					titleAr: "استوديو الدراسة التفاعلي",
					desc: "Real-time generation of structured outlines, concepts mindmaps, and cursive calligraphy study notes.",
					descAr:
						"توليد فوري للمخططات التفصيلية، وخرائط المفاهيم الدلالية، وملاحظات خطية كاليغرافية تفاعلية.",
					status: "completed",
					icon: BookOpen,
				},
			],
		},
		{
			phaseTitle: "Phase 2: Security & Session Persistence",
			phaseTitleAr: "المرحلة الثانية: الأمان واستمرارية الجلسة",
			timeline: "Q3 - Q4 2026",
			timelineAr: "الربع الثالث - الرابع 2026",
			status: "in-progress",
			items: [
				{
					title: "User Authentication & JWT Verification",
					titleAr: "توثيق المستخدمين والتحقق من الهوية",
					desc: "Secure user registration and token-based sessions utilizing Supabase Auth and JWT state verification.",
					descAr:
						"تسجيل دخول آمن للمستخدمين وجلسات مبنية على التوكنات باستخدام Supabase Auth والتحقق من JWT.",
					status: "in-dev",
					icon: Lock,
				},
				{
					title: "Row Level Security (RLS) Policies",
					titleAr: "سياسات أمان صفوف الجدول (RLS)",
					desc: "Database layer isolation enabled across videos, playlists, playlist_videos, and server-only video_chunks.",
					descAr:
						"عزل كامل على مستوى قاعدة البيانات مفعل على جميع الجداول الأساسية.",
					status: "completed",
					icon: ShieldCheck,
				},
				{
					title: "Chat History Persistence",
					titleAr: "حفظ وتتبع المحادثات السابقة",
					desc: "Saving multi-agent chat sessions to the database to allow users to pause, resume, and manage historic queries.",
					descAr:
						"حفظ جلسات المحادثة بالكامل في قاعدة البيانات للسماح للمستخدمين باستئناف محادثاتهم وإدارة استفساراتهم.",
					status: "planned",
					icon: History,
				},
				{
					title: "Multi-tenant Shared Workspace Folders",
					titleAr: "مجلدات مساحات العمل المشتركة",
					desc: "Allowing users to organize ingested videos into folders and share workspaces or playlists with teammates.",
					descAr:
						"تمكين المستخدمين من تنظيم مقاطع الفيديو في مجلدات ومشاركة مساحات العمل مع زملائهم في الفريق.",
					status: "planned",
					icon: Users,
				},
			],
		},
		{
			phaseTitle: "Phase 3: Visual & Audio Intelligence",
			phaseTitleAr: "المرحلة الثالثة: الذكاء البصري والصوتي",
			timeline: "H1 2027",
			timelineAr: "النصف الأول 2027",
			status: "planned",
			items: [
				{
					title: "Multimodal Frame Sampling",
					titleAr: "تحليل ولقط إطارات الفيديو",
					desc: "Periodic frame extraction using vision models to transcribe texts from slide decks, code editors, and diagrams.",
					descAr:
						"استخراج دوري لإطارات الفيديو باستخدام نماذج الرؤية لقراءة النصوص من الشرائح، محرر الأكواد، والمخططات.",
					status: "completed",
					icon: Eye,
				},
				{
					title: "Gemini 3.1 TTS Speech Expressions",
					titleAr: "تعبيرات Gemini 3.1 الصوتية المتطورة",
					desc: "Inline voice tags support ([laughs], [whispers]) inside generated podcasts to create human-like audio conversations.",
					descAr:
						"دعم التعبيرات الصوتية المتطورة (مثل [ضحك]، [همس]) داخل البودكاست لإنشاء مناقشات طبيعية كالبشر.",
					status: "completed",
					icon: Radio,
				},
				{
					title: "Vector SVG Concept Maps Exporters",
					titleAr: "تصدير خرائط المفاهيم كملفات SVG متجهة",
					desc: "Downloading and printing high-definition interactive mindmaps as editable SVG vector assets.",
					descAr:
						"تنزيل وطباعة خرائط المفاهيم التفاعلية عالية الجودة كملفات متجهة قابلة للتعديل بصيغة SVG.",
					status: "completed",
					icon: Network,
				},
			],
		},
		{
			phaseTitle: "Phase 4: Developer Ecosystem & Scales",
			phaseTitleAr: "المرحلة الرابعة: نظام المطورين والتوسع",
			timeline: "H2 2027 - 2028",
			timelineAr: "النصف الثاني 2027 - 2028",
			status: "planned",
			items: [
				{
					title: "Public Developer APIs",
					titleAr: "واجهات برمجة التطبيقات للمطورين (APIs)",
					desc: "Secure API keys and webhooks subscription endpoints to build integrations with external learning management tools.",
					descAr:
						"مفاتيح API آمنة ونقاط استقبال ويب (webhooks) لبناء تكاملات مع أدوات إدارة التعلم الخارجية.",
					status: "planned",
					icon: Key,
				},
				{
					title: "Batch Transcript Downloads",
					titleAr: "تحميل نصوص الفيديوهات دفعة واحدة",
					desc: "Exporting semantic lecture transcripts in multiple formats including SRT, VTT, and styled Markdown reports.",
					descAr:
						"تصدير نصوص الفيديوهات الدلالية بصيغ متعددة بما في ذلك SRT و VTT وتقارير Markdown المنسقة.",
					status: "planned",
					icon: Download,
				},
				{
					title: "Enterprise Multi-modal Search Engine",
					titleAr: "محرك البحث الدلالي للمؤسسات",
					desc: "Global semantic search index crossing transcripts, notes, and visual frames across all user repositories.",
					descAr:
						"مؤشر بحث دلالي عالمي يعبر النصوص والملاحظات وإطارات الصور البصرية عبر جميع مستودعات المستخدم.",
					status: "planned",
					icon: Layers,
				},
			],
		},
	];

	return (
		<div className="relative min-h-screen w-full flex flex-col bg-background text-foreground overflow-x-hidden selection:bg-cyan-500/30 selection:text-cyan-400 font-sans transition-colors duration-300">
			{/* Blurred decorative ambient background wrapper */}
			<div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
				<div className="absolute top-[-10%] left-[-20%] w-[60vw] h-[60vw] rounded-full bg-cyan-900/10 dark:bg-cyan-900/5 blur-[150px]" />
				<div className="absolute bottom-[-10%] right-[-20%] w-[60vw] h-[60vw] rounded-full bg-violet-900/10 dark:bg-violet-900/5 blur-[150px]" />
			</div>

			{/* Center container */}
			<div className="max-w-4xl mx-auto w-full px-6 pt-10 pb-16 flex flex-col gap-10 flex-1">
				{/* Top bar back navigation & Toggles */}
				<div className="flex justify-between items-center z-10 flex-wrap gap-3">
					<div className="flex items-center gap-3">
						<Link
							href={`/${locale}`}
							className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-muted/50 backdrop-blur-md text-xs font-semibold text-muted-foreground hover:text-foreground transition duration-300"
						>
							<ArrowLeft
								className={`w-4 h-4 ${isRtl ? "rotate-180" : ""}`}
								aria-hidden="true"
							/>
							{isRtl ? "العودة لمساحة العمل" : "Back to Workspace"}
						</Link>

						<ModeToggle />

						<Link
							href={locale === "en" ? "/ar/roadmap" : "/en/roadmap"}
							className="text-xs font-semibold px-3 py-2 rounded-lg border border-border bg-muted/50 backdrop-blur-md text-muted-foreground hover:text-foreground transition"
						>
							{locale === "en" ? "العربية" : "English"}
						</Link>
					</div>

					<button
						type="button"
						onClick={() => setIsCoffeeModalOpen(true)}
						className="min-h-[40px] flex items-center gap-2 px-3.5 py-2 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 text-xs font-bold transition duration-300 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						<Coffee className="w-4 h-4" aria-hidden="true" />
						{isRtl ? "ادعمنا بكوب قهوة" : "Support Our Dev"}
					</button>
				</div>

				{/* Header Intro */}
				<div className="text-center flex flex-col items-center gap-4 mt-6 z-10">
					<div className="px-3 py-1 rounded-full bg-cyan-50 dark:bg-cyan-950/30 border border-cyan-300/30 dark:border-cyan-500/20 text-cyan-600 dark:text-cyan-400 text-[10px] font-extrabold tracking-widest uppercase flex items-center gap-1.5 animate-pulse">
						<BrainCircuit className="w-3.5 h-3.5" />
						{isRtl ? "خريطة طريق المنتج" : "PRODUCT ROADMAP 2026 - 2028"}
					</div>
					<h1 className="text-3xl lg:text-5xl font-black uppercase tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-cyan-600 via-teal-500 to-violet-600 dark:from-cyan-400 dark:via-teal-300 dark:to-violet-500 max-w-2xl leading-tight">
						{isRtl
							? "مستقبل محركات البحث للمحاضرات"
							: "The Future of Multimodal Lecture RAG"}
					</h1>
					<p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-xl leading-relaxed">
						{isRtl
							? "خطتنا الاستراتيجية لتطوير منصة TubeRAG وتحويلها إلى رفيق الدراسة المفضل للمطورين والمؤسسات الأكاديمية. ساعدنا في تحقيق ذلك!"
							: "Our strategic timeline to scale TubeRAG into the ultimate study companion for engineers, students, and workspaces. Join us on this journey!"}
					</p>
				</div>

				{/* Support Callout Banner */}
				<div className="p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40 backdrop-blur-xl flex flex-col md:flex-row items-center justify-between gap-6 z-10 shadow-xl relative overflow-hidden">
					<div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-2xl pointer-events-none" />
					<div className="flex flex-col gap-1.5 md:max-w-lg text-center md:text-start">
						<span className="text-sm font-bold text-foreground flex items-center gap-2 justify-center md:justify-start">
							<Rocket
								className="w-4 h-4 text-accent-cyan shrink-0"
								aria-hidden="true"
							/>
							{isRtl
								? "ادعم طموحنا لتسريع البناء"
								: "Accelerate Our Build Process"}
						</span>
						<span className="text-xs text-muted-foreground leading-relaxed font-medium">
							{isRtl
								? "نحن نؤمن بالوصول المفتوح والتكنولوجيا اللاسيرفرية. دعمك السخي يغطي تكاليف الاستضافة واستدعاء نماذج الذكاء الاصطناعي ويسرع إصدار الميزات القادمة."
								: "We believe in open learning tools and high-fidelity tech. Your contributions fund backend operations, API calls, and directly fast-tracks upcoming features."}
						</span>
					</div>
					<button
						type="button"
						onClick={() => setIsCoffeeModalOpen(true)}
						className="min-h-[44px] px-5 py-3 rounded-lg bg-accent-cyan hover:bg-cyan-400 text-zinc-950 text-xs font-bold transition duration-300 flex items-center gap-2 shadow-sm shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						<Coffee className="w-4 h-4" aria-hidden="true" />
						{isRtl ? "دعم وتبرع للمطورين" : "Support Development"}
					</button>
				</div>

				{/* Timeline Phases Grid */}
				<div className="flex flex-col gap-12 mt-4 relative">
					{/* Central line connection */}
					<div
						className={`absolute top-10 bottom-10 w-0.5 bg-zinc-200 dark:bg-zinc-800 hidden md:block ${isRtl ? "right-[calc(50%-1px)]" : "left-[calc(50%-1px)]"}`}
					/>

					{phases.map((phase, idx) => {
						const isEven = idx % 2 === 0;
						const statusColor =
							phase.status === "completed"
								? "bg-emerald-500/10 dark:bg-emerald-950/30 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
								: phase.status === "in-progress"
									? "bg-cyan-500/10 dark:bg-cyan-950/30 border-cyan-500/20 text-cyan-600 dark:text-cyan-400"
									: "bg-muted border-border text-muted-foreground";

						const statusText =
							phase.status === "completed"
								? isRtl
									? "مكتمل"
									: "Shipped"
								: phase.status === "in-progress"
									? isRtl
										? "قيد التطوير"
										: "Active Build"
									: isRtl
										? "مخطط له"
										: "Planned";

						return (
							<div
								key={phase.timeline}
								className={`flex flex-col md:flex-row gap-8 relative items-stretch ${
									isRtl
										? isEven
											? "md:flex-row-reverse"
											: ""
										: isEven
											? "md:flex-row"
											: "md:flex-row-reverse"
								}`}
							>
								{/* Left/Right content card */}
								<div className="flex-1 flex flex-col">
									<div className="p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 backdrop-blur-md hover:border-zinc-300 dark:hover:border-zinc-700/60 transition duration-300 flex flex-col gap-4 shadow-xl">
										{/* Phase Timeline and Status */}
										<div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/80 pb-3 shrink-0">
											<div className="flex flex-col gap-0.5">
												<span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono uppercase tracking-widest">
													{isRtl ? phase.timelineAr : phase.timeline}
												</span>
												<h2 className="text-sm font-bold uppercase tracking-wide text-foreground">
													{isRtl ? phase.phaseTitleAr : phase.phaseTitle}
												</h2>
											</div>
											<Badge
												variant="outline"
												className={`px-2 py-0.5 rounded-full border text-xs font-semibold uppercase tracking-wider ${statusColor}`}
											>
												{statusText}
											</Badge>
										</div>

										{/* Items list */}
										<div className="flex flex-col gap-4">
											{phase.items.map((item) => {
												const ItemIcon = item.icon;
												const itemStatusText =
													item.status === "completed"
														? isRtl
															? "تم الشحن"
															: "Shipped"
														: item.status === "in-dev"
															? isRtl
																? "قيد العمل"
																: "In Dev"
															: isRtl
																? "مجدول"
																: "Scheduled";

												const itemStatusColor =
													item.status === "completed"
														? "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 dark:bg-emerald-950/20"
														: item.status === "in-dev"
															? "text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 dark:bg-cyan-950/20 animate-pulse"
															: "text-muted-foreground bg-muted border border-border";

												return (
													<div
														key={item.title}
														className="flex items-start gap-3"
													>
														<div className="p-2 rounded-lg bg-muted text-accent-cyan border border-border shrink-0">
															<ItemIcon
																className="w-4 h-4"
																aria-hidden="true"
															/>
														</div>
														<div className="flex-1 flex flex-col gap-0.5">
															<div className="flex items-center gap-2 flex-wrap">
																<h3 className="text-xs font-bold text-foreground">
																	{isRtl ? item.titleAr : item.title}
																</h3>
																<Badge
																	variant="outline"
																	className={`px-1.5 py-0.5 rounded-full text-xs font-semibold ${itemStatusColor}`}
																>
																	{itemStatusText}
																</Badge>
															</div>
															<p className="text-xs text-muted-foreground leading-normal">
																{isRtl ? item.descAr : item.desc}
															</p>
														</div>
													</div>
												);
											})}
										</div>
									</div>
								</div>

								{/* Timeline node dot indicator */}
								<div className="absolute top-6 left-1/2 -translate-x-1/2 z-10 w-4 h-4 rounded-full border-2 border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#030303] hidden md:flex items-center justify-center">
									<div
										className={`w-1.5 h-1.5 rounded-full ${phase.status === "completed" ? "bg-emerald-500" : phase.status === "in-progress" ? "bg-cyan-500" : "bg-zinc-700"}`}
									/>
								</div>

								{/* Empty symmetric spacing element */}
								<div className="flex-1 hidden md:block" />
							</div>
						);
					})}
				</div>
			</div>

			<Footer locale={locale} />

			{/* Coffee Modal popup */}
			<Dialog open={isCoffeeModalOpen} onOpenChange={setIsCoffeeModalOpen}>
				<DialogContent
					showCloseButton={false}
					className="bg-popover border border-border rounded-2xl max-w-sm w-full p-6 shadow-2xl relative"
				>
					<button
						type="button"
						onClick={() => setIsCoffeeModalOpen(false)}
						aria-label="Close support dialog"
						className="absolute top-4 end-4 p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
					>
						<X className="w-4 h-4" aria-hidden="true" />
					</button>
					<div className="flex flex-col items-center text-center space-y-3">
						<div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shadow-inner">
							<Coffee className="w-6 h-6 text-accent-cyan" aria-hidden="true" />
						</div>
						<DialogTitle className="text-lg font-bold text-foreground">
							{isRtl ? "دعم عملنا" : "Support our work"}
						</DialogTitle>
						<DialogDescription className="text-xs text-muted-foreground leading-relaxed">
							{isRtl
								? "نشكرك على رغبتك في دعم مساعد TubeRAG! دعمك يساعد في تسريع المرحلة التالية من خريطة الطريق الخاصة بنا."
								: "Thank you for wanting to support TubeRAG! Your support helps power the next phase of our strategic roadmap."}
						</DialogDescription>
						<a
							href={coffeeUrl}
							target="_blank"
							rel="noopener noreferrer"
							className="w-full min-h-[44px] mt-2 py-2 bg-accent-cyan hover:bg-cyan-400 text-zinc-950 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
						>
							<Coffee className="w-3.5 h-3.5" aria-hidden="true" />
							{isRtl ? "دعم المساهمين" : "Support Gabcares"}
						</a>
						<button
							type="button"
							onClick={() => setIsCoffeeModalOpen(false)}
							className="w-full min-h-[44px] py-2 bg-muted hover:bg-muted/80 text-foreground text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
						>
							{isRtl ? "حسناً، شكراً!" : "Got it, thanks!"}
						</button>
					</div>
				</DialogContent>
			</Dialog>
		</div>
	);
}
