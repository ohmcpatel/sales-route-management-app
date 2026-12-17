import { type DiscoveredBusiness, discoverBusinesses, resolveZip, sweepOrder } from '@/lib/discovery'

type TagRule = { tags: string[]; words: string[] }

const SYNONYMS: Record<string, TagRule> = {
  'gas station': { tags: ['amenity=fuel'], words: ['gas', 'fuel', 'petrol', 'shell', 'chevron', 'exxon', 'bp', 'sunoco', 'wawa', 'racetrac', 'speedway', 'circle k', 'marathon', 'citgo', 'mobil', '7-eleven'] },
  'convenience store': { tags: ['shop=convenience'], words: [] },
  restaurant: { tags: ['amenity=restaurant', 'amenity=fast_food', 'amenity=food_court'], words: ['grill', 'kitchen', 'diner', 'bistro'] },
  'fast food': { tags: ['amenity=fast_food'], words: [] },
  cafe: { tags: ['amenity=cafe', 'shop=coffee'], words: ['coffee', 'espresso'] },
  bar: { tags: ['amenity=bar', 'amenity=pub', 'amenity=nightclub'], words: ['tavern', 'saloon', 'brewery'] },
  'auto repair': { tags: ['shop=car_repair', 'shop=tyres', 'shop=car_parts', 'craft=mechanic'], words: ['auto', 'tire', 'tyre', 'mechanic', 'brake', 'muffler', 'lube', 'oil change', 'transmission', 'collision', 'body shop'] },
  'car dealer': { tags: ['shop=car', 'shop=motorcycle'], words: ['motors', 'dealership', 'auto sales'] },
  'car wash': { tags: ['amenity=car_wash'], words: ['car wash'] },
  salon: { tags: ['shop=hairdresser', 'shop=beauty', 'shop=nail_salon', 'shop=cosmetics', 'shop=massage'], words: ['salon', 'nails', 'spa', 'barber', 'lash', 'brow'] },
  barber: { tags: ['shop=hairdresser'], words: ['barber'] },
  gym: { tags: ['leisure=fitness_centre', 'leisure=sports_centre'], words: ['fitness', 'crossfit', 'yoga', 'gym', 'pilates'] },
  dentist: { tags: ['amenity=dentist', 'healthcare=dentist'], words: ['dental', 'orthodont'] },
  doctor: { tags: ['amenity=doctors', 'amenity=clinic', 'healthcare=doctor', 'healthcare=clinic'], words: ['medical', 'clinic', 'health', 'urgent care'] },
  pharmacy: { tags: ['amenity=pharmacy', 'shop=chemist', 'healthcare=pharmacy'], words: ['pharmacy', 'cvs', 'walgreens'] },
  vet: { tags: ['amenity=veterinary'], words: ['animal hospital', 'vet'] },
  'pet store': { tags: ['shop=pet', 'shop=pet_grooming'], words: ['pet', 'grooming'] },
  grocery: { tags: ['shop=supermarket', 'shop=grocery', 'shop=greengrocer', 'shop=butcher'], words: ['market', 'publix', 'winn-dixie', 'aldi', 'walmart'] },
  hotel: { tags: ['tourism=hotel', 'tourism=motel', 'tourism=guest_house'], words: ['inn', 'suites', 'lodge', 'motel'] },
  'clothing store': { tags: ['shop=clothes', 'shop=shoes', 'shop=boutique'], words: ['apparel', 'boutique'] },
  'liquor store': { tags: ['shop=alcohol', 'shop=wine'], words: ['liquor', 'wine', 'spirits'] },
  bakery: { tags: ['shop=bakery', 'shop=pastry'], words: ['bakery', 'cake', 'donut', 'cookie'] },
  'hardware store': { tags: ['shop=hardware', 'shop=doityourself'], words: ['hardware', 'home depot', "lowe's"] },
  bank: { tags: ['amenity=bank'], words: ['bank', 'credit union'] },
  'real estate': { tags: ['office=estate_agent'], words: ['realty', 'real estate', 'realtor'] },
  insurance: { tags: ['office=insurance'], words: ['insurance'] },
  lawyer: { tags: ['office=lawyer'], words: ['law', 'attorney', 'legal'] },
  daycare: { tags: ['amenity=childcare', 'amenity=kindergarten'], words: ['daycare', 'learning center', 'preschool'] },
  'storage': { tags: ['shop=storage_rental'], words: ['storage'] },
  'dry cleaner': { tags: ['shop=dry_cleaning', 'shop=laundry'], words: ['cleaners', 'laundry'] },
  'phone store': { tags: ['shop=mobile_phone', 'shop=electronics'], words: ['wireless', 'mobile', 't-mobile', 'verizon', 'at&t', 'cricket', 'metro'] },
}

