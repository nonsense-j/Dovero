#!/usr/bin/env node
/**
 * Build the headless CLI (`agentero-cli` cargo bin), package it beside the
 * matching platform PDFium shared library, and emit the archive + `.sha256`
 * expected by `src-tauri/src/features/agent/install/download.rs`.
 *
 * Asset naming matches `docs/test/release.md` and `download.rs`:
 *   agentero-cli-<version>-<rust-host>.{zip|tar.gz}
 *   agentero-cli-<version>-<rust-host>.{zip|tar.gz}.sha256
 *
 * Inside the archive:
 *   Windows: agentero.exe + pdfium.dll
 *   macOS:   agentero + libpdfium.dylib
 *   Linux:   agentero + libpdfium.so
 *
 * Usage:
 *   RELEASE_TAG=v0.1.0 node scripts/package-cli-release.mjs
 *   node scripts/package-cli-release.mjs --version 0.1.0 --out-dir dist-cli
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const MIN_CLI_BYTES = 1024;
const MIN_PDFIUM_BYTES = 1024 * 1024;

export function normalizeVersion(raw) {
	return String(raw ?? "")
		.trim()
		.replace(/^v/, "");
}

export function readCliCargoVersion(
	cargoTomlPath = path.join(root, "cli", "Cargo.toml"),
) {
	const text = fs.readFileSync(cargoTomlPath, "utf8");
	const match = text.match(/^version\s*=\s*"([^"]+)"/m);
	if (!match) {
		throw new Error(`could not read version from ${cargoTomlPath}`);
	}
	return normalizeVersion(match[1]);
}

export function resolveCliArchiveSpec(version, triple) {
	const ver = normalizeVersion(version);
	if (!ver || !/^[0-9A-Za-z._+-]+$/.test(ver)) {
		throw new Error(`invalid CLI release version: ${JSON.stringify(version)}`);
	}
	const host = String(triple ?? "").trim();
	if (!host) {
		throw new Error("could not determine Rust host triple");
	}
	const isWin = host.includes("windows");
	const isMac = host.includes("apple-darwin");
	const cargoBinName = isWin ? "agentero-cli.exe" : "agentero-cli";
	const archiveInnerName = isWin ? "agentero.exe" : "agentero";
	const pdfiumName = isWin
		? "pdfium.dll"
		: isMac
			? "libpdfium.dylib"
			: "libpdfium.so";
	const archiveExt = isWin ? "zip" : "tar.gz";
	const stageName = `agentero-cli-${ver}-${host}`;
	const archiveName = `${stageName}.${archiveExt}`;
	const sha256Name = `${archiveName}.sha256`;

	return {
		version: ver,
		triple: host,
		isWin,
		isMac,
		cargoBinName,
		archiveInnerName,
		pdfiumName,
		archiveExt,
		stageName,
		archiveName,
		sha256Name,
	};
}

export function formatSha256Line(digest, archiveName) {
	return `${digest.toLowerCase()}  ${archiveName}\n`;
}

function detectHostTriple() {
	if (process.env.TAURI_ENV_TARGET_TRIPLE) {
		return process.env.TAURI_ENV_TARGET_TRIPLE.trim();
	}
	const out = execFileSync("rustc", ["-vV"], { encoding: "utf8" });
	const line = out.split(/\r?\n/).find((entry) => entry.startsWith("host:"));
	if (!line) {
		throw new Error("could not parse host triple from `rustc -vV`");
	}
	return line.slice("host:".length).trim();
}

function parseArgs(argv) {
	let version = process.env.RELEASE_TAG || "";
	let outDir = process.env.CLI_DIST_DIR || path.join(root, "dist-cli");
	let skipBuild = false;

	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (arg === "--version") {
			version = argv[++i] ?? "";
		} else if (arg === "--out-dir") {
			outDir = path.resolve(argv[++i] ?? "");
		} else if (arg === "--skip-build") {
			skipBuild = true;
		} else {
			throw new Error(`unknown argument: ${arg}`);
		}
	}

	if (!version) {
		version = readCliCargoVersion();
	}
	return { version, outDir, skipBuild };
}

function ensureStagedPdfium(pdfiumName) {
	const pdfiumPath = path.join(root, "src-tauri", "pdfium", pdfiumName);
	if (
		!fs.existsSync(pdfiumPath) ||
		fs.statSync(pdfiumPath).size < MIN_PDFIUM_BYTES
	) {
		console.log(
			`[package-cli] staging ${pdfiumName} via scripts/prepare-pdfium.mjs`,
		);
		execFileSync(
			process.execPath,
			[path.join(root, "scripts", "prepare-pdfium.mjs")],
			{ cwd: root, stdio: "inherit" },
		);
	}
	if (
		!fs.existsSync(pdfiumPath) ||
		fs.statSync(pdfiumPath).size < MIN_PDFIUM_BYTES
	) {
		throw new Error(`refusing to package CLI without valid ${pdfiumPath}`);
	}
	return pdfiumPath;
}

function psSingleQuote(value) {
	return `'${value.replaceAll("'", "''")}'`;
}

function main() {
	const { version, outDir, skipBuild } = parseArgs(process.argv.slice(2));
	const triple = detectHostTriple();
	const spec = resolveCliArchiveSpec(version, triple);

	const pdfiumSrc = ensureStagedPdfium(spec.pdfiumName);

	if (!skipBuild) {
		console.log("[package-cli] cargo build -p agentero-cli --release");
		execFileSync("cargo", ["build", "-p", "agentero-cli", "--release"], {
			cwd: root,
			stdio: "inherit",
		});
	}

	const binarySrc = path.join(root, "target", "release", spec.cargoBinName);
	if (!fs.existsSync(binarySrc)) {
		throw new Error(`missing compiled CLI binary: ${binarySrc}`);
	}
	const binarySize = fs.statSync(binarySrc).size;
	if (binarySize < MIN_CLI_BYTES) {
		throw new Error(
			`compiled CLI binary is too small (${binarySize} bytes): ${binarySrc}`,
		);
	}

	const versionLine = execFileSync(binarySrc, ["--version"], {
		encoding: "utf8",
	}).trim();
	console.log(`[package-cli] built binary reports: ${versionLine}`);
	const reportedVersion = versionLine.split(/\s+/).at(-1);
	if (reportedVersion && normalizeVersion(reportedVersion) !== spec.version) {
		console.warn(
			`[package-cli] warning: binary reports ${reportedVersion} while packaging ${spec.version}`,
		);
	}

	fs.rmSync(outDir, { recursive: true, force: true });
	fs.mkdirSync(outDir, { recursive: true });

	const archivePath = path.join(outDir, spec.archiveName);
	const sha256Path = path.join(outDir, spec.sha256Name);
	const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), "dovero-cli-stage-"));

	try {
		const stagedBin = path.join(stageDir, spec.archiveInnerName);
		const stagedPdfium = path.join(stageDir, spec.pdfiumName);
		fs.copyFileSync(binarySrc, stagedBin);
		fs.copyFileSync(pdfiumSrc, stagedPdfium);
		if (!spec.isWin) {
			fs.chmodSync(stagedBin, 0o755);
		}

		if (spec.isWin) {
			execFileSync(
				"powershell.exe",
				[
					"-NoProfile",
					"-Command",
					`Compress-Archive -Path ${psSingleQuote(stagedBin)},${psSingleQuote(stagedPdfium)} -DestinationPath ${psSingleQuote(archivePath)} -Force`,
				],
				{ stdio: "inherit" },
			);
		} else {
			execFileSync(
				"tar",
				[
					"-C",
					stageDir,
					"-czf",
					archivePath,
					spec.archiveInnerName,
					spec.pdfiumName,
				],
				{ stdio: "inherit" },
			);
		}
	} finally {
		fs.rmSync(stageDir, { recursive: true, force: true });
	}

	const archiveBytes = fs.readFileSync(archivePath);
	const digest = createHash("sha256").update(archiveBytes).digest("hex");
	fs.writeFileSync(sha256Path, formatSha256Line(digest, spec.archiveName));

	console.log(
		`[package-cli] archive: ${archivePath} (${archiveBytes.length} bytes)`,
	);
	console.log(`[package-cli] sha256:  ${sha256Path} (${digest})`);
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
	main();
}
