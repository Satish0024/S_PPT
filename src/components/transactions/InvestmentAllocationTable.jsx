import { Fragment, useId, useState } from 'react'
import InlineMessage from '../common/InlineMessage.jsx'
import InputGroup from '../common/InputGroup.jsx'
import { competingFundsFor, formatMoney, targetAmount, targetTotal } from '../../data/transactions.js'
import FundDetailDialog from '../common/FundDetailDialog.jsx'

const formatPct = (value) => `${(+value || 0).toFixed(2)}%`

// Current-holding vs after-rebalance grid, in the CORE Data Table look.
// `editable` drives whether the target percentage is an input (source
// selection) or plain text (summary).
export default function InvestmentAllocationTable({ rows, sourceTotal, afterLabel, editable, onChangePct }) {
  const [openFund, setOpenFund] = useState(null)
  const noteId = useId()
  const currentPctTotal = rows.reduce((sum, r) => sum + (r.pct || 0), 0)
  const currentAmountTotal = rows.reduce((sum, r) => sum + (r.amount || 0), 0)
  const afterPctTotal = targetTotal(rows)
  const afterAmountTotal = rows.reduce((sum, r) => sum + targetAmount(r, sourceTotal), 0)
  const totalsMatch = afterPctTotal === 100

  return (
    <div>
      <div className="table-wrap">
        <table className="rb-table rb-alloc">
          <colgroup>
            <col className="rb-col-name" />
            <col className="rb-col-units" />
            <col className="rb-col-pct" />
            <col className="rb-col-amount" />
            <col className="rb-col-units" />
            <col className="rb-col-pct" />
            <col className="rb-col-amount" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" rowSpan={2} className="rb-name">
                Investments
              </th>
              <th scope="colgroup" colSpan={3} className="rb-group">
                Current holding
              </th>
              <th scope="colgroup" colSpan={3} className="rb-group rb-split">
                {afterLabel}
              </th>
            </tr>
            <tr>
              <th scope="col" className="num">Units</th>
              <th scope="col" className="num">Percentage</th>
              <th scope="col" className="num">Amount</th>
              <th scope="col" className="num rb-split">Units</th>
              <th scope="col" className="num">Percentage</th>
              <th scope="col" className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const afterAmount = targetAmount(r, sourceTotal)
              const afterUnits = r.nav ? afterAmount / r.nav : 0
              // A transfer-in is restricted when it would raise a fund's
              // allocation while the participant also holds a fund from the
              // same competing group — the prospectus treats them as
              // duplicative, so money can't move into one at the expense of
              // reducing exposure that's meant to stay diversified.
              const heldCompetitors =
                editable && +r.afterPct > +r.pct
                  ? competingFundsFor(r.name).filter((name) => rows.some((other) => other.name === name && other.pct > 0))
                  : []
              const restricted = heldCompetitors.length > 0
              // Striped by row index, so a message row keeps its fund's stripe.
              const stripe = i % 2 ? 'rb-alt' : ''
              const messageId = `${noteId}-${r.id}`
              return (
                <Fragment key={r.id}>
                  <tr className={restricted ? `${stripe} rb-has-note` : stripe}>
                    <td className="rb-name">
                      <button type="button" className="text-link fund-link" onClick={() => setOpenFund(r)}>
                        {r.name}
                      </button>
                      <span className="rb-nav">NAV {formatMoney(r.nav)}</span>
                    </td>
                    <td className="num">{r.units.toFixed(2)}</td>
                    <td className="num">{formatPct(r.pct)}</td>
                    <td className="num">{formatMoney(r.amount)}</td>
                    <td className="num rb-split">{afterUnits.toFixed(2)}</td>
                    <td className="num">
                      {editable ? (
                        <InputGroup
                          className="rb-pct"
                          suffix="%"
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`${afterLabel} percentage for ${r.name}`}
                          aria-invalid={restricted || undefined}
                          aria-describedby={restricted ? messageId : undefined}
                          value={r.afterPct}
                          onChange={(e) => onChangePct(r.id, e.target.value)}
                        />
                      ) : (
                        formatPct(r.afterPct)
                      )}
                    </td>
                    <td className="num">{formatMoney(afterAmount)}</td>
                  </tr>
                  {restricted && (
                    <tr className={`${stripe} rb-note-row`}>
                      <td colSpan={7} id={messageId}>
                        <InlineMessage tone="error" role={null}>
                          Transfer in is restricted as it is a competing fund of Investment(s) - {heldCompetitors.join(', ')}
                        </InlineMessage>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="rb-name">Total</th>
              <td />
              <td className="num">{Math.round(currentPctTotal)}%</td>
              <td className="num">{formatMoney(currentAmountTotal)}</td>
              <td className="rb-split" />
              <td className={`num${totalsMatch ? '' : ' rb-off'}`}>{afterPctTotal}%</td>
              <td className="num">{formatMoney(afterAmountTotal)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {editable && !totalsMatch && (
        <p className="rb-table-msg">
          <InlineMessage tone="error" role="alert">
            Target percentages must add up to 100%. Currently {afterPctTotal}%.
          </InlineMessage>
        </p>
      )}
      {openFund && (
        <FundDetailDialog
          name={openFund.name}
          onClose={() => setOpenFund(null)}
          fields={[
            { label: 'NAV', value: formatMoney(openFund.nav) },
            { label: 'Current units', value: openFund.units?.toFixed(2) },
            { label: 'Current percentage', value: formatPct(openFund.pct) },
            { label: 'Current amount', value: formatMoney(openFund.amount) }
          ]}
        />
      )}
    </div>
  )
}
