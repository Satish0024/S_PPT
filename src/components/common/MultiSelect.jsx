import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from '../../lib/icons'
import { faChevronDown } from '@fortawesome/free-solid-svg-icons'

// Checkbox dropdown. Label it with `label`, or point `labelledBy` at a heading
// already on the page. `emptyLabel` is what an empty selection means: "All" for
// a filter, a prompt for a required choice.
export default function MultiSelect({
  label,
  labelledBy,
  emptyLabel = 'All',
  options,
  selected,
  onChange,
  getLabel = (o) => o,
  getSub,
  getKey = (o) => o
}) {
  const [open, setOpen] = useState(false)
  const ownId = useId()
  const labelId = labelledBy || ownId
  const valueId = `${ownId}-value`
  const ref = useRef(null)

  const allChecked = options.length > 0 && selected.length === options.length
  const summary = selected.length === 0 ? emptyLabel : allChecked && emptyLabel === 'All' ? 'All' : selected.length === 1 ? getLabel(selected[0]) : `${selected.length} selected`

  const toggle = (key) => {
    onChange(selected.some((s) => getKey(s) === key) ? selected.filter((s) => getKey(s) !== key) : [...selected, options.find((o) => getKey(o) === key)])
  }
  const toggleAll = () => onChange(allChecked ? [] : [...options])

  // Close on outside click - use mousedown to catch before any focus change
  useEffect(() => {
    if (!open) return
    const handleOutsideClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false)
      }
    }
    // Use mousedown instead of click to fire before focus changes
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [open])

  // Close on Escape
  useEffect(() => {
    if (!open) return
    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [open])

  return (
    <div className="multi-select" ref={ref}>
      {label && (
        <span className="field-label" id={labelId}>
          {label}
        </span>
      )}
      <button
        type="button"
        className="multi-select-btn"
        aria-labelledby={`${labelId} ${valueId}`}
        aria-expanded={open}
        aria-haspopup="listbox"
        data-empty={selected.length === 0 || undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <span id={valueId}>{summary}</span>
        <Icon icon={faChevronDown} size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="multi-select-menu" role="listbox" aria-labelledby={labelId}>
          <label className="multi-select-row all">
            <input type="checkbox" checked={allChecked} onChange={toggleAll} />
            Select All
          </label>
          {options.map((opt) => {
            const key = getKey(opt)
            return (
              <label className="multi-select-row" key={key}>
                <input type="checkbox" checked={selected.some((s) => getKey(s) === key)} onChange={() => toggle(key)} />
                <span>
                  <b>{getLabel(opt)}</b>
                  {getSub ? <small>{getSub(opt)}</small> : null}
                </span>
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}
