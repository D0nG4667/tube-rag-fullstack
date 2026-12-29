import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Window } from "happy-dom";
import ts from "typescript";

const frontendRoot = path.resolve(import.meta.dirname, "..");
const srcRoot = path.join(frontendRoot, "src");

const domWindow = new Window({
	url: "http://localhost:3000",
	width: 1280,
	height: 800,
});

// Expose real Node Web Crypto & base64 helpers on the DOM window
if (globalThis.crypto) {
	Object.defineProperty(domWindow, "crypto", {
		value: globalThis.crypto,
		configurable: true,
	});
}
if (!domWindow.btoa && globalThis.btoa) {
	domWindow.btoa = globalThis.btoa.bind(globalThis);
}
if (!domWindow.atob && globalThis.atob) {
	domWindow.atob = globalThis.atob.bind(globalThis);
}

const globalsToMirror = [
	"window",
	"document",
	"navigator",
	"HTMLElement",
	"SVGElement",
	"Element",
	"Node",
	"Text",
	"DocumentFragment",
	"Event",
	"MouseEvent",
	"KeyboardEvent",
	"CustomEvent",
	"DOMParser",
	"MutationObserver",
	"getComputedStyle",
	"requestAnimationFrame",
	"cancelAnimationFrame",
	"HTMLInputElement",
	"HTMLTextAreaElement",
	"HTMLButtonElement",
	"HTMLAnchorElement",
	"Range",
	"Selection",
	"localStorage",
	"sessionStorage",
];

for (const key of globalsToMirror) {
	if (key in domWindow) {
		Object.defineProperty(globalThis, key, {
			value: domWindow[key],
			configurable: true,
			writable: true,
		});
	}
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.__happyDomWindow = domWindow;

const CANDIDATE_EXTENSIONS = [
	".tsx",
	".ts",
	".mts",
	".mjs",
	".js",
	"/index.tsx",
	"/index.ts",
	"/index.js",
];

function resolveWithExtensions(basePath) {
	if (fs.existsSync(basePath) && fs.statSync(basePath).isFile()) {
		return pathToFileURL(basePath).href;
	}
	for (const ext of CANDIDATE_EXTENSIONS) {
		const candidate = basePath + ext;
		if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
			return pathToFileURL(candidate).href;
		}
	}
	return null;
}

module.registerHooks({
	resolve(specifier, context, nextResolve) {
		if (specifier.startsWith("@/")) {
			const target = path.join(srcRoot, specifier.slice(2));
			const resolved = resolveWithExtensions(target);
			if (resolved) {
				return { url: resolved, shortCircuit: true };
			}
		}

		if (
			(specifier.startsWith("./") || specifier.startsWith("../")) &&
			context.parentURL?.startsWith("file:") &&
			!context.parentURL.includes("/node_modules/")
		) {
			const parentDir = path.dirname(fileURLToPath(context.parentURL));
			const target = path.resolve(parentDir, specifier);
			const resolved = resolveWithExtensions(target);
			if (resolved) {
				return { url: resolved, shortCircuit: true };
			}
		}

		return nextResolve(specifier, context);
	},

	load(url, context, nextLoad) {
		if (
			url.startsWith("file:") &&
			!url.includes("/node_modules/") &&
			(url.endsWith(".ts") || url.endsWith(".tsx"))
		) {
			const filePath = fileURLToPath(url);
			const source = fs.readFileSync(filePath, "utf8");
			const transpiled = ts.transpileModule(source, {
				fileName: filePath,
				compilerOptions: {
					module: ts.ModuleKind.ESNext,
					target: ts.ScriptTarget.ES2022,
					jsx: ts.JsxEmit.ReactJSX,
					esModuleInterop: true,
					verbatimModuleSyntax: false,
				},
			});
			return {
				format: "module",
				source: transpiled.outputText,
				shortCircuit: true,
			};
		}

		return nextLoad(url, context);
	},
});
