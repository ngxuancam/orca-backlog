// Updating many issues at once: the bar under a table with ticked rows, and the sheet that sets
// their values. What it sends and when is in app.ts (`saveBatch`).
import { Fragment, h } from './vendor/preact.js';
import { badDate, badHours, batchProblem } from './app.js';
import { Button, Callout, Checkbox, cx, Field, Notice, Select, Sheet, Spinner, useApp } from './ui.js';
const issues = (n) => `${n} issue${n === 1 ? '' : 's'}`;
export function BatchBar({ table }) {
    const [s, app] = useApp();
    const count = app.selectedIn(table).length;
    const { saving } = s.batch;
    if (!count && !saving && s.notice?.place !== 'batch')
        return null;
    return (h("div", { class: "batch-bar" },
        h(Notice, { place: "batch" }),
        saving ? (h(Fragment, null,
            h("span", { class: "batch-count" }, `Updating ${saving.done} of ${saving.total}…`),
            h(Button, { size: "sm", onClick: () => app.stopBatch() }, "Stop"))) : count ? (h(Fragment, null,
            h("span", { class: "batch-count" }, `${count} selected`),
            h(Button, { size: "sm", variant: "primary", icon: "edit", onClick: () => void app.openBatch() }, "Set values"),
            h(Button, { size: "sm", variant: "ghost", onClick: () => app.clearSelection() }, "Clear"))) : null));
}
const KEEP = 'keep';
const NONE = 'none';
/** A choice that starts at "No change"; `none` names the choice that clears the field, where it can be. */
function BatchSelect({ name, label, options, none }) {
    const [s, app] = useApp();
    const value = s.batch.values[name];
    return (h(Select, { label: label, value: value === undefined ? KEEP : value || NONE, disabled: Boolean(s.batch.saving), options: [{ value: KEEP, label: 'No change' }, ...(none ? [{ value: NONE, label: none }] : []), ...options], onChange: (v) => app.setBatchValue(name, v === KEEP ? undefined : v === NONE ? '' : v) }));
}
/** A date or hours: empty means no change, so clearing is its own tick. */
function BatchInput({ name, label, type }) {
    const [s, app] = useApp();
    const value = s.batch.values[name];
    const saving = Boolean(s.batch.saving);
    const bad = type === 'date' ? badDate : badHours;
    return (h("div", null,
        h(Field, { label: label },
            h("input", { class: cx('control', bad(value ?? '') && 'is-invalid'), 
                // Preact 11 types each kind of input apart and takes no union of them.
                type: type, inputMode: type === 'text' ? 'decimal' : undefined, "aria-label": label, placeholder: value === '' ? 'Cleared' : 'No change', value: value ?? '', disabled: saving || value === '', onInput: (e) => app.setBatchValue(name, e.currentTarget.value.trim() || undefined) })),
        h("span", { class: "batch-clear muted" },
            h(Checkbox, { label: `Clear ${label.toLowerCase()}`, checked: value === '', disabled: saving, onChange: (on) => app.setBatchValue(name, on ? '' : undefined) }))));
}
export function BatchSheet() {
    const [s, app] = useApp();
    const { open, values, options, error, saving, failed } = s.batch;
    const count = s.selection.keys.length;
    const problem = batchProblem(values);
    return (h(Sheet, { open: open, title: saving ? `Updating ${issues(saving.total)}` : `Set values on ${issues(count)}`, onClose: app.closeBatch, footer: h("div", { class: "row" },
            h(Button, { variant: "primary", icon: "check", disabled: Boolean(saving || problem) || !options || !count || !Object.keys(values).length, onClick: () => void app.saveBatch() }, saving ? `Updating ${saving.done} of ${saving.total}…` : `Update ${issues(count)}`),
            saving ? (h(Button, { onClick: () => app.stopBatch() }, "Stop")) : (h(Button, { variant: "ghost", onClick: app.closeBatch }, "Cancel"))) },
        h("div", { class: "stack" },
            error ? h(Callout, { tone: "danger" }, error) : null,
            !options ? (error ? null : (h(Spinner, { label: "Loading statuses and members" }))) : (h(Fragment, null,
                s.batch.projects.includes(',') ? h("div", { class: "muted small" }, "The issues are in several projects: only statuses and members they all have are listed.") : null,
                h("div", { class: "filter-grid" },
                    h(BatchSelect, { name: "statusId", label: "Status", options: options.statuses }),
                    h(BatchSelect, { name: "resolutionId", label: "Resolution", options: options.resolutions, none: "None" }),
                    h(BatchSelect, { name: "assigneeId", label: "Assignee", options: options.users, none: "Unassigned" }),
                    h(BatchInput, { name: "startDate", label: "Start date", type: "date" }),
                    h(BatchInput, { name: "dueDate", label: "Due date", type: "date" }),
                    h(BatchInput, { name: "estimatedHours", label: "Estimated hours", type: "text" }),
                    h(BatchInput, { name: "actualHours", label: "Actual hours", type: "text" })))),
            problem ? h("div", { class: "notice tone-danger" }, problem) : null,
            failed.length ? (h(Callout, { tone: "danger", title: `${issues(failed.length)} not updated (still selected)` },
                h("ul", { class: "batch-failed" }, failed.map((f) => (h("li", { key: f.key },
                    f.key,
                    ": ",
                    f.error)))))) : null,
            h(Notice, { place: "batch" }))));
}
