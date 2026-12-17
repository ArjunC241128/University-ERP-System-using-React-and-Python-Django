/**
 * Admin → Manage Users: a complete CRUD screen over the DRF /api/users/ endpoint.
 *
 *   GET    /users/?page=&search=&role=   list (search, filter, pagination)
 *   POST   /users/                       create
 *   PUT    /users/{id}/                  edit (full form)
 *   PATCH  /users/{id}/                  quick activate / deactivate
 *   DELETE /users/{id}/                  delete
 */
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import api, { errorMessage, fieldErrors } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import {
  Alert,
  Button,
  Card,
  Field,
  Modal,
  PageHeader,
  RoleBadge,
  Spinner,
  inputClass,
} from "../components/ui";

const PAGE_SIZE = 10;

const EMPTY_FORM = {
  username: "",
  first_name: "",
  last_name: "",
  email: "",
  role: "student",
  phone: "",
  department: "",
  password: "",
  is_active: true,
};

/* ------------------------------------------------------------------ */
/* Create / edit modal                                                 */
/* ------------------------------------------------------------------ */
function UserFormModal({ mode, initial, onClose, onSaved }) {
  const editing = mode === "edit";
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    ...(editing
      ? Object.fromEntries(Object.keys(EMPTY_FORM).map((k) => [k, initial[k] ?? EMPTY_FORM[k]]))
      : {}),
    password: "",
  }));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setFormError("");

    const payload = { ...form };
    if (!payload.password) delete payload.password; // blank = keep the current password

    try {
      if (editing) {
        await api.put(`/users/${initial.id}/`, payload); // PUT = replace
        onSaved("User updated successfully.");
      } else {
        await api.post("/users/", payload); // POST = create
        onSaved("User created successfully.");
      }
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setFormError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={editing ? "Edit User" : "Add New User"} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-6">
        <Alert type="error">{formError}</Alert>

        <div className="grid gap-6 md:grid-cols-2">
          <Field id="u-username" label="University ID / Username" error={errors.username}>
            <input id="u-username" className={inputClass} value={form.username} onChange={set("username")} required />
          </Field>
          <Field id="u-role" label="Role" error={errors.role}>
            <select id="u-role" className={inputClass} value={form.role} onChange={set("role")}>
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
              <option value="admin">Admin</option>
            </select>
          </Field>
          <Field id="u-first" label="First name" error={errors.first_name}>
            <input id="u-first" className={inputClass} value={form.first_name} onChange={set("first_name")} />
          </Field>
          <Field id="u-last" label="Last name" error={errors.last_name}>
            <input id="u-last" className={inputClass} value={form.last_name} onChange={set("last_name")} />
          </Field>
          <Field id="u-email" label="Email" error={errors.email}>
            <input id="u-email" type="email" className={inputClass} value={form.email} onChange={set("email")} />
          </Field>
          <Field id="u-phone" label="Phone" error={errors.phone}>
            <input id="u-phone" className={inputClass} value={form.phone} onChange={set("phone")} />
          </Field>
          <Field id="u-dept" label="Department" error={errors.department}>
            <input id="u-dept" className={inputClass} value={form.department} onChange={set("department")} />
          </Field>
          <Field
            id="u-password"
            label={editing ? "New password" : "Password"}
            error={errors.password}
            hint={editing ? "Leave blank to keep the current password." : "Minimum 8 characters."}
          >
            <input
              id="u-password"
              type="password"
              className={inputClass}
              value={form.password}
              onChange={set("password")}
              autoComplete="new-password"
              required={!editing}
            />
          </Field>
        </div>

        <label className="flex cursor-pointer items-center gap-3 text-lg font-medium text-slate-800">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={set("is_active")}
            className="h-6 w-6 rounded border-slate-300 accent-blue-700"
          />
          Account is active (can sign in)
        </label>

        <div className="flex justify-end gap-3 border-t border-slate-200 pt-6">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {editing ? "Save changes" : "Create user"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function AdminUsersPage() {
  const { user: me } = useAuth();

  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState(null); // { mode: "create" | "edit", user? }
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  // Wait for the admin to stop typing before searching.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/users/", {
        params: { page, page_size: PAGE_SIZE, search: query || undefined, role: role || undefined },
      });
      setRows(data.results);
      setCount(data.count);
    } catch (err) {
      if (err.response?.status === 404 && page > 1) setPage(page - 1); // page vanished after a delete
      else setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, query, role]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleActive(u) {
    setNotice("");
    try {
      await api.patch(`/users/${u.id}/`, { is_active: !u.is_active }); // PATCH = partial update
      setNotice(`${u.username} is now ${u.is_active ? "inactive" : "active"}.`);
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function confirmDelete() {
    setBusy(true);
    try {
      await api.delete(`/users/${toDelete.id}/`); // DELETE
      setNotice(`${toDelete.username} was deleted.`);
      setToDelete(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
      setToDelete(null);
    } finally {
      setBusy(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Manage Users"
        subtitle="Create, edit, deactivate and delete student, faculty and admin accounts."
        action={
          <Button onClick={() => setModal({ mode: "create" })}>
            <Plus size={22} /> Add User
          </Button>
        }
      />

      <div className="mb-6 space-y-4">
        <Alert type="success">{notice}</Alert>
        <Alert type="error">{error}</Alert>
      </div>

      <Card>
        {/* Filters */}
        <div className="mb-6 flex flex-wrap gap-4">
          <div className="relative min-w-[16rem] flex-1">
            <Search size={22} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className={`${inputClass} pl-12`}
              placeholder="Search by ID, name, email or department"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search users"
            />
          </div>
          <select
            className={`${inputClass} !w-auto min-w-[12rem]`}
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by role"
          >
            <option value="">All roles</option>
            <option value="student">Students</option>
            <option value="faculty">Faculty</option>
            <option value="admin">Admins</option>
          </select>
        </div>

        {/* Table */}
        {loading ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <p className="py-16 text-center text-xl text-slate-500">No users found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b-2 border-slate-200 text-base font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-4">ID</th>
                  <th className="px-4 py-4">Name</th>
                  <th className="px-4 py-4">Role</th>
                  <th className="px-4 py-4">Department</th>
                  <th className="px-4 py-4">Status</th>
                  <th className="px-4 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-lg">
                {rows.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-4 font-semibold text-slate-900">{u.username}</td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-900">{u.full_name}</p>
                      <p className="text-base text-slate-500">{u.email || "—"}</p>
                    </td>
                    <td className="px-4 py-4">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-4 py-4 text-slate-700">{u.department || "—"}</td>
                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-4 py-1 text-base font-semibold ${
                          u.is_active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {u.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => setModal({ mode: "edit", user: u })}
                          title="Edit"
                          aria-label={`Edit ${u.username}`}
                          className="rounded-lg p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                        >
                          <Pencil size={22} />
                        </button>
                        <button
                          onClick={() => toggleActive(u)}
                          disabled={u.id === me.id}
                          title={u.is_active ? "Deactivate" : "Activate"}
                          aria-label={`${u.is_active ? "Deactivate" : "Activate"} ${u.username}`}
                          className="rounded-lg p-2 text-slate-600 hover:bg-amber-50 hover:text-amber-700 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Power size={22} />
                        </button>
                        <button
                          onClick={() => setToDelete(u)}
                          disabled={u.id === me.id}
                          title="Delete"
                          aria-label={`Delete ${u.username}`}
                          className="rounded-lg p-2 text-slate-600 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Trash2 size={22} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-6">
          <p className="text-lg text-slate-600">
            {count} {count === 1 ? "user" : "users"} · Page {page} of {totalPages}
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft size={20} /> Previous
            </Button>
            <Button variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight size={20} />
            </Button>
          </div>
        </div>
      </Card>

      {modal && (
        <UserFormModal
          mode={modal.mode}
          initial={modal.user}
          onClose={() => setModal(null)}
          onSaved={(message) => {
            setModal(null);
            setNotice(message);
            load();
          }}
        />
      )}

      {toDelete && (
        <Modal title="Delete user?" onClose={() => setToDelete(null)}>
          <p className="text-xl leading-relaxed text-slate-700">
            This permanently deletes <strong>{toDelete.full_name}</strong> ({toDelete.username}). This
            cannot be undone. To keep the record, deactivate the account instead.
          </p>
          <div className="mt-8 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={confirmDelete}>
              Delete
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
