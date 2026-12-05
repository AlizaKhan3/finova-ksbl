/**
 * Connection string resolution.
 * MONGO_URI wins. MONGODB_URI is the fallback (Atlas onboarding exports that name).
 * If the URI has no database path, /finova is added so we never land in the default `test` database.
 * The userinfo (username and password) is never logged.
 */

const DEFAULT_URI = 'mongodb://127.0.0.1:27017/finova';
const DEFAULT_DB = 'finova';

export function ensureDatabaseName(uri, dbName = DEFAULT_DB) {
  const trimmed = String(uri || '').trim();
  const queryAt = trimmed.indexOf('?');
  const before = queryAt === -1 ? trimmed : trimmed.slice(0, queryAt);
  const query = queryAt === -1 ? '' : trimmed.slice(queryAt);
  const match = before.match(/^(mongodb(?:\+srv)?:\/\/)([\s\S]*)$/i);
  if (!match) return trimmed;
  const scheme = match[1];
  const rest = match[2];
  const slash = rest.indexOf('/');
  if (slash === -1) return `${before}/${dbName}${query}`;
  if (rest.slice(slash + 1) === '') return `${scheme}${rest.slice(0, slash)}/${dbName}${query}`;
  return trimmed;
}

export function resolveMongoUri(env = process.env) {
  const preferred = String(env.MONGO_URI || '').trim();
  const legacy = String(env.MONGODB_URI || '').trim();
  if (preferred) return { uri: preferred, source: 'MONGO_URI' };
  if (legacy) return { uri: legacy, source: 'MONGODB_URI' };
  return { uri: DEFAULT_URI, source: 'default' };
}

/** Accept local MongoDB and Atlas mongodb+srv URIs. */
export function classifyMongoUri(raw, env) {
  const resolved = raw == null ? resolveMongoUri(env || process.env) : { uri: String(raw).trim(), source: 'argument' };
  const uri = ensureDatabaseName(resolved.uri);
  if (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://')) {
    const error = new Error('MONGO_URI (or MONGODB_URI) must start with mongodb:// or mongodb+srv://');
    error.status = 500;
    throw error;
  }
  const scheme = uri.startsWith('mongodb+srv://') ? 'srv' : 'standard';
  const beforeQuery = uri.split('?')[0];
  let hostPart = beforeQuery.replace(/^mongodb(\+srv)?:\/\//, '');
  const slash = hostPart.indexOf('/');
  const database = slash === -1 ? DEFAULT_DB : hostPart.slice(slash + 1);
  if (slash !== -1) hostPart = hostPart.slice(0, slash);
  if (hostPart.includes('@')) hostPart = hostPart.slice(hostPart.lastIndexOf('@') + 1);
  const hosts = hostPart.split(',').map((host) => host.replace(/:\d+$/, '')).filter(Boolean);
  const local = hosts.length > 0 && hosts.every((host) => host === 'localhost' || host === '127.0.0.1');
  return { uri, source: resolved.source, scheme, hosts, local, database };
}
