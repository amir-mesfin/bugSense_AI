export const PRIORITY_OPTIONS = ['P1', 'P2', 'P3', 'P4', 'P5'];

export const STATUS_OPTIONS = [
  'Open',
  'Triaged',
  'Confirmed Duplicate',
  'NEW',
  'ASSIGNED',
  'REOPENED',
  'RESOLVED',
  'VERIFIED',
  'UNCONFIRMED',
  'Closed',
];

export function buildStatusOptions(currentStatus) {
  if (!currentStatus || STATUS_OPTIONS.includes(currentStatus)) {
    return STATUS_OPTIONS;
  }
  return [currentStatus, ...STATUS_OPTIONS];
}
