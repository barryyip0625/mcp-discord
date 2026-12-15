import { constants, type BigIntStats } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { isAbsolute, relative, sep } from "node:path";

/** Official Discord CDN hosts used by attachment URLs from discord_read_messages. */
export const DISCORD_OFFICIAL_ATTACHMENT_HOSTS = [
  "cdn.discordapp.com",
  "media.discordapp.net",
] as const;

/** Default soft cap for base64 attachments (MiB). Override with DISCORD_ATTACHMENT_MAX_MB. */
export const DEFAULT_ATTACHMENT_MAX_MB = 25;

/** Default soft cap in bytes (Discord upload limit is typically ≤ 25 MiB). */
export const MAX_ATTACHMENT_BYTES = DEFAULT_ATTACHMENT_MAX_MB * 1024 * 1024;

function parseHostList(raw: string | undefined): string[] {
  if (!raw?.trim()) {
    return [];
  }
  return raw.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
}

function includeDiscordCdn(env: NodeJS.ProcessEnv): boolean {
  const raw = env.DISCORD_ATTACHMENT_INCLUDE_DISCORD_CDN?.trim().toLowerCase();
  if (raw === undefined || raw === "") {
    return true;
  }
  return raw !== "0" && raw !== "false" && raw !== "no";
}

/**
 * Resolve the attachment URL host allowlist.
 *
 * - Official Discord CDNs are included by default (`cdn.discordapp.com`, `media.discordapp.net`).
 *   Set `DISCORD_ATTACHMENT_INCLUDE_DISCORD_CDN=false` to disable them.
 * - `DISCORD_ATTACHMENT_ALLOWED_HOSTS`: comma-separated **custom** hosts to allow in addition,
 *   or `*` to allow any https host.
 */
export function resolveAllowedAttachmentHosts(
  env: NodeJS.ProcessEnv = process.env
): string[] | "*" {
  const customRaw = env.DISCORD_ATTACHMENT_ALLOWED_HOSTS?.trim();
  if (customRaw === "*") {
    return "*";
  }

  const hosts = new Set<string>();
  if (includeDiscordCdn(env)) {
    for (const host of DISCORD_OFFICIAL_ATTACHMENT_HOSTS) {
      hosts.add(host);
    }
  }
  for (const host of parseHostList(customRaw)) {
    hosts.add(host);
  }
  return [...hosts];
}

/**
 * Resolve max decoded attachment size in bytes.
 * `DISCORD_ATTACHMENT_MAX_MB`: positive integer MiB (default 25). `0` disables the cap.
 */
export function resolveMaxAttachmentBytes(
  env: NodeJS.ProcessEnv = process.env
): number | null {
  const raw = env.DISCORD_ATTACHMENT_MAX_MB?.trim();
  if (raw === undefined || raw === "") {
    return MAX_ATTACHMENT_BYTES;
  }
  if (!/^\d+$/.test(raw)) {
    throw new Error(
      `Invalid DISCORD_ATTACHMENT_MAX_MB: ${raw}. Use a non-negative integer (MiB), or 0 to disable`
    );
  }
  const mb = Number(raw);
  if (mb === 0) {
    return null;
  }
  return mb * 1024 * 1024;
}

