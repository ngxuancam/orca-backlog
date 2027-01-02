// Updating many issues at once: the bar under a table with ticked rows, and the sheet that sets
// their values. What it sends and when is in app.ts (`saveBatch`).
import { Fragment, h } from './vendor/preact.js'
import type { BatchValues, Option } from '../protocol.js'
import { badDate, badHours, batchProblem, type TableId } from './app.js'
import { Button, Callout, Checkbox, cx, Field, Notice, Select, Sheet, Spinner, useApp } from './ui.js'

const issues = (n: number) => `${n} issue${n === 1 ? '' : 's'}`

export function BatchBar({ table }: { table: TableId }) {
  const [s, app] = useApp()
  const count = app.selectedIn(table).length
  const { saving } = s.batch
  if (!count && !saving && s.notice?.place !== 'batch') return null
  return (
    <div class="batch-bar">
      <Notice place="batch" />
      {saving ? (
        <Fragment>
          <span class="batch-count">{`Updating ${saving.done} of ${saving.total}…`}</span>
          <Button size="sm" onClick={() => app.stopBatch()}>
            Stop
          </Button>
        </Fragment>
      ) : count ? (
        <Fragment>
          <span class="batch-count">{`${count} selected`}</span>
          <Button size="sm" variant="primary" icon="edit" onClick={() => void app.openBatch()}>
            Set values
          </Button>
          <Button size="sm" variant="ghost" onClick={() => app.clearSelection()}>
            Clear
          </Button>
        </Fragment>
      ) : null}
    </div>
  )
}

const KEEP = 'keep'
const NONE = 'none'

/** A choice that starts at "No change"; `none` names the choice that clears the field, where it can be. */
function BatchSelect({ name, label, options, none }: { name: keyof BatchValues; label: string; options: Option[]; none?: string }) {
  const [s, app] = useApp()
  const value = s.batch.values[name]
  return (
    <Select
      label={label}
      value={value === undefined ? KEEP : value || NONE}
      disabled={Boolean(s.batch.saving)}
      options={[{ value: KEEP, label: 'No change' }, ...(none ? [{ value: NONE, label: none }] : []), ...options]}
      onChange={(v) => app.setBatchValue(name, v === KEEP ? undefined : v === NONE ? '' : v)}
    />
  )
}

/** A date or hours: empty means no change, so clearing is its own tick. */
function BatchInput({ name, label, type }: { name: keyof BatchValues; label: string; type: 'date' | 'text' }) {
  const [s, app] = useApp()
  const value = s.batch.values[name]
  const saving = Boolean(s.batch.saving)
  const bad = type === 'date' ? badDate : badHours
  return (
    <div>
      <Field label={label}>
        <input
          class={cx('control', bad(value ?? '') && 'is-invalid')}
          // Preact 11 types each kind of input apart and takes no union of them.
          type={type as 'text'}
          inputMode={type === 'text' ? 'decimal' : undefined}
          aria-label={label}
          placeholder={value === '' ? 'Cleared' : 'No change'}
          value={value ?? ''}
          disabled={saving || value === ''}
          onInput={(e) => app.setBatchValue(name, (e.currentTarget as HTMLInputElement).value.trim() || undefined)}
        />
      </Field>
      <span class="batch-clear muted">
        <Checkbox label={`Clear ${label.toLowerCase()}`} checked={value === ''} disabled={saving} onChange={(on) => app.setBatchValue(name, on ? '' : undefined)} />
      </span>
    </div>
  )
}

export function BatchSheet() {
  const [s, app] = useApp()
  const { open, values, options, error, saving, failed } = s.batch
  const count = s.selection.keys.length
  const problem = batchProblem(values)
  return (
    <Sheet
      open={open}
      title={saving ? `Updating ${issues(saving.total)}` : `Set values on ${issues(count)}`}
      onClose={app.closeBatch}
      footer={
        <div class="row">
          <Button variant="primary" icon="check" disabled={Boolean(saving || problem) || !options || !count || !Object.keys(values).length} onClick={() => void app.saveBatch()}>
            {saving ? `Updating ${saving.done} of ${saving.total}…` : `Update ${issues(count)}`}
          </Button>
          {saving ? (
            <Button onClick={() => app.stopBatch()}>Stop</Button>
          ) : (
            <Button variant="ghost" onClick={app.closeBatch}>
              Cancel
            </Button>
          )}
        </div>
      }
    >
      <div class="stack">
        {error ? <Callout tone="danger">{error}</Callout> : null}
        {!options ? (
          error ? null : (
            <Spinner label="Loading statuses and members" />
          )
        ) : (
          <Fragment>
            {s.batch.projects.includes(',') ? <div class="muted small">The issues are in several projects: only statuses and members they all have are listed.</div> : null}
            <div class="filter-grid">
              <BatchSelect name="statusId" label="Status" options={options.statuses} />
              <BatchSelect name="resolutionId" label="Resolution" options={options.resolutions} none="None" />
              <BatchSelect name="assigneeId" label="Assignee" options={options.users} none="Unassigned" />
              <BatchInput name="startDate" label="Start date" type="date" />
              <BatchInput name="dueDate" label="Due date" type="date" />
              <BatchInput name="estimatedHours" label="Estimated hours" type="text" />
              <BatchInput name="actualHours" label="Actual hours" type="text" />
            </div>
          </Fragment>
        )}
        {problem ? <div class="notice tone-danger">{problem}</div> : null}
        {failed.length ? (
          <Callout tone="danger" title={`${issues(failed.length)} not updated (still selected)`}>
            <ul class="batch-failed">
              {failed.map((f) => (
                <li key={f.key}>
                  {f.key}: {f.error}
                </li>
              ))}
            </ul>
          </Callout>
        ) : null}
        <Notice place="batch" />
      </div>
    </Sheet>
  )
}
