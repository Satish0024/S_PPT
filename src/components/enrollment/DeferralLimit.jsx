import { Icon } from '../../lib/icons'
import { faCircleCheck } from '@fortawesome/free-solid-svg-icons'

// The sources share 100%. A small bar beside Reset shows how much is used and what
// is left. Past 100% the bar is full and the part taken by the amount typed last is red.
// It is left out when every source is in $.
//
// total:    what the sources use of the 100%, summed
// within:   when over, what the other sources use, so the red part starts there
// status:   ok | full | over
// text:     the same in money, for screen readers
// leftText: what is left or exceeded, beside the bar
export default function DeferralLimit({ total, within, status, text, leftText }) {
  const over = status === 'over'
  const used = Math.min(100, over ? within : total)
  return (
    <div className={`dl is-${status}`} role="group" aria-label="Combined deferral limit">
      <div className="dl-bar" aria-hidden="true">
        <div className="dl-track">
          <span className="dl-seg" style={{ width: `${used}%` }} />
          {over && <span className="dl-seg over" style={{ width: `${100 - used}%` }} />}
        </div>
      </div>
      <span className="dl-left" role="status">
        {status === 'full' && <Icon icon={faCircleCheck} size={14} aria-hidden="true" />}
        {leftText}
        <span className="sr-only">, {text}</span>
      </span>
    </div>
  )
}
