import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../lib/icons'
import { faChevronDown, faLayerGroup } from '@fortawesome/free-solid-svg-icons'
import ConfirmDialog from '../common/ConfirmDialog.jsx'
import InlineMessage from '../common/InlineMessage.jsx'
import MultiSelect from '../common/MultiSelect.jsx'
import BuySellDetailsSlideover from './BuySellDetailsSlideover.jsx'
import InvestmentAllocationTable from './InvestmentAllocationTable.jsx'
import { LOST_CHANGES } from './TransferFlow.jsx'
import { planBalance, planVested } from '../../lib/accountSummary'
import { formatMoney, hasRestrictedTransfer, investmentsForSource, sourcesFor, targetTotal } from '../../data/transactions.js'

function sourceError(rows) {
  const total = targetTotal(rows)
  if (total !== 100) return `Target percentages must add up to 100%. Currently ${total}%.`
  if (hasRestrictedTransfer(rows)) return 'One or more investments are restricted.'
  return ''
}

export function blankRebalance() {
  return { selectedSources: [], allocations: {} }
}

// Two pages: source selection, then a read-only summary. Actions sit in the
// page header, so this flow has no step sidebar.
export default function RebalanceFlow({ mainRef, title, step, plan, form, set, onNext, onBack, onSubmit }) {
  const navigate = useNavigate()
  const [buySellFor, setBuySellFor] = useState(null)
  const [leaving, setLeaving] = useState(false)

  const isSummary = step === 'summary'
  const sources = sourcesFor(plan)
  const selected = sources.filter((s) => form.selectedSources.includes(s.id))
  const rowsFor = (source) => form.allocations[source.id] || []
  const ready = selected.length > 0 && selected.every((s) => !sourceError(rowsFor(s)))

  const selectSources = (next) =>
    set((f) => {
      // Seed a source the first time it's picked, starting the targets at the
      // current holding so the table opens balanced.
      const allocations = { ...f.allocations }
      next.forEach((s) => {
        if (!allocations[s.id]) allocations[s.id] = investmentsForSource(plan, s).map((r) => ({ ...r, afterPct: r.pct }))
      })
      return { selectedSources: next.map((s) => s.id), allocations }
    })

  const setPct = (sourceId, rowId, value) => {
    // Kept as typed text, so "012.5" is tidied to "12.5" and the field can be empty.
    const typed = value.replace(/^0+(?=\d)/, '').replace(/(\.\d\d)\d+$/, '$1')
    const afterPct = +typed > 100 ? '100' : +typed < 0 ? '0' : typed
    set((f) => ({
      allocations: {
        ...f.allocations,
        [sourceId]: f.allocations[sourceId].map((r) => (r.id === rowId ? { ...r, afterPct } : r))
      }
    }))
  }

  const cancel = () => (selected.length ? setLeaving(true) : navigate('/transactions'))

  const planStrip = (
    <section className="rb-plan" aria-label="Plan details">
      <div className="rb-plan-row">
        <div className="rb-plan-id">
          <p>Plan details</p>
          <p className="rb-plan-name" title={plan.name}>{plan.name}</p>
          <p>
            Plan ID {plan.meta?.match(/ID\s+(\S+)/i)?.[1] || plan.id} · Type {plan.type}
          </p>
        </div>
        <dl className="rb-plan-stats">
          <div>
            <dt>Plan balance</dt>
            <dd>{formatMoney(planBalance(plan))}</dd>
          </div>
          <div>
            <dt>Vested balance</dt>
            <dd>{formatMoney(planVested(plan))}</dd>
          </div>
        </dl>
      </div>
    </section>
  )

  const notionalNote = (
    <p className="rb-note">
      <InlineMessage role={null}>
        Balances as of {new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })}. Amounts are notional
        estimates and may change due to market fluctuations.
      </InlineMessage>
    </p>
  )

  const cards = (
    <div className="rb-cards">
      {selected.map((s) => (
        <SourceCard
          key={`${step}-${s.id}`}
          source={s}
          rows={rowsFor(s)}
          editable={!isSummary}
          onChangePct={(rowId, value) => setPct(s.id, rowId, value)}
          onBuySell={() => setBuySellFor(s)}
        />
      ))}
    </div>
  )

  return (
    <main ref={mainRef} className={`rb-page${isSummary ? ' rb-page--summary' : ''}`}>
      <header className="rb-head">
        <h1>{title}</h1>
        <div className="rb-actions">
          <button type="button" className="btn btn-secondary" onClick={cancel}>
            Cancel
          </button>
          {isSummary ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={onBack}>
                Previous
              </button>
              <button type="button" className="btn btn-primary" onClick={onSubmit}>
                Submit
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" disabled={!ready} onClick={onNext}>
              Next
            </button>
          )}
        </div>
      </header>

      {isSummary ? (
        <div className="rb-summary">
          <h2>Rebalance Request Summary</h2>
          <div className="rb-summary-card">
            {planStrip}
            <section className="rb-panel">
              <h2>Sources &amp; Investments</h2>
              {notionalNote}
              {cards}
            </section>
          </div>
        </div>
      ) : (
        <>
          {planStrip}
          <div className="rb-body">
            <h2>Source selection</h2>
            {notionalNote}
            <MultiSelect
              label="Select sources for Rebalancing"
              emptyLabel="Select sources"
              options={sources}
              selected={selected}
              onChange={selectSources}
              getKey={(s) => s.id}
              getLabel={(s) => s.name}
              getSub={(s) => formatMoney(s.amount)}
            />
            <h2 className="rb-inv-title">Investments</h2>
            <p className="rb-sub">Following investments will be rebalanced as indicated</p>
            {selected.length ? cards : (
              <div className="rb-empty">
                <span className="rb-empty-icon" aria-hidden="true">
                  <Icon icon={faLayerGroup} size={18} />
                </span>
                <p className="rb-empty-title">No sources selected</p>
                <p>Select at least one source to see its investments.</p>
              </div>
            )}
          </div>
        </>
      )}

      {buySellFor && (
        <BuySellDetailsSlideover
          sourceName={buySellFor.name}
          rows={rowsFor(buySellFor)}
          sourceTotal={buySellFor.amount}
          onClose={() => setBuySellFor(null)}
        />
      )}
      {leaving && <ConfirmDialog {...LOST_CHANGES} onConfirm={() => navigate('/transactions')} onCancel={() => setLeaving(false)} />}
    </main>
  )
}

