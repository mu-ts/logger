/**
 * Shared secret-name vocabulary for field-name and query-param redaction.
 * Names are compared after stripping non-alphanumerics and lowercasing.
 */

export const DANGEROUS_TOKENS: ReadonlySet<string> = new Set([
  'password',
  'passwd',
  'pass',
  'pwd',
  'pw',
  'secret',
  'token',
  'key',
  'authorization',
  'bearer',
  'cookie',
  'setcookie',
  'apikey',
  'xapikey',
  'accesstoken',
  'refreshtoken',
  'privatekey',
  'secretkey',
  'clientsecret',
  'card',
  'cardnumber',
  'creditcard',
  'pan',
  'pin',
  'track',
  'track1',
  'track2',
  'cvv',
  'cvc',
  'cvv2',
  'cvc2',
  'ssn',
  'routingnumber',
  'bankaccount',
  'accountnumber',
  'securitycode',
  'authtoken',
  'idtoken',
  'passphrase',
  'userpassword',
]);

export const ALLOWLISTED_NAMES: ReadonlySet<string> = new Set([
  'tokentype',
  'publickey',
  'idempotencykey',
]);

/**
 * Presigned-URL credential params. Not covered by field-name denylist alone.
 */
const PRESIGNED_QUERY_TOKENS: ReadonlySet<string> = new Set([
  'xamzsecuritytoken',
  'xamzcredential',
  'xamzsignature',
]);

/**
 * Bare `key` is too common in query strings (foreign keys, map keys).
 * SensitiveName still redacts object fields named `key`.
 */
const QUERY_NAME_EXCEPTIONS: ReadonlySet<string> = new Set(['key']);

export function normalizeSensitiveName(name: string): string {
  return name.normalize('NFKC').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export function isSensitiveFieldName(fieldName: string): boolean {
  const normalized: string = normalizeSensitiveName(fieldName);
  if (ALLOWLISTED_NAMES.has(normalized)) {
    return false;
  }
  return DANGEROUS_TOKENS.has(normalized);
}

export function isSensitiveQueryParamName(paramName: string): boolean {
  const normalized: string = normalizeSensitiveName(paramName);
  if (ALLOWLISTED_NAMES.has(normalized) || QUERY_NAME_EXCEPTIONS.has(normalized)) {
    return false;
  }
  return DANGEROUS_TOKENS.has(normalized) || PRESIGNED_QUERY_TOKENS.has(normalized);
}
