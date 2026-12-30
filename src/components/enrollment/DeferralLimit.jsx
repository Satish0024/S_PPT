import { Icon } from '../../lib/icons'
import { faCircleCheck, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'

// The sources share 100%. A small bar beside Reset shows how much is used and what
// is left; past 100% it turns red. It is left out when every source is in $.
//
// total:    what the sources use of the 100%, summed
// status:   ok | full | over
// text:     the same in money, for screen readers
// leftText: what is left, beside the bar
export default function DeferralLimit({ total, status, text, leftText }) {
  // Over the limit the bar rescales, so the 100% mark moves in from the right edge.
  const scale = Math.max(100, total)
  const limitAt = (100 / scale) * 100
  const over = status === 'over'
  return (
    <div className={`dl is-${status}`} role="group" aria-label="Combined deferral limit">
      <div className="dl-bar" aria-hidden="true">
        <div className="dl-track">
          <span className="dl-seg" style={{ width: `${(total / scale) * 100}%` }} />
        </div>
        {over && <span className="dl-mark" style={{ left: `${limitAt}%` }} />}
      </div>
      <span className="dl-left" role="status">
        {status !== 'ok' && <Icon icon={over ? faTriangleExclamation : faCircleCheck} size={14} aria-hidden="true" />}
        {leftText}
        <span className="sr-only">, {text}</span>
      </span>
    </div>
  )
}
