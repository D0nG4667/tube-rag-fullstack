import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const frontendRoot = path.resolve(import.meta.dirname, "..");
const srcRoot = path.join(frontendRoot, "src");
const registerUrl = pathToFileURL(
	path.join(frontendRoot, "scripts", "test-register.mjs"),
).href;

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

const nodeMajor = Number(process.versions.node.split(".")[0]);
const isolationFlag =
	nodeMajor >= 23
		? "--test-isolation=none"
		: "--experimental-test-isolation=none";

const result = spawnSync(
	process.execPath,
	[
		"--import",
		registerUrl,
		"--test",
		isolationFlag,
		"--test-reporter=spec",
		...files,
	],
	{ stdio: "inherit" },
);

process.exit(result.status ?? 1);