function SourceCard({ source, rows, editable, onChangePct, onBuySell }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const error = sourceError(rows)

  return (
    <section className={`rb-card${open ? ' is-open' : ''}`}>
      <div className="rb-card-head">
        <h3>
          <button type="button" className="rb-card-toggle" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
            <span className="rb-card-text">
              <span className="rb-card-name">{source.name} Investments</span>
              <span className="rb-card-count">{String(rows.length).padStart(2, '0')}-Investment(s)</span>
              <InlineMessage tone="warning" role={null}>
                The below percentage reflects your current investment election for corresponding sources
              </InlineMessage>
              {/* The table shows its own error; repeat it here so a collapsed
                  card still explains why Next is unavailable. */}
              {error && !open && (
                <InlineMessage tone="error" role={null}>
                  {error}
                </InlineMessage>
              )}
            </span>
            <Icon icon={faChevronDown} size={14} className="rb-card-chevron" aria-hidden="true" />
          </button>
        </h3>
        <button type="button" className="text-link rb-card-link" onClick={onBuySell} aria-label={`View buy/sell details for ${source.name}`}>
          View buy/sell details
        </button>
      </div>
      <div id={panelId} className="rb-card-panel" hidden={!open}>
        <InvestmentAllocationTable
          rows={rows}
          sourceTotal={source.amount}
          afterLabel="After Rebalance"
          editable={editable}
          onChangePct={onChangePct}
        />
      </div>
    </section>
  )
}
