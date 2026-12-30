// Shared deferral maths. A % is of the source's own pay; a $ amount is held as % of
// the whole paycheck. shareOf() turns either into what it takes from the paycheck.
export const DEFAULT_INC = 1
export const DEFAULT_CAP = 10
// $5,000 per paycheck: the whole amount that all sources share.
export const SALARY = 130000
export const PERIODS = 26
export const PAYCHECK = SALARY / PERIODS
// $ entries are whole dollars, so a limit is met when it is within half a dollar.
export const HALF_DOLLAR = (0.5 * PERIODS * 100) / SALARY

export const pct = (n) => Math.round((+n || 0) * 10) / 10 + '%'
export const round2 = (n) => Math.round((+n || 0) * 100) / 100
export const payFromPct = (rate) => Math.round((SALARY * (+rate || 0)) / 100 / PERIODS)
export const money0 = (n) => `$${Math.round(+n || 0).toLocaleString('en-US')}`
// Cents only when there are any: $50, $12.50.
export const moneyC = (n) => {
  const v = round2(n)
  return v % 1 ? `$${v.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : money0(v)
}

// Money: the paycheck is split between the sources, each with its own pay (`c.pay`). A %
// is always of that own pay: 50% of a source with $100 is $50, which is 1% of a $5,000
// paycheck. `dollar` below is true when the source is in $.
export const shareOf = (rate, c, dollar) => (dollar ? +rate || 0 : ((+rate || 0) * c.pay) / PAYCHECK)
// A share of the paycheck, back in what the source holds.
export const fromShare = (share, c, dollar) => (dollar ? share : (share * PAYCHECK) / c.pay)
export const payOf = (share) => (share * PAYCHECK) / 100

// The shared 100% limit is counted in one of two ways, never mixed:
// 1. Every source in %: the percentages are simply added. 75% leaves 25% for the rest.
// 2. Any source in $: its dollars count as their % of the paycheck ($2,500 = 50%). What
//    the $ sources can't take at their max is for the % sources, spread by their pay, so
//    that every source at its max makes exactly 100%.
// `rows` is every source on screen as { c, dollar }. Returns a rate as points of the
// 100% (`points`) and points back as a rate (`rate`).
export function limitCount(rows) {
  const dollars = rows.filter((r) => r.dollar)
  const forPct = Math.max(0, 100 - dollars.reduce((sum, r) => sum + rateLimits(r.c, true).max, 0))
  const mostPct = rows.reduce((sum, r) => sum + (r.dollar ? 0 : r.c.pct.max * r.c.pay), 0)
  const per = (c, dollar) => (dollar || !dollars.length ? 1 : (forPct * c.pay) / mostPct)
  return {
    points: (rate, c, dollar) => (+rate || 0) * per(c, dollar),
    rate: (points, c, dollar) => points / per(c, dollar)
  }
}

// An election in words: "$2,500 per paycheck", or "50% of $100 = $50".
export const electionText = (rate, unit, c) =>
  unit === '$' ? `${money0(payFromPct(rate))} per paycheck` : `${pct(rate)} of ${money0(c.pay)} = ${moneyC(payOf(shareOf(rate, c, false)))}`
export const toRate = (dollars) => (dollars * PERIODS * 100) / SALARY
// A rate as the number its field shows, and back.
export const amountIn = (rate, dollar) => (dollar ? payFromPct(rate) : Math.round((+rate || 0) * 10) / 10)
export const rateOf = (amount, dollar) => (dollar ? toRate(amount) : amount)
// Rounded to what its field can hold, so switching unit never leaves hidden decimals.
export const snap = (rate, dollar) => rateOf(amountIn(rate, dollar), dollar)
export const snapDown = (rate, dollar) =>
  dollar ? toRate(Math.floor((SALARY * rate) / 100 / PERIODS + 1e-6)) : Math.floor(rate * 10 + 1e-6) / 10

// A source's own Min/Max, held the same way as its amount.
export function rateLimits(c, dollar = c.type === 'dollar') {
  return dollar ? { min: toRate(c.dollar.min), max: toRate(c.dollar.max) } : c.pct
}
// A change of unit carries the amount over. One that met its limits before is
// kept within the limits of the new unit (100% of a source can be over its $ max).
export const carried = (rate, c, toDollar) => snap(fromShare(shareOf(rate, c, !toDollar), c, toDollar), toDollar)
export function convert(rate, c, toDollar) {
  const next = carried(rate, c, toDollar)
  if (!(rate > 0) || rangeError(snap(rate, !toDollar), c, !toDollar)) return next
  const { min, max } = rateLimits(c, toDollar)
  return Math.max(min, Math.min(snapDown(max, toDollar), next))
}
// Limits as shown: % rounds inward so the number on screen is always accepted.
export const showMin = (rate, dollar) => (dollar ? money0(payFromPct(rate)) : `${Math.ceil(rate * 10 - 1e-6) / 10}%`)
export const showMax = (rate, dollar) => (dollar ? money0(payFromPct(rate)) : `${Math.floor(rate * 10 + 1e-6) / 10}%`)

// Out-of-range message (0 = not contributing, always allowed).
export function rangeError(rate, c, dollar) {
  const { min, max } = rateLimits(c, dollar)
  if (!(rate > 0) || (rate >= min - HALF_DOLLAR && rate <= max + HALF_DOLLAR)) return ''
  return rate < min ? `The least is ${showMin(min, dollar)}` : `The most is ${showMax(max, dollar)}`
}

// The plan's own limits. They never change with what is typed in another source;
// the bar is what shows how much is left.
export function limitsText(c, dollar) {
  const { min, max } = rateLimits(c, dollar)
  return `Min ${showMin(min, dollar)} · Max ${showMax(max, dollar)}`
}

// Auto increase works in whole numbers of the source's own unit: % or $.
export const wholeAmount = (rate, dollar) => (dollar ? payFromPct(rate) : Math.floor(rate + 1e-9))
export const autoIncreaseMax = (c, dollar) => {
  const { max } = rateLimits(c, dollar)
  return dollar ? payFromPct(snapDown(max, true)) : Math.floor(max + 1e-9)
}
export const defaultInc = (dollar) => (dollar ? 25 : DEFAULT_INC)
// Where the max limit starts: the usual one, or one step up when already past it.
export const startCap = (current, max, dollar) => Math.max(Math.min(max, current + defaultInc(dollar)), Math.min(max, dollar ? 325 : DEFAULT_CAP))
