let fallbackSequence = 0;

/**
 * Generates a unique record ID with fallback support for non-secure contexts
 * where crypto.randomUUID may be unavailable.
 */
export function createRecordId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));
    return [
      hex.slice(0, 4).join(''),
      hex.slice(4, 6).join(''),
      hex.slice(6, 8).join(''),
      hex.slice(8, 10).join(''),
      hex.slice(10, 16).join(''),
    ].join('-');
  }

  fallbackSequence += 1;
  const timestamp = Date.now().toString(36);
  const sequence = fallbackSequence.toString(36);
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `rec-${timestamp}-${sequence}-${randomPart}`;
}

/**
 * Generates an ID guaranteed not to collide with any ID in existingIds.
 */
export function createUniqueRecordId(
  existingIds: ReadonlySet<string>,
  generateId: () => string = createRecordId,
): string {
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const candidate = generateId();
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }

  const base = generateId();
  let candidate = '';
  do {
    fallbackSequence += 1;
    candidate = `${base}-${fallbackSequence.toString(36)}`;
  } while (existingIds.has(candidate));

  return candidate;
}
