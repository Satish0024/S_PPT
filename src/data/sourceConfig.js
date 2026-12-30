// Contribution type per deferral source, as set in the Admin portal under
// Plan Configuration > Sources > Contribution Type (Min and Max). Story 308511:
// Dollar = $ only, Percentage = % only, Both = $ and % fields side by side.
// Dollar limits are per paycheck; percentage limits are % of the source's own pay.

export const SOURCE_CONFIG_KEY = 'lg-source-config'
export const SOURCE_CONFIG_EVENT = 'lg-source-config-change'

// Source names exactly as configured in the Admin portal.
export const SOURCE_NAMES = { pre: 'EEPreTax', roth: 'EERoth' }
// One plain line for the row, and the full explanation for its info tip.
export const SOURCE_TEXT = {
  pre: {
    short: 'Regular pay',
    help: 'Pre-tax employee deferrals lower current year taxes. The deferrals and earnings on the deferrals are taxable when withdrawn and not taxable when it is rolled over.'
  },
  roth: {
    short: 'Regular pay',
    help: 'Roth employee deferrals are taxable in the year contributed, but not when withdrawn. Earnings will not be taxable if certain age and holding period requirements are met.'
  }
}

// `pay` is the source's own part of the $5,000 paycheck, from Admin or payroll. All
// sources together, with the example ones in ExampleSources.jsx, make up the paycheck.
const LIMITS = {
  pre: { pay: 2500, pct: { min: 1, max: 75 }, dollar: { min: 10, max: 2500 } },
  roth: { pay: 100, pct: { min: 1, max: 50 }, dollar: { min: 10, max: 50 } }
}

// Prototype demo presets (Prototype demo menu) so each admin setup can be shown.
// With "Both" the participant picks % or $.
export const SOURCE_PRESETS = [
  { id: 'default', label: 'Pre-Tax: Both · Roth: %', hint: 'Default admin setup', types: { pre: 'both', roth: 'percentage' } },
  { id: 'dollar', label: 'Pre-Tax: $ · Roth: %', hint: 'One dollar source, one percentage source', types: { pre: 'dollar', roth: 'percentage' } },
  { id: 'all-both', label: 'Pre-Tax: Both · Roth: Both', hint: 'Every source allows $ and %', types: { pre: 'both', roth: 'both' } },
  { id: 'all-pct', label: 'Pre-Tax: % · Roth: %', hint: 'Percentage only', types: { pre: 'percentage', roth: 'percentage' } },
  { id: 'all-dollar', label: 'Pre-Tax: $ · Roth: $', hint: 'Dollar only', types: { pre: 'dollar', roth: 'dollar' } },
  { id: 'full-pct', label: 'Pre-Tax: % · Roth: % (each up to 100%)', hint: 'One source can use all of its own pay', types: { pre: 'percentage', roth: 'percentage' }, pctMax: 100 }
]

export function sourcePresetId() {
  try {
    const id = sessionStorage.getItem(SOURCE_CONFIG_KEY)
    return SOURCE_PRESETS.some((p) => p.id === id) ? id : 'default'
  } catch {
    return 'default'
  }
}

export function setSourcePreset(id) {
  try {
    sessionStorage.setItem(SOURCE_CONFIG_KEY, id)
  } catch {
    /* demo only */
  }
  window.dispatchEvent(new Event(SOURCE_CONFIG_EVENT))
}

// { pre: { type, pay, pct:{min,max}, dollar:{min,max} }, roth: {...} }
export function sourceConfig() {
  const preset = SOURCE_PRESETS.find((p) => p.id === sourcePresetId()) || SOURCE_PRESETS[0]
  return Object.fromEntries(Object.entries(preset.types).map(([src, type]) => [
    src,
    { type, name: SOURCE_NAMES[src], ...LIMITS[src], ...(preset.pctMax ? { pct: { ...LIMITS[src].pct, max: preset.pctMax } } : null) }
  ]))
}
