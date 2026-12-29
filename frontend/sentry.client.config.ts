import * as Sentry from "@sentry/nextjs";

const SENSITIVE_HEADERS = new Set([
	"x-gemini-api-key",
	"authorization",
	"cookie",
	"set-cookie",
]);

function scrubSensitiveEvent(
	event: Sentry.ErrorEvent,
): Sentry.ErrorEvent | null {
	const headers = event.request?.headers;
	if (headers) {
		for (const key of Object.keys(headers)) {
			if (SENSITIVE_HEADERS.has(key.toLowerCase())) {
				headers[key] = "[Filtered]";
			}
		}
	}
	return event;
}

Sentry.init({
	dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
	tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 0.0,
	replaysSessionSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 0.0,
	replaysOnErrorSampleRate: process.env.NODE_ENV === "production" ? 1.0 : 0.0,
	beforeSend: scrubSensitiveEvent,
	integrations: [
		Sentry.replayIntegration({
			maskAllText: true,
			blockAllMedia: true,
		}),
	],
});
