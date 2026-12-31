import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Icon } from '../lib/icons'
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import {
  AUTO_INCREASE_KEY,
  DEFERRAL_KEY,
  isEnrolledUser, isNotEligibleUser,
  readSession,
  writeSession
} from '../data/participants'
import { useParticipant } from '../context/ParticipantContext.jsx'
import { useEscapeToClose } from '../hooks/useEscapeToClose'
import { useFocusTrap } from '../hooks/useFocusTrap'
import DeferralLimit from '../components/enrollment/DeferralLimit.jsx'
import { AiSourceRow, CYCLES, CycleCards, SourceRow, SourceTable } from '../components/enrollment/DeferralFields.jsx'
import {
  amountIn,
  autoIncreaseMax,
  carried,
  convert,
  defaultInc,
  HALF_DOLLAR,
  limitCount,
  money0,
  moneyC,
  payOf,
  pct,
  rangeError,
  rateLimits,
  rateOf,
  round2,
  shareOf,
  snap,
  snapDown,
  startCap,
  wholeAmount
} from '../lib/deferral.js'
import { sourceConfig, SOURCE_CONFIG_EVENT, SOURCE_TEXT } from '../data/sourceConfig.js'

const PLAN_PRE = 6
const PLAN_ROTH = 2
export function DeferralEditor({
  embedded = false,
  showOptOut = true,
  saveLabel = 'Continue',
  onComplete,
  onCancel
}) {
  const { participant } = useParticipant()
  const notEligible = isNotEligibleUser(participant)
  // #85: opting out only applies to someone already enrolled (e.g. auto
  // enrolled) -- not to a participant who is enrolling for the first time.
  // Prototype only: a long list of extra % sources, not saved with the election.
  const canOptOut = showOptOut && !notEligible && isEnrolledUser(participant)
  const savedDeferral = useMemo(() => readSession(DEFERRAL_KEY), [])
  const savedAi = useMemo(() => readSession(AUTO_INCREASE_KEY), [])

  // Story 308511: each source's contribution type comes from the Admin portal
  // (Dollar / Percentage / Both), so there is no global %/$ toggle any more.
  const [cfg, setCfg] = useState(sourceConfig)
  useEffect(() => {
    const sync = () => {
      setCfg(sourceConfig())
      setStopped({})
      setSwitched(null)
    }
    window.addEventListener(SOURCE_CONFIG_EVENT, sync)
    return () => window.removeEventListener(SOURCE_CONFIG_EVENT, sync)
  }, [])
  // Admin fixes the unit, except on "Both" sources, where the participant picks.
  const [units, setUnits] = useState({ pre: savedDeferral?.units?.pre || '%', roth: savedDeferral?.units?.roth || '%' })
  const unitOf = (src) => (cfg[src].type === 'both' ? units[src] : cfg[src].type === 'dollar' ? '$' : '%')
  const isDollar = (src) => unitOf(src) === '$'
  const [preRate, setPre] = useState(Number.isFinite(+savedDeferral?.pre) ? +savedDeferral.pre : embedded ? PLAN_PRE : 0)
  const [rothRate, setRoth] = useState(Number.isFinite(+savedDeferral?.roth) ? +savedDeferral.roth : embedded ? PLAN_ROTH : 0)
  // Always a value the field can show, also right after Admin changes the unit.
  const [enteredIn, setEnteredIn] = useState({ pre: savedDeferral?.units?.pre || '%', roth: savedDeferral?.units?.roth || '%' })
  const inUnit = (src, rate) => (enteredIn[src] === unitOf(src) ? snap(rate, isDollar(src)) : convert(rate, cfg[src], isDollar(src)))
  const pre = inUnit('pre', preRate)
  const roth = inUnit('roth', rothRate)
  const [aiMode, setAiMode] = useState(() => {
    if (savedAi?.mode === 'do' || savedAi?.mode === 'skip') return savedAi.mode
    return embedded ? 'do' : ''
  })
  // Auto increase steps per source, in the unit they were set in: % or $.
  // Until one is set, the row shows a starting value that fits.
  const [aiSet, setAiSet] = useState(() => {
    if (!savedAi) return {}
    const unit = (src) => savedAi.units?.[src] || '%'
    // A source left out has no steps of its own to bring back.
    const saved = (src, inc, cap) => (savedAi.sources?.[src] === false ? null : { [src + unit(src)]: { inc: +(savedAi.amounts?.[src]?.inc ?? inc), ...(savedAi.amounts?.[src]?.own === false ? null : { cap: +(savedAi.amounts?.[src]?.cap ?? cap) }) } })
    return {
      ...saved('pre', savedAi.incPre ?? savedAi.inc ?? 1, savedAi.capPre ?? savedAi.cap ?? 10),
      ...saved('roth', savedAi.incRoth ?? 1, savedAi.capRoth ?? 10)
    }
  })
  const [cycle, setCycle] = useState(savedAi?.cycle && CYCLES[savedAi.cycle] ? savedAi.cycle : 'calendar')
  const [aiPickSet, setAiPick] = useState(savedAi?.pick ? true : null)
  const [aiSourcesSet, setAiSources] = useState(() => (savedAi?.pick && (savedAi.picked || savedAi.sources)) || null)
  // Auto increase can go up to the source's plan max, in whole % or $. A source
  // that is already there has nothing to increase, so it is left out.
  const rates = { pre, roth }
  // Money: what each takes from the whole paycheck.
  const share = (src, rate = rates[src]) => shareOf(rate, cfg[src], isDollar(src))
  const bothPct = !isDollar('pre') && !isDollar('roth')
  const combined = !isDollar('pre') || !isDollar('roth')
  const total = share('pre') + share('roth')
  // The shared 100%: how the sources count towards it depends on $ or % (limitCount).
  // With only dollars there is no shared total to check.
  const rowsIn = (unit) => ['pre', 'roth'].map((id) => ({ id, c: cfg[id], dollar: unit[id] === '$' }))
  const unitNow = { pre: unitOf('pre'), roth: unitOf('roth') }
  const rateIn = (id) => rates[id]
  // An amount over its own Max shows that error, and counts as the Max until it's fixed.
  const pointsOf = (count, r, rate = rateIn(r.id)) => count.points(Math.min(rate, rateLimits(r.c, r.dollar).max), r.c, r.dollar)
  const count = limitCount(rowsIn(unitNow))
  const counted = Object.fromEntries(rowsIn(unitNow).map((r) => [r.id, pointsOf(count, r)]))
  const barTotal = Object.values(counted).reduce((sum, p) => sum + p, 0)
  const aiMax = { pre: autoIncreaseMax(cfg.pre, isDollar('pre')), roth: autoIncreaseMax(cfg.roth, isDollar('roth')) }
  const aiFirst = { pre: wholeAmount(pre, isDollar('pre')) + 1, roth: wholeAmount(roth, isDollar('roth')) + 1 }
  // An auto increase amount as what it takes from the paycheck, and from the 100% limit.
  const aiShare = (src, amount) => share(src, rateOf(amount, isDollar(src)))
  const aiPoints = (src, amount) => count.points(rateOf(amount, isDollar(src)), cfg[src], isDollar(src))
  const aiFirstRate = { pre: aiPoints('pre', aiFirst.pre), roth: aiPoints('roth', aiFirst.roth) }
  const aiRoom = 100 + HALF_DOLLAR
  const aiAtMax = { pre: aiFirst.pre > aiMax.pre, roth: aiFirst.roth > aiMax.roth }
  const aiUsual = (src) => startCap(aiFirst[src] - 1, aiMax[src], isDollar(src))
  const aiUsualFits = !combined || aiPoints('pre', aiUsual('pre')) + aiPoints('roth', aiUsual('roth')) <= aiRoom
  const aiSteps = (src) => ({
    inc: defaultInc(isDollar(src)),
    cap: aiAtMax[src] ? aiMax[src] : aiUsualFits ? aiUsual(src) : aiFirst[src],
    ...aiSet[src + unitOf(src)]
  })
  const { inc: incPre, cap: capPre } = aiSteps('pre')
  const { inc: incRoth, cap: capRoth } = aiSteps('roth')
  // A “Stop at” the participant never set keeps following the deferral amount.
  const ownCap = (src) => aiSet[src + unitOf(src)]?.cap !== undefined
  const setAiStep = (src, patch) => {
    setAiSet((prev) => ({ ...prev, [src + unitOf(src)]: { ...prev[src + unitOf(src)], ...patch } }))
    setError('')
  }
  // Close to 100% there can be room for only one of them to grow. Then auto
  // increase starts with that one, instead of opening with both and an error.
  const aiOneOnly = combined && !aiAtMax.pre && !aiAtMax.roth && aiFirstRate.pre + aiFirstRate.roth > aiRoom
  const aiPick = aiPickSet ?? aiOneOnly
  const aiSources = aiSourcesSet || (aiOneOnly ? { pre: aiFirstRate.pre + counted.roth <= aiRoom, roth: aiFirstRate.pre + counted.roth > aiRoom } : { pre: true, roth: true })
  const aiIncludes = (src) => !aiAtMax[src] && (!aiPick || aiSources[src])
  const toggleAiSource = (src) => {
    setError('')
    setAiPick(true)
    setAiSources({ ...aiSources, [src]: !aiSources[src] })
  }
  const [error, setError] = useState('')
  const [lastEdited, setLastEdited] = useState('roth')
  const aiFullRef = useRef(null)
  const rowsRef = useRef(null)
  const [optOutOpen, setOptOutOpen] = useState(false)
  useEscapeToClose(optOutOpen, () => setOptOutOpen(false))
  const optOutTrapRef = useFocusTrap(optOutOpen)

  // Typed amounts stay as typed, and past 100% they show an error. Changing the unit or
  // the Admin setup lowers amounts to fit; this says why, by source.
  const [stopped, setStopped] = useState({})
  // A change of unit where the limits changed amounts too: what happened, and the
  // amounts as they were, for Undo.
  const [switched, setSwitched] = useState(null)
  const most = (room, min, dollar) => {
    const down = snapDown(Math.max(0, room), dollar)
    return down < min - 1e-6 ? 0 : down
  }
  const setRateOf = (src, rate, unit = unitOf(src)) => {
    setEnteredIn((prev) => ({ ...prev, [src]: unit }))
    if (src === 'pre') setPre(rate)
    else setRoth(rate)
  }
  const setSource = (src, val) => {
    setError('')
    setLastEdited(src)
    const dollar = isDollar(src)
    const typed = snap(rateOf(Math.max(0, +val || 0), dollar), dollar)
    setSwitched(null)
    setStopped({})
    setRateOf(src, typed)
  }
  // From the top down each source keeps what still fits in the 100%. `changed` holds
  // rates that differ from the current ones.
  const trimTo100 = (rows, changed = {}) => {
    const by = limitCount(rows)
    const kept = {}
    const notes = {}
    let left = 100
    rows.forEach((r) => {
      kept[r.id] = changed[r.id] ?? rateIn(r.id)
      if (pointsOf(by, r, kept[r.id]) > left + HALF_DOLLAR) {
        kept[r.id] = most(by.rate(left, r.c, r.dollar), rateLimits(r.c, r.dollar).min, r.dollar)
        notes[r.id] = `Changed to ${r.dollar ? money0(amountIn(kept[r.id], true)) : pct(kept[r.id])}, to stay within 100%.`
      }
      left -= pointsOf(by, r, kept[r.id])
    })
    return { kept, notes }
  }
  // Why an amount changed when it was carried over into another unit.
  const unitNote = (src, rate, unit) => {
    const dollar = unit === '$'
    const same = carried(rate, cfg[src], dollar)
    const next = convert(rate, cfg[src], dollar)
    if (Math.abs(next - same) <= 1e-6) return null
    return { [src]: `Changed to ${dollar ? money0(amountIn(next, true)) : pct(next)}, the ${next < same ? 'most' : 'least'} allowed in ${unit}.` }
  }
  // Amounts saved or entered under another Admin setup: the unit may have changed, and
  // together they can add up to more than 100%.
  useEffect(() => {
    const notes = {
      ...(enteredIn.pre !== unitNow.pre && unitNote('pre', preRate, unitNow.pre)),
      ...(enteredIn.roth !== unitNow.roth && unitNote('roth', rothRate, unitNow.roth))
    }
    if (!combined || barTotal <= 100 + HALF_DOLLAR) {
      setStopped(notes)
      return
    }
    const { kept, notes: trims } = trimTo100(rowsIn(unitNow))
    setStopped({ ...notes, ...trims })
    setRateOf('pre', kept.pre)
    setRateOf('roth', kept.roth)
  }, [cfg])
  // "Both" sources: the amount is carried over into the unit picked. With the last $
  // gone the percentages are added up, so they are trimmed to 100%.
  const setUnit = (src, unit) => {
    setError('')
    setLastEdited(src)
    setUnits((prev) => ({ ...prev, [src]: unit }))
    const dollar = unit === '$'
    // Undo, or switched straight back: nothing was edited, so the amounts return.
    setSwitched(null)
    if (switched?.src === src) {
      setRateOf('pre', switched.pre, switched.units.pre)
      setRateOf('roth', switched.roth, switched.units.roth)
      setStopped({})
      return
    }
    const next = convert(rates[src], cfg[src], dollar)
    const own = unitNote(src, rates[src], unit)
    const { kept, notes: trims } = trimTo100(rowsIn({ ...unitNow, [src]: unit }), { [src]: next })
    const notes = { ...own, ...trims }
    const changed = Object.keys(notes).length
    if (changed) {
      const text = `Switching to ${unit} changed ${changed} amount${changed > 1 ? 's' : ''} to fit the limits.`
      setSwitched({ src, text, units: unitNow, pre, roth })
    }
    setStopped(notes)
    setRateOf('pre', kept.pre, src === 'pre' ? unit : unitNow.pre)
    setRateOf('roth', kept.roth, src === 'roth' ? unit : unitNow.roth)
  }

  const resetForm = () => {
    setRateOf('pre', 0)
    setRateOf('roth', 0)
    setStopped({})
    setSwitched(null)
    setAiSet({})
    setAiPick(null)
    setAiSources(null)
    setError('')
  }

  const maxPre = rateLimits(cfg.pre, isDollar('pre')).max
  const maxRoth = rateLimits(cfg.roth, isDollar('roth')).max
  const preOverMax = pre > maxPre + HALF_DOLLAR
  const rothOverMax = roth > maxRoth + HALF_DOLLAR
  const overMax = preOverMax || rothOverMax
  const showBar = combined
  const over = showBar && barTotal > 100 + HALF_DOLLAR
  const outOfRange = Boolean(rangeError(pre, cfg.pre, isDollar('pre')) || rangeError(roth, cfg.roth, isDollar('roth')))
  // The "keep this rate" text is in money, which holds for $ and %.
  const elected = `${moneyC(payOf(total))} per paycheck`
  // Past 100% the message sits under the amount typed last, with what still fits.
  const overText = (src) => {
    if (!over || src !== lastEdited) return ''
    const beside = src === 'pre' ? 'roth' : 'pre'
    const dollar = isDollar(src)
    const { min, max } = rateLimits(cfg[src], dollar)
    const fits = Math.min(snapDown(count.rate(100 - counted[beside], cfg[src], dollar), dollar), max)
    if (fits < min) return `Goes over 100%. Lower ${cfg[beside].name} first`
    return `Goes over 100%. Enter ${dollar ? money0(amountIn(fits, true)) : pct(fits)} or less`
  }
  const barOver = barTotal > 100 + HALF_DOLLAR
  // The bar: how much of the 100% is used, as typed, so an amount over its own Max
  // counts in full here. Left out when every source is in $.
  const barSum = rowsIn(unitNow).reduce((sum, r) => sum + count.points(rateIn(r.id), r.c, r.dollar), 0)
  const sumOver = barSum > 100 + HALF_DOLLAR
  const barFull = !sumOver && 100 - barSum < HALF_DOLLAR
  const barGap = Math.abs(100 - barSum)
  // Over 100%, the red part is what the source typed last takes of the bar.
  const lastRow = rowsIn(unitNow).find((r) => r.id === (lastEdited || 'roth'))
  const limit = {
    total: barSum,
    within: Math.max(0, barSum - count.points(rateIn(lastRow.id), lastRow.c, lastRow.dollar)),
    // The tick means all is well, so every amount must be valid too.
    status: sumOver ? 'over' : barFull && !outOfRange ? 'full' : 'ok',
    text: `${moneyC(payOf(total))} per paycheck in all`,
    leftText: barFull ? '100% used' : `${barGap < 0.05 ? 'Under 0.1%' : pct(barGap)} ${sumOver ? 'exceeded' : 'left'}`
  }
  const usingPlan = bothPct && pre === PLAN_PRE && roth === PLAN_ROTH
  const skipping = aiMode === 'skip'
  const usingAi = aiMode === 'do'
  const cy = CYCLES[cycle]
  const capBad = (src, cap, rate) => aiIncludes(src) && (cap <= amountIn(rate, isDollar(src)) || cap > aiMax[src])
  const aiCapInvalid = capBad('pre', capPre, pre) || capBad('roth', capRoth, roth)
  // Where the total ends up once auto increase is done.
  const aiSum = (aiIncludes('pre') ? aiPoints('pre', capPre) : counted.pre) + (aiIncludes('roth') ? aiPoints('roth', capRoth) : counted.roth)
  // The deferral amounts are fixed first, so auto increase adds no second message.
  const aiOver = combined && !over && !aiCapInvalid && aiSum > 100 + HALF_DOLLAR
  // Limits are whole numbers, so just under 100% there may be no limit that fits.
  const aiCanGrow = {
    pre: !aiAtMax.pre && (!combined || aiFirstRate.pre + counted.roth <= aiRoom),
    roth: !aiAtMax.roth && (!combined || aiFirstRate.roth + counted.pre <= aiRoom)
  }
  const aiNone = !over && !outOfRange && !aiCanGrow.pre && !aiCanGrow.roth
  // False when even the lowest limits go past 100%, so only fewer sources can help.
  const aiLowerHelps =
    (aiIncludes('pre') ? aiFirstRate.pre : counted.pre) + (aiIncludes('roth') ? aiFirstRate.roth : counted.roth) <= aiRoom
  const aiGrowName = aiCanGrow.pre && aiCanGrow.roth ? 'only one source' : `only ${cfg[aiCanGrow.pre ? 'pre' : 'roth'].name}`
  const aiFix = aiLowerHelps
    ? `Lower a “Stop at” amount${aiPick ? '' : ', or use “Choose sources” to increase only one'}.`
    : aiPick
      ? `Select ${aiGrowName} above.`
      : `Use “Choose sources” to increase ${aiGrowName}.`

  const saveDeferral = (optedOut = false) => {
    const toPct = (src, amount) => round2(aiShare(src, amount))
    const asPct = { incPre: toPct('pre', incPre), capPre: toPct('pre', capPre), incRoth: toPct('roth', incRoth), capRoth: toPct('roth', capRoth) }
    writeSession(DEFERRAL_KEY, {
      mode: optedOut ? 'optout' : usingPlan ? 'plan' : 'custom',
      optedOut,
      unit: '%',
      units: { pre: unitOf('pre'), roth: unitOf('roth') },
      pre: optedOut ? 0 : pre,
      roth: optedOut ? 0 : roth,
      aftertax: 0,
      // The same as % of the whole paycheck, for screens that estimate from one number.
      shares: optedOut ? { pre: 0, roth: 0 } : { pre: round2(share('pre')), roth: round2(share('roth')) },
      total: optedOut ? 0 : total
    })
    writeSession(AUTO_INCREASE_KEY, {
      skipped: optedOut || skipping || !usingAi,
      mode: optedOut ? 'skip' : aiMode || 'skip',
      cycle,
      pick: aiPick,
      sources: { pre: aiIncludes('pre'), roth: aiIncludes('roth') },
      // What was ticked, kept apart from a source left out for being at its max.
      picked: aiSources,
      units: { pre: unitOf('pre'), roth: unitOf('roth') },
      amounts: { pre: { inc: incPre, cap: capPre, own: ownCap('pre') }, roth: { inc: incRoth, cap: capRoth, own: ownCap('roth') } },
      ...asPct,
      inc: asPct.incPre,
      cap: asPct.capPre,
      startRate: optedOut ? 0 : total
    })
  }

  // 0 in every source is not a deferral. The first field says so too, as it gets the focus.
  const noAmount = `Enter an amount for at least one source.${canOptOut ? ' To stop contributing, use Opt out instead.' : ''}`
  // An amount already marked in red. A choice not made yet still says so on press.
  const hasError = over || outOfRange || (showBar && sumOver) || (usingAi && (aiCapInvalid || aiOver))
  const continueEnrollment = () => {
    if (over || outOfRange) {
      setError('Fix the amount marked in red above first.')
      rowsRef.current?.querySelector('[aria-invalid="true"]')?.focus()
      return
    }
    if (!rowsIn(unitNow).some((r) => rateIn(r.id) > 0)) {
      setError(noAmount)
      rowsRef.current?.querySelector('input')?.focus()
      return
    }
    if (!aiMode) {
      setError('Choose whether to use auto increase before you continue.')
      return
    }
    if (usingAi && aiNone) {
      setError('Turn off auto increase or lower a deferral above first.')
      aiFullRef.current?.focus()
      return
    }
    if (usingAi && !aiIncludes('pre') && !aiIncludes('roth')) {
      setError('Select at least one source for auto increase.')
      return
    }
    if (usingAi && aiCapInvalid) {
      setError('Fix the “Stop at” amount above first.')
      return
    }
    if (usingAi && aiOver) {
      setError('Fix auto increase above first.')
      return
    }
    saveDeferral(false)
    onComplete?.(false)
  }

  const confirmOptOut = () => {
    saveDeferral(true)
    setOptOutOpen(false)
    onComplete?.(true)
  }

  const sourceRow = (src) => (
    <SourceRow
      key={src}
      label={cfg[src].name}
      {...SOURCE_TEXT[src]}
      cfg={cfg[src]}
      rate={rates[src]}
      overText={overText(src) || (src === 'pre' && error === noAmount ? 'Enter an amount here or in another source' : '')}
      stopText={stopped[src]}
      notice={switched?.src === src ? switched.text : ''}
      onUndo={() => setUnit(src, switched.units[src])}
      unit={unitOf(src)}
      onUnit={(u) => setUnit(src, u)}
      onChange={(v) => setSource(src, v)}
    />
  )

  const autoIncrease = (
    <div className="ai-block" id="auto-increase">
        <h3 className="section-title">Auto increase</h3>
        <p className="section-sub">
          Save a little more each year, automatically.
        </p>

        <div className="choice-list" role="radiogroup" aria-label="Auto increase">
          <button
            type="button"
            className={`choice${aiMode === 'do' ? ' on' : ''}`}
            role="radio"
            aria-checked={aiMode === 'do'}
            onClick={() => {
              setAiMode('do')
              setError('')
            }}
          >
            <span className="choice-dot" aria-hidden="true" />
            <span>
              <b>Use auto increase</b>
              <small>{aiNone ? 'Nothing left to increase.' : 'Raise my amount every year.'}</small>
            </span>
          </button>
          <button
            type="button"
            className={`choice${aiMode === 'skip' ? ' on' : ''}`}
            role="radio"
            aria-checked={aiMode === 'skip'}
            onClick={() => {
              setAiMode('skip')
              setError('')
            }}
          >
            <span className="choice-dot" aria-hidden="true" />
            <span>
              <b>Don&apos;t use auto increase</b>
              <small>Keep the same amount every year.</small>
            </span>
          </button>
        </div>

        {skipping && (
          <div className="warn">
            <div className="warn-head">
              <span className="warn-ico" aria-hidden="true"><Icon icon={faTriangleExclamation} size={20} /></span>
              <div>
                <h4>Keep the current deferral rate</h4>
                <p>
                  This means the elected deferral
                  {/* No figure while the amounts above still need fixing. */}
                  {!over && !overMax && <> of <b>{elected}</b></>}{' '}
                  will remain the same each year unless edited.
                </p>
              </div>
            </div>
            <button type="button" className="warn-switch" onClick={() => setAiMode('do')}>
              Use auto increase instead
            </button>
          </div>
        )}

        {usingAi && aiNone && (
          <div className="warn ai-full" ref={aiFullRef} tabIndex={-1} role="group" aria-labelledby="ai-full-title">
            <div className="warn-head">
              <span className="warn-ico" aria-hidden="true"><Icon icon={faTriangleExclamation} size={20} /></span>
              <div>
                <h4 id="ai-full-title">There&apos;s nothing left to increase</h4>
                <p>
                  {combined && barTotal >= 99 - 1e-9
                    ? `The deferral is already ${pct(barTotal)}${barFull ? '' : ', too close to the 100% limit'}. To use auto increase, lower ${cfg.pre.name} or ${cfg.roth.name} above. To keep ${pct(barTotal)}, turn it off.`
                    : `Both sources are already at or close to their own limits. To use auto increase, lower ${cfg.pre.name} or ${cfg.roth.name} above. To keep these amounts, turn it off.`}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="warn-switch"
              onClick={(e) => {
                e.currentTarget.closest('.ai-block').querySelectorAll('.choice')[1].focus()
                setAiMode('skip')
                setError('')
              }}
            >
              Turn off auto increase
            </button>
          </div>
        )}

        {usingAi && !aiNone && (
          <div className="ai-setup">
            <CycleCards value={cycle} onChange={setCycle} />

            <div className="ai-source-pick">
              <span>
                {aiPick ? 'Select the sources to increase automatically.' : 'Auto increase applies to all sources.'}
              </span>
              <label className={`inv-toggle${aiPick ? ' on' : ''}`}>
                <input
                  type="checkbox"
                  checked={aiPick}
                  onChange={() => {
                    setAiPick(!aiPick)
                    setError('')
                  }}
                />
                <span className="switch" aria-hidden="true" />
                Choose sources
              </label>
            </div>
            <div className="ai-source-table">
              <div className="ai-row head">
                <span>Source</span>
                <span>Increase by</span>
                <span>Stop at</span>
              </div>
              <AiSourceRow
                label={cfg.pre.name}
                pickable={aiPick}
                included={aiIncludes('pre')}
                onToggle={() => toggleAiSource('pre')}
                current={amountIn(pre, isDollar('pre'))}
                unit={unitOf('pre')}
                inc={incPre}
                cap={capPre}
                capMax={aiMax.pre}
                atMax={aiAtMax.pre}
                planMax={amountIn(snapDown(maxPre, isDollar('pre')), isDollar('pre'))}
                onInc={(inc) => setAiStep('pre', { inc })}
                onCap={(cap) => setAiStep('pre', { cap })}
                nextLabel={cy.nextShort}
              />
              <AiSourceRow
                label={cfg.roth.name}
                pickable={aiPick}
                included={aiIncludes('roth')}
                onToggle={() => toggleAiSource('roth')}
                current={amountIn(roth, isDollar('roth'))}
                unit={unitOf('roth')}
                inc={incRoth}
                cap={capRoth}
                capMax={aiMax.roth}
                atMax={aiAtMax.roth}
                planMax={amountIn(snapDown(maxRoth, isDollar('roth')), isDollar('roth'))}
                onInc={(inc) => setAiStep('roth', { inc })}
                onCap={(cap) => setAiStep('roth', { cap })}
                nextLabel={cy.nextShort}
              />
            </div>
            {aiOver && (
              <p className="ai-over" role="alert">
                Together these would grow to {pct(aiSum) === '100%' ? 'just over 100%' : `${pct(aiSum)}, over the 100% limit`}. {aiFix}
              </p>
            )}
          </div>
        )}
    </div>
  )

  const actions = (
    <div className="enroll-narrow enroll-actions">
      {error && <p className="enroll-error" role="alert">{error}</p>}

      <div className="enroll-nav">
        <button className="btn btn-primary" type="button" disabled={hasError} onClick={continueEnrollment}>
          {saveLabel}
        </button>
        {onCancel && (
          <button className="btn btn-ghost" type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  )

  return (
    <div className={embedded ? 'enroll-embed enroll-simple' : 'detail-body enroll-simple'}>
          <div className="enroll-narrow">
            <div className="section-top">
              <div>
                <h3 className="section-title">{embedded ? 'Edit deferral' : 'Set my deferral rate'}</h3>
              </div>
              {canOptOut && (
                <button type="button" className="text-link optout-link" onClick={() => setOptOutOpen(true)}>
                  Opt out
                </button>
              )}
            </div>

            <div className="enroll-form" ref={rowsRef}>
              <div className="enroll-form-head">
                <div className="form-head-left">
                  <span>Deferral by source</span>
                </div>
                {showBar && <DeferralLimit {...limit} />}
                <button type="button" className="text-btn" onClick={resetForm}>
                  Reset
                </button>
              </div>
              <SourceTable>
                {['pre', 'roth'].map(sourceRow)}
              </SourceTable>
            </div>
          </div>
          {autoIncrease}
          {actions}

      {optOutOpen && (
        <div className="enroll-modal-bg" role="presentation" onClick={() => setOptOutOpen(false)}>
          <div
            ref={optOutTrapRef}
            className="enroll-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="optout-title"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <h4 id="optout-title">Are you sure you want to opt out?</h4>
            <p>
              If you opt out, deferrals from your paycheck will stop. You can enroll again later, but you may miss out on
              potential retirement savings growth and any available employer matching contributions.
            </p>
            <div className="enroll-modal-actions">
              <button type="button" className="btn btn-primary" onClick={confirmOptOut}>
                Confirm opt out
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setOptOutOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function safeReturn(value) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : ''
}

export default function Enrollment() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const returnTo = safeReturn(params.get('return'))
  return (
    <DeferralEditor
      saveLabel={returnTo ? 'Save changes' : 'Continue'}
      onComplete={() => navigate(returnTo || '/enrollment/investments')}
      onCancel={() => navigate(returnTo || '/')}
    />
  )
}
