import { Icon } from '../../lib/icons'
import { faCircleInfo, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'

const ICONS = { info: faCircleInfo, warning: faTriangleExclamation, error: faTriangleExclamation }

// CORE Inline Message (.cds-inline-message): a plain icon + text line. Use
// .inline-alert when it needs a box. Pass role={null} inside a control.
export default function InlineMessage({ tone = 'info', role = 'status', children }) {
  return (
    <span className={`cds-inline-message cds-inline-message--${tone}`} role={role}>
      <span className="cds-inline-message__icon" aria-hidden="true">
        <Icon icon={ICONS[tone]} size={14} />
      </span>
      <span className="cds-inline-message__text">{children}</span>
    </span>
  )
}
