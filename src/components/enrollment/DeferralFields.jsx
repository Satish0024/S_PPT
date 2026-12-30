import { useId, useState } from 'react'
import { Icon } from '../../lib/icons'
import { faCalendar, faLandmark, faUser } from '@fortawesome/free-solid-svg-icons'
import { FieldTip } from '../common/Field.jsx'
import InlineMessage from '../common/InlineMessage.jsx'
import InputGroup from '../common/InputGroup.jsx'
import ToggleGroup from '../common/ToggleGroup.jsx'
import { amountIn, limitsText, money0, pct, rangeError } from '../../lib/deferral.js'

export const CYCLES = {
  calendar: { title: 'Calendar year', nextLabel: 'January 1, 2027', nextShort: 'Jan 1, 2027' },
  participant: { title: 'Plan participant date', nextLabel: 'August 15, 2027', nextShort: 'Aug 15, 2027' },
  planyear: { title: 'Plan year', nextLabel: 'April 1, 2027', nextShort: 'Apr 1, 2027' }
}

export function CycleCards({ value, onChange }) {
  return (
    <div className="cycle-block">
      <div className="cycle-h">When to increase</div>
      <div className="cycle-cards" role="radiogroup" aria-label="When to increase">
        {[
          ['calendar', 'Calendar year', 'Every January 1', 'Next: Jan 1, 2027', faCalendar],
          ['participant', 'Plan participant date', 'On your enrollment date', 'Next: Aug 15, 2027', faUser],
          ['planyear', 'Plan year', 'Every April 1', 'Next: Apr 1, 2027', faLandmark]
        ].map(([id, title, sub, next, icon]) => (
          <button
            key={id}
            type="button"
            className={`cycle-card${value === id ? ' on' : ''}`}
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
          >
            <Icon icon={icon} size={18} />
            <span>
              <b>{title}</b>
              <small>{sub}</small>
              <em>{next}</em>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

// Text is kept locally while typing (so "1." or an empty field don't snap
// back); the number is pushed up on every change.
function SourceInput({ value, onCommit, ...props }) {
  const [draft, setDraft] = useState(null)
  return (
    <InputGroup
      {...props}
      value={draft ?? String(value)}
      onFocus={(e) => {
        setDraft(String(value))
        e.target.select()
      }}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const v = e.target.value.replace(/[^0-9.]/g, '').replace(/^0+(?=\d)/, '')
        // The amount kept, when what was typed doesn't fit.
        const kept = onCommit(v)
        setDraft(kept === undefined ? v : String(kept))
      }}
    />
  )
}

// Style guide Data Table with two columns: the source, and the field for it.
export function SourceTable({ children }) {
  return (
    <table className="src-table" aria-label="Deferral by source">
      <thead>
        <tr>
          <th scope="col">Source</th>
          <th scope="col" className="src-in"><span>Your deferral</span></th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

// One deferral source on two lines: its name over the pay it comes from, the field over its limits.
// Story 308511: the Admin portal's contribution type decides the field -- Dollar ($),
// Percentage (%) or Both (the participant picks). A % is of the source's own pay
// (cfg.pay). An amount outside the plan's Min and Max, or one that goes past the
// shared 100% (`overText`), shows the error in place of the limits.
// stopText: says why a change of unit or Admin setup changed the amount.
// notice: what a change of unit did to the amounts, in a row of its own with Undo.
export function SourceRow({ label, short, help, cfg, rate, overText, unit, onUnit, onChange, stopText, notice, onUndo }) {
  const dollar = unit === '$'
  const noteId = useId()
  const error = rangeError(rate, cfg, dollar) || overText
  return (
    <>
      <tr>
        <th scope="row">
          <span className="src-name">
            {label} {help && <FieldTip tooltip={help} id={`src-tip-${label}`} />}
          </span>
          {short && <span className="src-sub">{short}</span>}
        </th>
        <td className="src-in">
          <div className="src-ctl">
            {cfg.type === 'both' && <UnitToggle name={label} value={unit} onChange={onUnit} />}
            <SourceInput
              key={unit}
              prefix={dollar ? '$' : undefined}
              suffix={dollar ? undefined : '%'}
              value={amountIn(rate, dollar)}
              aria-label={dollar ? `${label} deferral in dollars per paycheck` : `${label} deferral percentage`}
              aria-describedby={noteId}
              aria-invalid={error ? true : undefined}
              onCommit={onChange}
            />
          </div>
          <span id={noteId} className={`src-sub${error ? ' err' : stopText ? ' stop' : ''}`} role={error || stopText ? 'alert' : undefined}>
            {error || stopText || limitsText(cfg, dollar)}
          </span>
        </td>
      </tr>
      {notice && (
        <tr className="src-note-row">
          <td colSpan={2}>
            <InlineMessage>
              {notice}{' '}
              <button
                type="button"
                className="text-link"
                onClick={(e) => {
                  // This button goes away, so focus moves to the unit that comes back.
                  e.currentTarget.closest('tr').previousElementSibling.querySelector('.src-unit [aria-pressed="false"]').focus()
                  onUndo()
                }}
              >
                Undo
              </button>
            </InlineMessage>
          </td>
        </tr>
      )}
    </>
  )
}

// Shown only when Admin set the source to "Both". It sits right beside the
// field it changes, outside it, so the whole field is left for the amount.
export function UnitToggle({ name, value, onChange }) {
  return (
    <ToggleGroup
      className="src-unit"
      label={`${name} contribution type`}
      value={value}
      onChange={onChange}
      options={[
        { value: '$', label: '$', ariaLabel: 'Dollar amount per paycheck' },
        { value: '%', label: '%', ariaLabel: 'Percentage of the pay for this source' }
      ]}
    />
  )
}

// Keeps what is typed while typing; an empty box goes back to the last number.
function StepInput({ value, onCommit, ...props }) {
  const [draft, setDraft] = useState(null)
  return (
    <input
      type="number"
      {...props}
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value)
        if (+e.target.value > 0) onCommit(Math.round(+e.target.value))
      }}
      onBlur={() => setDraft(null)}
    />
  )
}

// Everything here is in the source's own unit: whole % of its pay, or whole $ per paycheck.
export function AiSourceRow({ label, current, unit, inc, cap, capMax, atMax, planMax, onInc, onCap, nextLabel, pickable, included = true, onToggle }) {
  const dollar = unit === '$'
  const show = dollar ? money0 : pct
  const word = dollar ? 'dollars' : 'percent'
  const capMin = Math.min(capMax, Math.floor(current + 1e-9) + 1)
  const capInvalid = included && (cap <= current || cap > capMax)
  const nextPct = current >= cap ? current : Math.min(cap, current + inc)
  const meta = (
    <span>
      <b>{label}</b>
      <small>
        {included
          ? `Now ${show(current)} · next ${show(nextPct)} on ${nextLabel}`
          : atMax
            ? `${planMax - current > 0.05 ? 'Too close to' : 'Already at'} the plan maximum of ${show(planMax)}, so it can't increase`
            : 'Not included in auto increase'}
      </small>
    </span>
  )
  return (
    <div className={`ai-row${included ? '' : ' off'}`}>
      {pickable ? (
        <label className="ai-source pickable">
          <input type="checkbox" checked={included} disabled={atMax} onChange={onToggle} aria-label={`Include ${label} in auto increase`} />
          {meta}
        </label>
      ) : (
        <span className="ai-source">{meta}</span>
      )}
      <span className="ai-inc-wrap">
      <small className="ai-label" aria-hidden="true">Increase by</small>
      <span className="sval">
        {dollar && <span className="pct pre">$</span>}
        <StepInput
          disabled={!included}
          value={inc}
          min={1}
          max={dollar ? 500 : 5}
          onCommit={(n) => onInc(Math.min(dollar ? 500 : 5, Math.max(1, n)))}
          aria-label={`${label} auto increase amount (${word})`}
        />
        {!dollar && <span className="pct">%</span>}
      </span>
      </span>
      {/* #84: the max limit must be above this source's deferral rate. Typed
          values are kept (not silently snapped up) and an inline error explains
          what's wrong; it also re-checks if the deferral rate is raised later. */}
      <span className="ai-cap-wrap">
        <small className="ai-label" aria-hidden="true">Stop at</small>
        <span className="sval">
          {dollar && <span className="pct pre">$</span>}
          <StepInput
            className={capInvalid ? 'invalid' : ''}
            disabled={!included}
            value={cap}
            min={capMin}
            max={capMax}
            onCommit={onCap}
            aria-label={`${label} auto increase cap (${word})`}
            aria-invalid={capInvalid}
            aria-describedby={included ? `${label}-cap-note` : undefined}
          />
          {!dollar && <span className="pct">%</span>}
        </span>
        {included && (
          <small id={`${label}-cap-note`} className={capInvalid ? 'ai-cap-error' : 'ai-cap-note'} role={capInvalid ? 'alert' : undefined}>
            {!capInvalid ? `Min ${show(capMin)} · Max ${show(capMax)}` : capMin === capMax ? `Enter ${show(capMax)}` : `Enter between ${show(capMin)} and ${show(capMax)}`}
          </small>
        )}
      </span>
    </div>
  )
}
