export const COMPLEX_TYPES = {
  shopping_center: 'Shopping center',
  grocery_anchored: 'Grocery-anchored center',
  strip_mall: 'Strip mall',
  retail_park: 'Retail park',
  commercial_plaza: 'Commercial plaza',
  business_park: 'Business park',
  office_complex: 'Office complex',
  mixed_use: 'Mixed-use development',
  storefront_cluster: 'Storefront cluster',
} as const
export type ComplexType = keyof typeof COMPLEX_TYPES