const ALIASES: Record<string, string> = {
  'gas stations': 'gas station', gas: 'gas station', fuel: 'gas station', 'gas station': 'gas station', 'petrol station': 'gas station',
  'convenience': 'convenience store', 'convenience stores': 'convenience store', 'corner store': 'convenience store',
  restaurants: 'restaurant', food: 'restaurant', 'fast food': 'fast food', 'coffee shop': 'cafe', coffee: 'cafe', cafes: 'cafe',
  bars: 'bar', pubs: 'bar', pub: 'bar',
  'auto shop': 'auto repair', 'auto shops': 'auto repair', mechanic: 'auto repair', mechanics: 'auto repair', 'tire shop': 'auto repair', tires: 'auto repair', 'car repair': 'auto repair',
  'car dealers': 'car dealer', dealership: 'car dealer', dealerships: 'car dealer', 'car washes': 'car wash',
  salons: 'salon', 'hair salon': 'salon', 'nail salon': 'salon', 'nail salons': 'salon', spa: 'salon', barbers: 'barber', barbershop: 'barber',
  gyms: 'gym', fitness: 'gym', dentists: 'dentist', dental: 'dentist', doctors: 'doctor', clinic: 'doctor', clinics: 'doctor', medical: 'doctor',
  pharmacies: 'pharmacy', vets: 'vet', veterinarian: 'vet', 'pet stores': 'pet store', 'pet shop': 'pet store', groomer: 'pet store',
  groceries: 'grocery', 'grocery store': 'grocery', supermarket: 'grocery', supermarkets: 'grocery',
  hotels: 'hotel', motels: 'hotel', motel: 'hotel', clothing: 'clothing store', clothes: 'clothing store',
  liquor: 'liquor store', bakeries: 'bakery', hardware: 'hardware store', banks: 'bank', realtor: 'real estate', realtors: 'real estate',
  lawyers: 'lawyer', attorney: 'lawyer', attorneys: 'lawyer', daycares: 'daycare', childcare: 'daycare',
  'storage units': 'storage', 'self storage': 'storage', 'dry cleaners': 'dry cleaner', laundromat: 'dry cleaner',
  'phone stores': 'phone store', 'cell phone store': 'phone store',
}

export type ParsedQuery = { zip: string; term: string; rule: TagRule | null; label: string }

export function parseSearch(raw: string): ParsedQuery | null {
  const text = raw.toLowerCase().replace(/\s+/g, ' ').trim()
  const zipMatch = text.match(/(?:^|\D)(\d{5})(?:\D|$)/)
  if (!zipMatch) return null
  const zip = zipMatch[1]
  const term = text
    .replace(zip, ' ')
    .replace(/\b(in|inn|near|around|at|zip|zipcode|code|all|the|show|me|find|list|of|for)\b/g, ' ')
    .replace(/[^a-z0-9&'\- ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const key = ALIASES[term] ?? (SYNONYMS[term] ? term : null) ?? ALIASES[term.replace(/s$/, '')] ?? (SYNONYMS[term.replace(/s$/, '')] ? term.replace(/s$/, '') : null)
  return { zip, term, rule: key ? SYNONYMS[key] : null, label: key ?? term }
}

function matches(b: DiscoveredBusiness, q: ParsedQuery) {
  if (!q.term) return true
  const name = b.name.toLowerCase()
  const category = b.category.toLowerCase().replace(/_/g, ' ')
  if (q.rule) {
    if (q.rule.tags.includes(b.category)) return true
    return q.rule.words.some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(name))
  }
  const words = q.term.split(' ').filter((w) => w.length > 1)
  const singular = words.map((w) => w.replace(/s$/, ''))
  return singular.every((w) => name.includes(w) || category.includes(w))
}

const TTL = 30 * 60 * 1000
const areaCache = new Map<string, { at: number; area: Awaited<ReturnType<typeof resolveZip>> }>()
const resultCache = new Map<string, { at: number; items: DiscoveredBusiness[] }>()

function remember<V>(map: Map<string, { at: number } & V>, key: string, value: V) {
  map.set(key, { at: Date.now(), ...value })
  if (map.size > 100) map.delete(map.keys().next().value as string)
}

async function areaFor(zip: string) {
  const hit = areaCache.get(zip)
  if (hit && Date.now() - hit.at < TTL) return hit.area
  const area = await resolveZip(zip)
  remember(areaCache, zip, { area })
  return area
}

function overpassSafe(word: string) {
  return word.replace(/["\\]/g, '').replace(/[.*+?^${}()|[\]]/g, '\\\\$&')
}

function selectorsFor(q: ParsedQuery): string[] | undefined {
  if (!q.term) return undefined
  if (q.rule) {
    const tagSelectors = q.rule.tags.map((t) => {
      const [k, v] = t.split('=')
      return `["${k}"="${v}"]["name"]`
    })
    const words = q.rule.words.map(overpassSafe).filter(Boolean)
    return words.length ? [...tagSelectors, `["name"~"${words.join('|')}",i]`] : tagSelectors
  }
  const term = overpassSafe(q.term.replace(/s$/, ''))
  return [
    `["name"~"${term}",i]`,
    ...['shop', 'amenity', 'craft', 'office', 'healthcare'].map((k) => `["${k}"~"${term.replace(/ /g, '_')}",i]["name"]`),
  ]
}

export async function searchBusinesses(q: ParsedQuery) {
  const key = `${q.zip}|${q.label}`
  const hit = resultCache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.items
  const area = await areaFor(q.zip)
  const found = await discoverBusinesses(area, selectorsFor(q))
  const items = sweepOrder(found.filter((b) => matches(b, q)))
  remember(resultCache, key, { items })
  return items
}
