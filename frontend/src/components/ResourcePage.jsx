/**
 * Config-driven CRUD screen used by every admin page (and the read-only lists elsewhere).
 *
 *  <ResourcePage
 *    title="Courses" endpoint="/courses/" itemName="course"
 *    columns={[{ key: "code", label: "Code" }, { key: "x", label: "X", render: (row) => ... }]}
 *    fields={[{ name: "code", label: "Code", required: true }, ...]}
 *    filters={[{ name: "department", label: "Department", optionsFrom: "/departments/" }]}
 *  />
 *
 * Field types: text, number, email, password, date, time, month, textarea, checkbox,
 *              select (options | optionsFrom), lookup (search-as-you-type foreign key).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2 } from "lucide-react";
import api, { errorMessage, fieldErrors } from "../api/axios";
import { Alert, Button, EmptyState, Field, Modal, PageHeader, Spinner, inputClass } from "./ui";

/* ---------- helpers ---------- */

const listOf = (data) => (Array.isArray(data) ? data : data?.results || []);

function useOptions(endpoint, labelOf) {
  const [options, setOptions] = useState([]);
  useEffect(() => {
    if (!endpoint) return;
    let live = true;
    api
      .get(endpoint, { params: { page_size: 100 } })
      .then((r) => live && setOptions(listOf(r.data).map((o) => ({ value: o.id, label: labelOf ? labelOf(o) : o.name || String(o.id) }))))
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint]);
  return options;
}

