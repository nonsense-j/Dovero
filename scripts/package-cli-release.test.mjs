import assert from "node:assert/strict";
import { test } from "node:test";
import {
	formatSha256Line,
	normalizeVersion,
	resolveCliArchiveSpec,
} from "./package-cli-release.mjs";

test("normalizes leading v from release tag", () => {
	assert.equal(normalizeVersion("v0.1.0"), "0.1.0");
	assert.equal(normalizeVersion("0.1.0"), "0.1.0");
});

test("resolves Windows archive spec matching download.rs", () => {
	const spec = resolveCliArchiveSpec("v0.1.0", "x86_64-pc-windows-msvc");
	assert.equal(
		spec.archiveName,
		"agentero-cli-0.1.0-x86_64-pc-windows-msvc.zip",
	);
	assert.equal(
		spec.sha256Name,
		"agentero-cli-0.1.0-x86_64-pc-windows-msvc.zip.sha256",
	);
	assert.equal(spec.cargoBinName, "agentero-cli.exe");
	assert.equal(spec.archiveInnerName, "agentero.exe");
	assert.equal(spec.pdfiumName, "pdfium.dll");
	assert.equal(spec.isWin, true);
});

test("resolves macOS and Linux archive specs matching download.rs", () => {
	const macArm = resolveCliArchiveSpec("v0.1.0", "aarch64-apple-darwin");
	assert.equal(
		macArm.archiveName,
		"agentero-cli-0.1.0-aarch64-apple-darwin.tar.gz",
	);
	assert.equal(macArm.archiveInnerName, "agentero");
	assert.equal(macArm.pdfiumName, "libpdfium.dylib");

	const macX64 = resolveCliArchiveSpec("0.1.0", "x86_64-apple-darwin");
	assert.equal(
		macX64.archiveName,
		"agentero-cli-0.1.0-x86_64-apple-darwin.tar.gz",
	);
	assert.equal(macX64.pdfiumName, "libpdfium.dylib");

	const linuxX64 = resolveCliArchiveSpec("v0.1.0", "x86_64-unknown-linux-gnu");
	assert.equal(
		linuxX64.archiveName,
		"agentero-cli-0.1.0-x86_64-unknown-linux-gnu.tar.gz",
	);
	assert.equal(linuxX64.pdfiumName, "libpdfium.so");

	const linuxArm = resolveCliArchiveSpec("v0.1.0", "aarch64-unknown-linux-gnu");
	assert.equal(
		linuxArm.archiveName,
		"agentero-cli-0.1.0-aarch64-unknown-linux-gnu.tar.gz",
	);
	assert.equal(linuxArm.pdfiumName, "libpdfium.so");
});

test("formats sha256sum line compatible with parse_sha256_file", () => {
	assert.equal(
		formatSha256Line("ABCDEF", "agentero-cli-0.1.0-x86_64-pc-windows-msvc.zip"),
		"abcdef  agentero-cli-0.1.0-x86_64-pc-windows-msvc.zip\n",
	);
});
