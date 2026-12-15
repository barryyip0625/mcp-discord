import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, open, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assertAttachmentUrlAllowed,
  decodeAttachmentData,
  DISCORD_OFFICIAL_ATTACHMENT_HOSTS,
  MAX_ATTACHMENT_BYTES,
  readAttachmentFile,
  resolveAllowedAttachmentDirs,
  resolveAllowedAttachmentHosts,
  resolveMaxAttachmentBytes,
} from './attachment-security.js';

jest.mock('node:fs/promises', () => {
  const actual = jest.requireActual('node:fs/promises');
  return { ...actual, open: jest.fn(actual.open), realpath: jest.fn(actual.realpath) };
});

/** Runs `change` right after the next call of `fn`, where a concurrent writer could step in. */
function rightAfter(fn: unknown, change: () => Promise<void>): void {
  const mock = fn as jest.Mock;
  const actual = mock.getMockImplementation()!;
  mock.mockImplementationOnce(async (...args) => {
    const result = await actual(...args);
    await change();
    return result;
  });
}

describe('attachment-security', () => {
  it('includes official Discord CDN hosts by default', () => {
    expect(resolveAllowedAttachmentHosts({})).toEqual([...DISCORD_OFFICIAL_ATTACHMENT_HOSTS]);
  });

  it('merges custom hosts with official Discord CDNs', () => {
    expect(resolveAllowedAttachmentHosts({
      DISCORD_ATTACHMENT_ALLOWED_HOSTS: 'images.example.com, CDN.Example.ORG',
    })).toEqual([
      'cdn.discordapp.com',
      'media.discordapp.net',
      'images.example.com',
      'cdn.example.org',
    ]);
  });

  it('supports * to allow any https host', () => {
    expect(resolveAllowedAttachmentHosts({ DISCORD_ATTACHMENT_ALLOWED_HOSTS: '*' })).toBe('*');
  });

  it('can disable official Discord CDNs', () => {
    expect(resolveAllowedAttachmentHosts({
      DISCORD_ATTACHMENT_INCLUDE_DISCORD_CDN: 'false',
      DISCORD_ATTACHMENT_ALLOWED_HOSTS: 'images.example.com',
    })).toEqual(['images.example.com']);

    expect(resolveAllowedAttachmentHosts({
      DISCORD_ATTACHMENT_INCLUDE_DISCORD_CDN: '0',
    })).toEqual([]);
  });

  it('allows Discord CDN URLs and rejects others by default', () => {
    expect(() => assertAttachmentUrlAllowed(
      'https://cdn.discordapp.com/attachments/1/2/a.png',
      {}
    )).not.toThrow();
    expect(() => assertAttachmentUrlAllowed(
      'https://evil.example/secret',
      {}
    )).toThrow(/not allowed/);
  });

  it('allows custom hosts from DISCORD_ATTACHMENT_ALLOWED_HOSTS', () => {
    expect(() => assertAttachmentUrlAllowed(
      'https://images.example.com/a.png',
      { DISCORD_ATTACHMENT_ALLOWED_HOSTS: 'images.example.com' }
    )).not.toThrow();
  });

  it('defaults max attachment size to 25 MiB', () => {
    expect(resolveMaxAttachmentBytes({})).toBe(MAX_ATTACHMENT_BYTES);
    expect(resolveMaxAttachmentBytes({ DISCORD_ATTACHMENT_MAX_MB: '10' })).toBe(10 * 1024 * 1024);
    expect(resolveMaxAttachmentBytes({ DISCORD_ATTACHMENT_MAX_MB: '0' })).toBeNull();
    expect(() => resolveMaxAttachmentBytes({ DISCORD_ATTACHMENT_MAX_MB: 'nope' })).toThrow(/Invalid/);
  });

  it('rejects oversized base64 payloads using the configured cap', () => {
    const huge = 'A'.repeat(Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4 + 9);
    expect(() => decodeAttachmentData(huge, {})).toThrow(/maximum size/);
    expect(decodeAttachmentData(Buffer.from('ok').toString('base64'), {}).toString()).toBe('ok');

    const over1MiB = Buffer.alloc(1024 * 1024 + 1).toString('base64');
    expect(() => decodeAttachmentData(over1MiB, { DISCORD_ATTACHMENT_MAX_MB: '1' })).toThrow(/maximum size/);
    expect(() => decodeAttachmentData(over1MiB, { DISCORD_ATTACHMENT_MAX_MB: '0' })).not.toThrow();
  });

  describe('readAttachmentFile', () => {
    let root: string;
    let allowed: string;
    let env: NodeJS.ProcessEnv;

    beforeEach(async () => {
      root = await mkdtemp(join(tmpdir(), 'mcp-discord-'));
      allowed = join(root, 'shots');
      env = { DISCORD_ATTACHMENT_ALLOWED_DIRS: allowed };
      await mkdir(join(allowed, 'nested'), { recursive: true });
      await mkdir(join(root, 'shots-private'));
      await writeFile(join(allowed, 'nested', 'a.png'), 'png-bytes');
      await writeFile(join(root, 'secret.txt'), 'secret');
      await writeFile(join(root, 'shots-private', 'b.png'), 'secret');
    });

    afterEach(() => rm(root, { recursive: true, force: true }));

    it('is disabled by default', async () => {
      await expect(readAttachmentFile(join(allowed, 'nested', 'a.png'), {})).rejects.toThrow(/disabled/);
    });

    it('reads a file inside an allowed directory, subdirectories included', async () => {
      expect((await readAttachmentFile(join(allowed, 'nested', 'a.png'), env)).toString()).toBe('png-bytes');
    });

    it('accepts an allowed directory that is itself a symlink, and skips a missing one', async () => {
      await symlink(allowed, join(root, 'link'));
      const viaLink = { DISCORD_ATTACHMENT_ALLOWED_DIRS: `${join(root, 'missing')}, ${join(root, 'link')}` };
      expect((await readAttachmentFile(join(root, 'link', 'nested', 'a.png'), viaLink)).toString()).toBe('png-bytes');
    });

    it('rejects files outside, through .., through a symlink, or in a directory sharing the prefix', async () => {
      await symlink(join(root, 'secret.txt'), join(allowed, 'link.txt'));
      for (const path of [
        join(root, 'secret.txt'),
        `${allowed}/../secret.txt`,
        join(allowed, 'link.txt'),
        join(root, 'shots-private', 'b.png'),
      ]) {
        await expect(readAttachmentFile(path, env)).rejects.toThrow(/not found or not allowed/);
      }
    });

    it('answers the same for a missing file, so it cannot probe what exists', async () => {
      await expect(readAttachmentFile(join(root, 'nope.txt'), env)).rejects.toThrow(/not found or not allowed/);
    });

    it('rejects a directory and a file above the size cap', async () => {
      await expect(readAttachmentFile(join(allowed, 'nested'), env)).rejects.toThrow(/regular file/);
      await writeFile(join(allowed, 'big.bin'), Buffer.alloc(1024 * 1024 + 1));
      await expect(readAttachmentFile(join(allowed, 'big.bin'), { ...env, DISCORD_ATTACHMENT_MAX_MB: '1' }))
        .rejects.toThrow(/maximum size/);
    });

    it('rejects a file replaced by a symlink between the check and the read', async () => {
      const file = join(allowed, 'nested', 'a.png');
      rightAfter(realpath, async () => {
        await rm(file);
        await symlink(join(root, 'secret.txt'), file);
      });
      await expect(readAttachmentFile(file, env)).rejects.toThrow(/not found or not allowed/);
    });

    describe('when the parent directory is replaced between the check and the read', () => {
      const replaceParent = async () => {
        await writeFile(join(root, 'shots-private', 'a.png'), 'secret');
        await rename(join(allowed, 'nested'), join(allowed, 'moved'));
        await symlink(join(root, 'shots-private'), join(allowed, 'nested'));
      };

      it('rejects the file', async () => {
        rightAfter(realpath, replaceParent);
        await expect(readAttachmentFile(join(allowed, 'nested', 'a.png'), env)).rejects.toThrow(/not found or not allowed/);
      });

      it('rejects the file even if the directory is back once the file is open', async () => {
        rightAfter(realpath, replaceParent);
        rightAfter(open, async () => {
          await rm(join(allowed, 'nested'));
          await rename(join(allowed, 'moved'), join(allowed, 'nested'));
        });
        await expect(readAttachmentFile(join(allowed, 'nested', 'a.png'), env)).rejects.toThrow(/not found or not allowed/);
      });
    });

    it('rejects a named pipe without waiting for a writer', async () => {
      execFileSync('mkfifo', [join(allowed, 'pipe')]);
      await expect(readAttachmentFile(join(allowed, 'pipe'), env)).rejects.toThrow(/regular file/);
    });

    it('closes the file, sent or rejected', async () => {
      (open as jest.Mock).mockClear();
      await readAttachmentFile(join(allowed, 'nested', 'a.png'), env);
      await expect(readAttachmentFile(join(allowed, 'nested'), env)).rejects.toThrow(/regular file/);
      const handles = await Promise.all((open as jest.Mock).mock.results.map((r) => r.value));
      expect(handles.map((h) => h.fd)).toEqual([-1, -1]);
    });

    it('rejects a relative allowed directory', () => {
      expect(() => resolveAllowedAttachmentDirs({ DISCORD_ATTACHMENT_ALLOWED_DIRS: 'shots' })).toThrow(/absolute/);
    });
  });
});