function LookupField({ id, endpoint, labelOf, value, initialLabel, onChange, placeholder, params }) {
  const [text, setText] = useState(initialLabel || "");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const timer = useRef();

  function search(q) {
    setText(q);
    onChange(null);
    setOpen(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      api
        .get(endpoint, { params: { search: q, page_size: 8, ...params } })
        .then((r) => setResults(listOf(r.data)))
        .catch(() => setResults([]));
    }, 250);
  }

  return (
    <div className="relative">
      <input
        id={id}
        className={inputClass}
        value={text}
        placeholder={placeholder || "Type to search…"}
        autoComplete="off"
        onChange={(e) => search(e.target.value)}
        onFocus={() => {
          if (!value) search(text);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && !value && (
        <ul className="absolute z-10 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {results.length === 0 && <li className="px-4 py-3 text-base text-slate-500">No matches</li>}
          {results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className="block w-full px-4 py-2.5 text-left text-base text-slate-800 hover:bg-blue-50"
                onMouseDown={() => {
                  setText(labelOf(r));
                  onChange(r.id);
                  setOpen(false);
                }}
              >
                {labelOf(r)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FieldInput({ field, value, onChange, row }) {
  const id = `f-${field.name}`;
  const opts = useOptions(field.optionsFrom, field.optionLabel);
  const common = { id, disabled: field.disabled?.(row) };

  switch (field.type) {
    case "textarea":
      return <textarea {...common} rows={3} className={inputClass} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "checkbox":
      return (
        <label className="flex items-center gap-3 text-base text-slate-800">
          <input {...common} type="checkbox" className="h-5 w-5 rounded border-slate-300 text-blue-700" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
          {field.checkboxLabel || "Yes"}
        </label>
      );
    case "select": {
      const options = field.options || opts;
      return (
        <select {...common} className={inputClass} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
          <option value="">{field.placeholder || "Select…"}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    }
    case "lookup":
      return (
        <LookupField
          id={id}
          endpoint={field.endpoint}
          labelOf={field.optionLabel}
          params={field.params}
          value={value}
          initialLabel={row && field.initialLabel ? field.initialLabel(row) : ""}
          onChange={onChange}
          placeholder={field.placeholder}
        />
      );
    default:
      return (
        <input
          {...common}
          type={field.type || "text"}
          step={field.step}
          min={field.min}
          className={inputClass}
          value={value ?? ""}
          autoComplete={field.type === "password" ? "new-password" : "off"}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}

const initialValue = (field, row) => {
  if (row) return field.getValue ? field.getValue(row) : row[field.name] ?? (field.type === "checkbox" ? false : "");
  if (field.default !== undefined) return field.default;
  return field.type === "checkbox" ? false : "";
};

function buildPayload(fields, values, editing) {
  const out = {};
  for (const f of fields) {
    if (f.createOnly && editing) continue;
    if (f.editOnly && !editing) continue;
    let v = values[f.name];
    if (f.type === "password" && editing && !v) continue;
    if (f.type === "checkbox") v = !!v;
    else if (v === "" || v === undefined) v = f.required ? "" : f.type === "text" || f.type === "textarea" || f.type === "email" || f.type === "password" ? "" : null;
    if (f.type === "month" && v) v = `${v}-01`;
    out[f.name] = v;
  }
  return out;
}

/* ---------- form modal ---------- */

function RecordForm({ title, fields, row, endpoint, onClose, onSaved }) {
  const editing = !!row;
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, initialValue(f, row)])));
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const visible = fields.filter((f) => !(f.createOnly && editing) && !(f.editOnly && !editing));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setErrors({});
    const payload = buildPayload(fields, values, editing);
    try {
      if (editing) await api.put(`${endpoint}${row.id}/`, payload);
      else await api.post(endpoint, payload);
      onSaved(editing ? "Changes saved." : "Record created.");
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      const unmapped = Object.keys(fe).filter((k) => !fields.some((f) => f.name === k));
      if (!Object.keys(fe).length || unmapped.length) setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose} wide={visible.length > 6}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <Alert type="error">{error}</Alert>
        <div className={`grid gap-5 ${visible.length > 6 ? "sm:grid-cols-2" : ""}`}>
          {visible.map((f) => (
            <Field key={f.name} id={`f-${f.name}`} label={f.label} required={f.required} hint={f.hint} error={errors[f.name]} className={f.wide || f.type === "textarea" ? "sm:col-span-2" : ""}>
              <FieldInput field={f} row={row} value={values[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} />
            </Field>
          ))}
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {editing ? "Save changes" : "Create"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- main component ---------- */

export default function ResourcePage({
  title,
  subtitle,
  endpoint,
  itemName = "record",
  columns,
  fields = [],
  filters = [],
  canCreate = true,
  canEdit = true,
  canDelete = true,
  rowActions,
  headerActions,
  searchPlaceholder,
  searchable = true,
  pageSize = 10,
  params,
  formTitle,
}) {
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(null); // null | {row?}
  const [removing, setRemoving] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const paramsKey = JSON.stringify(params || {});

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const q = { page, page_size: pageSize, ...JSON.parse(paramsKey) };
      if (query) q.search = query;
      for (const [k, v] of Object.entries(filterValues)) if (v !== "" && v != null) q[k] = v;
      const { data } = await api.get(endpoint, { params: q });
      const list = listOf(data);
      setRows(list);
      setCount(Array.isArray(data) ? list.length : data.count ?? list.length);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [endpoint, page, pageSize, query, filterValues, paramsKey]);

  useEffect(() => {
    load();
  }, [load]);

  const notify = useCallback((message, type = "success") => setNotice({ message, type }), []);
  const ctx = { reload: load, notify };
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const hasActions = canEdit || canDelete || rowActions;

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError("");
    try {
      await api.delete(`${endpoint}${removing.id}/`);
      setRemoving(null);
      notify(`The ${itemName} was deleted.`);
      if (rows.length === 1 && page > 1) setPage(page - 1);
      else load();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={subtitle}
        action={
          <div className="flex flex-wrap gap-3">
            {headerActions?.(ctx)}
            {canCreate && fields.length > 0 && (
              <Button onClick={() => setForm({})}>
                <Plus size={20} /> Add {itemName}
              </Button>
            )}
          </div>
        }
      />

      {notice && (
        <div className="mb-6">
          <Alert type={notice.type} onClose={() => setNotice(null)}>
            {notice.message}
          </Alert>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white">
        {(searchable || filters.length > 0) && (
          <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 p-4 sm:p-6">
            {searchable && (
              <div className="relative min-w-60 flex-1">
                <Search size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className={`${inputClass} pl-12`} placeholder={searchPlaceholder || `Search ${title.toLowerCase()}…`} value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
              </div>
            )}
            {filters.map((f) => (
              <FilterSelect key={f.name} filter={f} value={filterValues[f.name] ?? ""} onChange={(v) => { setFilterValues((s) => ({ ...s, [f.name]: v })); setPage(1); }} />
            ))}
          </div>
        )}

        {error && (
          <div className="p-6">
            <Alert type="error">{error}</Alert>
          </div>
        )}

        {loading && rows.length === 0 ? (
          <Spinner />
        ) : rows.length === 0 && !error ? (
          <EmptyState title={`No ${itemName}s found`} text={query ? "Try a different search." : canCreate && fields.length ? `Use “Add ${itemName}” to create the first one.` : "Nothing to show yet."} />
        ) : (
          <div className={`overflow-x-auto ${loading ? "opacity-60" : ""}`}>
            <table className="w-full text-left text-base">
              <thead className="bg-slate-50 text-sm font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  {columns.map((c) => (
                    <th key={c.key} className={`px-6 py-3 ${c.align === "right" ? "text-right" : ""}`}>
                      {c.label}
                    </th>
                  ))}
                  {hasActions && <th className="px-6 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    {columns.map((c) => (
                      <td key={c.key} className={`px-6 py-4 text-slate-800 ${c.align === "right" ? "text-right tabular-nums" : ""} ${c.nowrap ? "whitespace-nowrap" : ""}`}>
                        {c.render ? c.render(row) : row[c.key] ?? "—"}
                      </td>
                    ))}
                    {hasActions && (
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="flex items-center justify-end gap-1">
                          {rowActions?.(row, ctx)}
                          {canEdit && fields.length > 0 && (
                            <button onClick={() => setForm({ row })} aria-label={`Edit ${itemName}`} className="rounded-lg p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-700">
                              <Pencil size={20} />
                            </button>
                          )}
                          {canDelete && (
                            <button onClick={() => { setDeleteError(""); setRemoving(row); }} aria-label={`Delete ${itemName}`} className="rounded-lg p-2 text-slate-600 hover:bg-red-50 hover:text-red-700">
                              <Trash2 size={20} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {count > pageSize && (
          <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4 text-base text-slate-600">
            <span>
              Page {page} of {pages} · {count} total
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" className="px-3 py-2" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
                <ChevronLeft size={20} />
              </Button>
              <Button variant="secondary" className="px-3 py-2" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">
                <ChevronRight size={20} />
              </Button>
            </div>
          </div>
        )}
      </div>

      {form && (
        <RecordForm
          title={form.row ? `Edit ${itemName}` : formTitle || `Add ${itemName}`}
          fields={fields}
          row={form.row}
          endpoint={endpoint}
          onClose={() => setForm(null)}
          onSaved={(msg) => {
            setForm(null);
            notify(msg);
            load();
          }}
        />
      )}

      {removing && (
        <Modal title={`Delete ${itemName}?`} onClose={() => setRemoving(null)}>
          <p className="text-base text-slate-700">This permanently removes the {itemName}. This cannot be undone.</p>
          {deleteError && (
            <div className="mt-4">
              <Alert type="error">{deleteError}</Alert>
            </div>
          )}
          <div className="mt-6 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={confirmDelete}>
              Delete
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function FilterSelect({ filter, value, onChange }) {
  const opts = useOptions(filter.optionsFrom, filter.optionLabel);
  const options = filter.options || opts;
  return (
    <select className={`${inputClass.replace("w-full", "")} w-auto min-w-44`} value={value} onChange={(e) => onChange(e.target.value)} aria-label={filter.label}>
      <option value="">{filter.label}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export { useOptions, listOf };
