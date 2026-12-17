export const BUSINESS_STATUSES = [
  'not_visited',
  'completed',
  'too_busy',
  'follow_up',
  'do_not_return',
  'not_interested',
  'unable_to_reach',
] as const
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number]

export const VISIT_OUTCOMES = [
  'completed',
  'too_busy',
  'follow_up',
  'do_not_return',
  'not_interested',
  'unable_to_reach',
] as const
export type VisitOutcome = (typeof VISIT_OUTCOMES)[number]

export const STATUS_META: Record<BusinessStatus, { label: string; short: string; color: string; hint: string }> = {
  not_visited: { label: 'Not Yet Visited', short: 'Not visited', color: '#ffffff', hint: 'No visit logged yet' },
  completed: { label: 'Completed', short: 'Completed', color: '#15803d', hint: 'Finished the intended interaction' },
  too_busy: { label: 'Too Busy / Revisit', short: 'Revisit', color: '#d97706', hint: 'Unavailable, come back another time' },
  follow_up: { label: 'Follow-Up Needed', short: 'Follow-up', color: '#1d4ed8', hint: 'Interested, needs another conversation' },
  do_not_return: { label: 'Kicked Out / Do Not Return', short: 'Do not return', color: '#b91c1c', hint: 'Asked us to leave or not return' },
  not_interested: { label: 'Not Interested', short: 'Not interested', color: '#57534e', hint: 'Business or staff declined' },
  unable_to_reach: { label: 'Unable to Reach', short: 'Unreachable', color: '#7c3aed', hint: 'Closed or right person unavailable' },
}

export const PERSON_STATUSES = [
  'interested',
  'needs_info',
  'signed_up',
  'follow_up',
  'not_interested',
  'declined_contact',
] as const
export type PersonStatus = (typeof PERSON_STATUSES)[number]
export const PERSON_STATUS_LABEL: Record<PersonStatus, string> = {
  interested: 'Interested',
  needs_info: 'Needs More Information',
  signed_up: 'Signed Up',
  follow_up: 'Follow-Up Needed',
  not_interested: 'Not Interested',
  declined_contact: 'Declined Contact',
}

export const RELATIONS = ['owner', 'manager', 'employee'] as const
export const INTEREST_LEVELS = ['unknown', 'low', 'medium', 'high'] as const
export const ATTITUDES = ['unknown', 'friendly', 'neutral', 'hostile'] as const
export const YES_NO_UNKNOWN = ['unknown', 'yes', 'no'] as const

export const ATTITUDE_LABEL: Record<(typeof ATTITUDES)[number], string> = {
  unknown: 'Unknown',
  friendly: 'Friendly',
  neutral: 'Neutral',
  hostile: 'Hostile to reps',
}

export const SUCCESSFUL_OUTCOMES: VisitOutcome[] = ['completed', 'follow_up']

export function dedupeKey(input: { name: string; address?: string | null; lat: number; lng: number }) {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/&/g, 'and')
      .replace(/\b(the|inc|llc|co|corp|store|#\d+)\b/g, '')
      .replace(/[^a-z0-9]/g, '')
  const street = input.address ? norm(input.address.split(',')[0] ?? '') : ''
  const place = street || `${input.lat.toFixed(3)},${input.lng.toFixed(3)}`
  return `${norm(input.name)}|${place}`
}

export function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function formatDistance(m: number) {
  const miles = m / 1609.34
  return miles < 0.1 ? `${Math.round(m * 3.281)} ft` : `${miles.toFixed(1)} mi`
}

export function dateInTz(d: Date, tz = 'America/New_York') {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}
