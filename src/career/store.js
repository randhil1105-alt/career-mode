import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';

export function resolveDataDir(explicitDataDir) {
  const configured = explicitDataDir || process.env.CAREER_DATA_DIR || process.env.DATA_DIR;
  return path.resolve(configured || path.join(process.cwd(), 'data'));
}

function requireUserId(userId) {
  const normalized = String(userId ?? '').trim();
  if (!normalized) throw new Error('A Discord user id is required to access a career universe.');
  return normalized;
}

export function universeFileFor(rootDir, userId) {
  const normalized = requireUserId(userId);
  const key = createHash('sha256').update(normalized).digest('hex');
  return path.join(rootDir, 'universes', `${key}.json`);
}

export function atomicWriteFileSync(filePath, contents) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
  const fd = fs.openSync(tempPath, 'w');
  try {
    fs.writeFileSync(fd, contents, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tempPath, filePath);
  // Best-effort directory fsync so a completed save survives a sudden process restart.
  try {
    const dirFd = fs.openSync(path.dirname(filePath), 'r');
    try {
      fs.fsyncSync(dirFd);
    } finally {
      fs.closeSync(dirFd);
    }
  } catch {
    // Some filesystems do not support directory fsync; the atomic rename still succeeded.
  }
}

/**
 * Durable per-user career storage.
 *
 * Each Discord user gets an independent JSON universe file. Filenames are the
 * SHA-256 hash of the user id, so arbitrary ids cannot escape the data folder.
 * Writes go to a temp file, are fsynced, then atomically renamed into place.
 */
export class FileCareerStore {
  constructor(dataDir) {
    this.rootDir = resolveDataDir(dataDir);
    this.universesDir = path.join(this.rootDir, 'universes');
    fs.mkdirSync(this.universesDir, { recursive: true });
  }

  getCareer(userId) {
    const normalized = requireUserId(userId);
    const filePath = universeFileFor(this.rootDir, normalized);
    let raw;
    try {
      raw = fs.readFileSync(filePath, 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      throw error;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`Corrupt career save detected for user ${normalized}.`);
    }
    if (!parsed || typeof parsed !== 'object' || parsed.userId !== normalized) {
      throw new Error(`Invalid career save detected for user ${normalized}.`);
    }
    return parsed.career ?? null;
  }

  saveCareer(userId, career) {
    const normalized = requireUserId(userId);
    if (!career || typeof career !== 'object') {
      throw new Error('Refusing to save an empty career.');
    }
    const filePath = universeFileFor(this.rootDir, normalized);
    const envelope = {
      schemaVersion: 1,
      userId: normalized,
      savedAt: new Date().toISOString(),
      career,
    };
    atomicWriteFileSync(filePath, `${JSON.stringify(envelope, null, 2)}\n`);
    return career;
  }

  deleteCareer(userId) {
    const normalized = requireUserId(userId);
    fs.rmSync(universeFileFor(this.rootDir, normalized), { force: true });
  }

  countCareers() {
    try {
      return fs.readdirSync(this.universesDir).filter((name) => name.endsWith('.json')).length;
    } catch {
      return 0;
    }
  }
}
