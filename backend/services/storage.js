/**
 * storage.js — hybrid persistence.
 *  - On Vercel (BLOB_STORE_ID or BLOB_READ_WRITE_TOKEN set): private Vercel Blob, uncached reads.
 *  - Locally (neither set): plain files on disk.
 * If a blob does not exist yet, reads fall back to the bundled seed file.
 */
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const useBlob = !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
let blob = null;
/** @vercel/blob is ESM-only: load it lazily with dynamic import, and only when Blob env vars are set. */
async function getBlob() {
  if (!blob) blob = await import('@vercel/blob');
  return blob;
}

/** name -> { pathname in blob store, local file (writable locally), seed file (bundled, read-only) } */
const FILES = {
  config:   { blob: 'crm/config.json',        local: path.join(ROOT, 'backend', 'config.json'),         seed: path.join(ROOT, 'backend', 'config.json') },
  workflow: { blob: 'crm/workflow.json',      local: path.join(ROOT, 'backend', 'data', 'workflow.json'), seed: path.join(ROOT, 'backend', 'data', 'workflow.json') },
  billing:  { blob: 'crm/BillingLines.xlsx',  local: path.join(ROOT, 'data', 'BillingLines.xlsx'),     seed: path.join(ROOT, 'data', 'BillingLines.xlsx') },
};

async function streamToBuffer(stream) {
  return Buffer.from(await new Response(stream).arrayBuffer());
}

function readSeed(name) {
  try { return fs.readFileSync(FILES[name].seed); } catch { return null; }
}

const TTL_MS = Number(process.env.STORAGE_CACHE_TTL_MS || 5000);
/** name -> { data, version, checkedAt }  (Blob mode only; local mode uses a cheap stat) */
const mem = {};
const inflight = {};

/**
 * Read a file. Returns { data: Buffer|null, version: string } — `version` changes whenever content changes.
 * If `knownVersion` matches, returns { data: null, version, unchanged: true }.
 * On Blob, results are cached in module memory for TTL_MS (other instances' changes show up within that window);
 * writes through this module refresh the cache immediately.
 */
async function read(name, knownVersion) {
  const f = FILES[name];
  if (!useBlob) {
    try {
      const st = fs.statSync(f.local);
      const version = String(st.mtimeMs) + ':' + st.size;
      if (knownVersion === version) return { data: null, version, unchanged: true };
      return { data: fs.readFileSync(f.local), version };
    } catch { return { data: null, version: 'none' }; }
  }
  const hit = mem[name];
  if (hit && Date.now() - hit.checkedAt < TTL_MS) return reply(hit, knownVersion);
  if (!inflight[name]) inflight[name] = revalidate(name).finally(() => { delete inflight[name]; });
  return reply(await inflight[name], knownVersion);
}

function reply(entry, knownVersion) {
  return knownVersion && knownVersion === entry.version
    ? { data: null, version: entry.version, unchanged: true }
    : { data: entry.data, version: entry.version };
}

/** Conditional GET against Blob using the cached ETag; downloads only when content changed. */
async function revalidate(name) {
  const f = FILES[name];
  const prev = mem[name];
  try {
    const r = await (await getBlob()).get(f.blob, { access: 'private', useCache: false, ...(prev && prev.blobEtag ? { ifNoneMatch: prev.blobEtag } : {}) });
    if (r && r.statusCode === 304 && prev) { prev.checkedAt = Date.now(); return prev; }
    if (r && r.stream) {
      return (mem[name] = { data: await streamToBuffer(r.stream), version: r.blob.etag, blobEtag: r.blob.etag, checkedAt: Date.now() });
    }
  } catch (e) {
    if (!(e && (e.name === 'BlobNotFoundError' || /not.?found/i.test(e.message)))) throw e;
  }
  return (mem[name] = { data: readSeed(name), version: 'seed', blobEtag: null, checkedAt: Date.now() });   // first run: nothing in Blob yet
}

async function write(name, buffer, contentType) {
  const f = FILES[name];
  const body = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (!useBlob) {
    fs.mkdirSync(path.dirname(f.local), { recursive: true });
    fs.writeFileSync(f.local, body);
    return;
  }
  await (await getBlob()).put(f.blob, body, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType, cacheControlMaxAge: 60 });
  // Refresh immediately: serve our own write from memory; blobEtag unknown so the next revalidation re-fetches once.
  mem[name] = { data: body, version: 'w' + Date.now(), blobEtag: null, checkedAt: Date.now() };
}

const readJSON = async (name) => { const r = await read(name); return r.data ? JSON.parse(r.data.toString('utf8')) : null; };
const writeJSON = (name, obj) => write(name, JSON.stringify(obj, null, 2), 'application/json');

module.exports = { useBlob, FILES, read, write, readJSON, writeJSON };