export function assertAttachmentUrlAllowed(
  url: string,
  env: NodeJS.ProcessEnv = process.env
): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Invalid attachment URL: ${url}`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Attachment URL must use https");
  }
  const allowed = resolveAllowedAttachmentHosts(env);
  if (allowed === "*") {
    return;
  }
  const host = parsed.hostname.toLowerCase();
  if (!allowed.includes(host)) {
    throw new Error(
      `Attachment URL host not allowed: ${host}. Allowed: ${allowed.join(", ") || "(none)"}. ` +
        `Add hosts with DISCORD_ATTACHMENT_ALLOWED_HOSTS, or set it to * for any https host`
    );
  }
}

/** Decode base64 attachment data with a size guard (see DISCORD_ATTACHMENT_MAX_MB). */
export function decodeAttachmentData(
  data: string,
  env: NodeJS.ProcessEnv = process.env
): Buffer {
  const maxBytes = resolveMaxAttachmentBytes(env);
  if (maxBytes !== null) {
    // Reject obviously oversized base64 before allocating the full buffer.
    // Base64 expands ~4/3; require encoded length to fit under the cap with padding slack.
    const maxEncoded = Math.ceil(maxBytes / 3) * 4 + 8;
    if (data.length > maxEncoded) {
      throw new Error(
        `Attachment data exceeds maximum size of ${maxBytes} bytes (DISCORD_ATTACHMENT_MAX_MB)`
      );
    }
  }
  const buf = Buffer.from(data, "base64");
  if (maxBytes !== null && buf.length > maxBytes) {
    throw new Error(
      `Attachment data exceeds maximum size of ${maxBytes} bytes (DISCORD_ATTACHMENT_MAX_MB)`
    );
  }
  return buf;
}

/**
 * Directories `path` attachments may be read from.
 * `DISCORD_ATTACHMENT_ALLOWED_DIRS`: comma-separated absolute directories. Empty (default) disables `path`.
 */
export function resolveAllowedAttachmentDirs(
  env: NodeJS.ProcessEnv = process.env
): string[] {
  const dirs = (env.DISCORD_ATTACHMENT_ALLOWED_DIRS ?? "").split(",").map((d) => d.trim()).filter(Boolean);
  for (const dir of dirs) {
    if (!isAbsolute(dir)) {
      throw new Error(`Invalid DISCORD_ATTACHMENT_ALLOWED_DIRS entry: ${dir}. Use absolute paths`);
    }
  }
  return dirs;
}

function isInside(dir: string, file: string): boolean {
  const rel = relative(dir, file);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/** Refuse a symlink, and do not wait for a writer on a named pipe. Windows defines neither flag. */
const ATTACHMENT_OPEN_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

/** Whether a resolved path still leads, without any symlink, to the file that was opened. */
async function stillLeadsTo(file: string, opened: BigIntStats): Promise<boolean> {
  const resolved = await realpath(file).catch(() => null);
  const current = await lstat(file, { bigint: true }).catch(() => null);
  if (resolved !== file || current === null || current.ino !== opened.ino) {
    return false;
  }
  // Windows reports dev as 0 for a path but not for an open file.
  return process.platform === "win32" || current.dev === opened.dev;
}

/**
 * Read a local attachment, only from DISCORD_ATTACHMENT_ALLOWED_DIRS.
 * Both sides are resolved first, so neither `..` nor a symlink can leave an allowed directory.
 * The file is opened once, then checked again and read through that handle, in case it was replaced meanwhile.
 */
export async function readAttachmentFile(
  path: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Buffer> {
  const allowed = resolveAllowedAttachmentDirs(env);
  if (allowed.length === 0) {
    throw new Error("Local path attachments are disabled. Set DISCORD_ATTACHMENT_ALLOWED_DIRS to enable them");
  }

  // Same error for every case, so the tool cannot be used to probe which files exist.
  const notAllowed = () => new Error(
    `Attachment path not found or not allowed: ${path}. ` +
      `Allowed directories (DISCORD_ATTACHMENT_ALLOWED_DIRS): ${allowed.join(", ")}`
  );

  const file = await realpath(path).catch(() => null);
  const dirs = await Promise.all(allowed.map((d) => realpath(d).catch(() => null)));
  if (file === null || !dirs.some((d) => d !== null && isInside(d, file))) {
    throw notAllowed();
  }

  const handle = await open(file, ATTACHMENT_OPEN_FLAGS).catch(() => null);
  if (handle === null) {
    throw notAllowed();
  }
  try {
    const info = await handle.stat({ bigint: true });
    if (!(await stillLeadsTo(file, info))) {
      throw notAllowed();
    }
    if (!info.isFile()) {
      throw new Error(`Attachment path is not a regular file: ${path}`);
    }
    const maxBytes = resolveMaxAttachmentBytes(env);
    if (maxBytes !== null && info.size > maxBytes) {
      throw new Error(
        `Attachment file exceeds maximum size of ${maxBytes} bytes (DISCORD_ATTACHMENT_MAX_MB)`
      );
    }
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}
