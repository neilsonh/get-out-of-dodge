type At = [number, number]

export type Ward = 'hospital' | 'clinic'

export const CARE = { label: 'IV bag', price: 400, heal: 150, stock: 2 } as const
const LIFE = [1500, 2000, 2500, 3000, 3000]

export const lifePrice = (stage = 1) => LIFE[Math.min(LIFE.length, Math.max(1, Math.round(stage))) - 1]
export const isWard = (trade: string): trade is Ward => trade === 'hospital' || trade === 'clinic'

const HOSPITALS = ['hospital', 'general_hospital', 'childrens_hospital', 'veterans_hospital']
const CLINICS = ['urgent_care_clinic', 'emergency_or_urgent_care_facility']
const WHOLE = /\b(hospitals?|infirmary|medical cent(er|re)|medical campus|sanitarium)\b/i
const PART = /\b(auxiliary|gift|shop|cafe|cafeteria|pharmacy|clinic|surgery|surgical|unit|ward|department|dept|house|hospice|mental|psychiatr\w*|psycholog\w*|behaviou?ral|rehab\w*|dialysis|virtual|animals?|vet|veterinary|pets?|specialt(y|ies)|imaging|radiology|lab|laboratory|foundation|nursing|therapy|counseling|dental|equipment|supply|supplies|billing|parking|employees?|volunteers?|school|college|credit union|heliport|museum|former|associates|physicians?|dispensary)\b/i
const PERSON = /,\s*(m\.?d|n\.?p|p\.?a(-c)?|d\.?o|r\.?n|d\.?p\.?m|aprn|fnp(-\w+)?|ph\.?d)\.?\b/i
const AWAY = /\b(virtual|on-?demand|tele-?health|animals?|vet|veterinary|pets?|billing)\b/i
const YOUNG = /children|pediatric|women|heart|cancer|orthop/i
const SITE = 250

export function wardOf(what: string | null, name: string): Ward | null {
  if (PERSON.test(name)) return null
  if (HOSPITALS.includes(what ?? '')) return WHOLE.test(name) && !PART.test(name) ? 'hospital' : null
  if (CLINICS.includes(what ?? '')) return AWAY.test(name) ? null : 'clinic'
  return null
}

const standing = ({ trade, name }: { trade: Ward; name: string }) => (trade === 'clinic' ? 1000 : 0) + (YOUNG.test(name) ? 200 : 0) + (/ [-–|] |:/.test(name) ? 100 : 0) + name.length

export function sites<T extends { trade: Ward; name: string }>(found: T[], apart: (a: T, b: T) => number) {
  const kept: T[] = []
  for (const one of [...found].sort((a, b) => standing(a) - standing(b))) if (kept.every((other) => apart(one, other) > SITE)) kept.push(one)
  return kept
}

export const metres = (a: { at: At }, b: { at: At }) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])
