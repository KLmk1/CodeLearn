export function logAuditEvent(scope, eventName, details = {}) {
  const normalizedScope = String(scope).trim();
  const normalizedEventName = String(eventName).trim();

  if (!normalizedScope) {
    throw new Error('Audit scope is required');
  }

  if (!normalizedEventName) {
    throw new Error('Audit event name is required');
  }

  const serializedDetails = Object.entries(details)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
    .join(' ');

  console.log(
    `[${normalizedScope}] ${normalizedEventName}${serializedDetails ? ` ${serializedDetails}` : ''}`,
  );
}
