import fs from "node:fs";
import path from "node:path";
import { run } from "node:test";
import { spec } from "node:test/reporters";

const srcRoot = path.resolve(import.meta.dirname, "..", "src");

function findTestFiles(dir) {
	const results = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...findTestFiles(fullPath));
		} else if (
			entry.isFile() &&
			(entry.name.endsWith(".test.ts") || entry.name.endsWith(".test.tsx"))
		) {
			results.push(fullPath);
		}
	}
	return results.sort();
}

const files = findTestFiles(srcRoot);
if (files.length === 0) {
	console.error("No test files found under src/");
	process.exit(1);
}

let hasFailure = false;
const stream = run({ files, concurrency: false, isolation: "none" });
stream.on("test:fail", () => {
	hasFailure = true;
});
stream.compose(spec).pipe(process.stdout);

stream.on("end", async () => {
	await globalThis.__happyDomWindow?.happyDOM?.close?.();
	if (hasFailure) {
		process.exitCode = 1;
	}
});
