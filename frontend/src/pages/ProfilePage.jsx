import { useEffect, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import api, { errorMessage, fieldErrors } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { Alert, Avatar, Button, Card, Field, PageHeader, RoleBadge, inputClass } from "../components/ui";
import { fmtDate } from "../lib/format";

const MAX_MB = 2;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

const LABELS = {
  batch: "Batch", current_semester: "Semester", admission_date: "Admission date", guardian_name: "Guardian", guardian_phone: "Guardian phone", address: "Address",
  designation: "Designation", joining_date: "Joining date",
};

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const fileRef = useRef();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "" });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pw, setPw] = useState({ old_password: "", new_password: "", confirm: "" });
  const [pwErrors, setPwErrors] = useState({});
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    api.get("/auth/me/").then((r) => {
      setProfile(r.data);
      setForm({ first_name: r.data.first_name, last_name: r.data.last_name, email: r.data.email, phone: r.data.phone });
    });
  }, []);

  const shown = profile || user;
  const sync = (data) => {
    setProfile(data);
    updateUser((u) => ({ ...u, ...data }));
  };

  async function onPick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!TYPES.includes(file.type)) return setNotice({ type: "error", text: "Please choose a JPG, PNG or WebP image." });
    if (file.size > MAX_MB * 1024 * 1024) return setNotice({ type: "error", text: `The image must be ${MAX_MB} MB or smaller.` });
    setUploading(true);
    setNotice(null);
    try {
      const body = new FormData();
      body.append("profile_picture", file);
      const { data } = await api.patch("/auth/me/", body, { headers: { "Content-Type": "multipart/form-data" } });
      sync(data);
      setNotice({ type: "success", text: "Profile picture updated." });
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
    } finally {
      setUploading(false);
    }
  }

  async function removePicture() {
    setUploading(true);
    try {
      await api.delete("/auth/me/picture/");
      sync({ ...shown, profile_picture: null });
      setNotice({ type: "success", text: "Profile picture removed." });
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
    } finally {
      setUploading(false);
    }
  }

  async function saveDetails(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setNotice(null);
    try {
      const { data } = await api.patch("/auth/me/", form);
      sync(data);
      setNotice({ type: "success", text: "Your details were saved." });
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setNotice({ type: "error", text: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwErrors({});
    setNotice(null);
    if (pw.new_password !== pw.confirm) return setPwErrors({ confirm: "The two passwords do not match." });
    setPwSaving(true);
    try {
      await api.post("/auth/change-password/", { old_password: pw.old_password, new_password: pw.new_password });
      setPw({ old_password: "", new_password: "", confirm: "" });
      setNotice({ type: "success", text: "Password changed." });
    } catch (err) {
      const fe = fieldErrors(err);
      setPwErrors(fe);
      if (!Object.keys(fe).length) setNotice({ type: "error", text: errorMessage(err) });
    } finally {
      setPwSaving(false);
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const details = Object.keys(LABELS).filter((k) => profile?.details && k in profile.details).map((k) => [k, profile.details[k]]);

  return (
    <div>
      <PageHeader title="My Profile" subtitle="Your photo, contact details and password." />
      {notice && <div className="mb-6"><Alert type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Alert></div>}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <div className="flex flex-col items-center text-center">
            <Avatar user={shown} size={128} />
            <h2 className="mt-5 text-xl font-semibold text-slate-900">{shown.full_name}</h2>
            <p className="text-base text-slate-500">{shown.username}</p>
            <div className="mt-3"><RoleBadge role={shown.role} /></div>
            {shown.department_name && <p className="mt-3 text-base text-slate-600">{shown.department_name}</p>}

            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onPick} />
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button onClick={() => fileRef.current.click()} loading={uploading}><Camera size={20} /> {shown.profile_picture ? "Change photo" : "Upload photo"}</Button>
              {shown.profile_picture && <Button variant="secondary" onClick={removePicture} disabled={uploading}><Trash2 size={20} /> Remove</Button>}
            </div>
            <p className="mt-3 text-base text-slate-500">JPG, PNG or WebP, up to {MAX_MB} MB.</p>
          </div>
        </Card>

        <div className="space-y-6 xl:col-span-2">
          <Card title="Contact details" subtitle="Your name and ID are managed by the administration office.">
            <form onSubmit={saveDetails} className="space-y-5" noValidate>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field id="p-first" label="First name" error={errors.first_name}><input id="p-first" className={inputClass} value={form.first_name} onChange={set("first_name")} /></Field>
                <Field id="p-last" label="Last name" error={errors.last_name}><input id="p-last" className={inputClass} value={form.last_name} onChange={set("last_name")} /></Field>
                <Field id="p-email" label="Email" error={errors.email}><input id="p-email" type="email" className={inputClass} value={form.email} onChange={set("email")} /></Field>
                <Field id="p-phone" label="Phone" error={errors.phone}><input id="p-phone" className={inputClass} value={form.phone} onChange={set("phone")} /></Field>
              </div>
              <div className="flex justify-end"><Button type="submit" loading={saving}>Save changes</Button></div>
            </form>
          </Card>

          {details.length > 0 && (
            <Card title={shown.role === "student" ? "Academic details" : "Employment details"} subtitle="Maintained by the administration office. Contact them if anything is wrong.">
              <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                {details.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-sm font-semibold uppercase tracking-wide text-slate-500">{LABELS[k]}</dt>
                    <dd className={`mt-1 text-base ${v === null || v === "" ? "text-slate-400" : "text-slate-900"}`}>{v === null || v === "" ? "Not set" : /date/.test(k) ? fmtDate(v) : k === "current_semester" ? `Semester ${v}` : v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}

          <Card title="Change password" subtitle="Use at least 8 characters.">
            <form onSubmit={changePassword} className="space-y-5" noValidate>
              <div className="grid gap-5 sm:grid-cols-3">
                <Field id="pw-old" label="Current password" error={pwErrors.old_password}><input id="pw-old" type="password" className={inputClass} value={pw.old_password} onChange={(e) => setPw({ ...pw, old_password: e.target.value })} autoComplete="current-password" /></Field>
                <Field id="pw-new" label="New password" error={pwErrors.new_password}><input id="pw-new" type="password" className={inputClass} value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} autoComplete="new-password" /></Field>
                <Field id="pw-confirm" label="Confirm new password" error={pwErrors.confirm}><input id="pw-confirm" type="password" className={inputClass} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" /></Field>
              </div>
              <div className="flex justify-end"><Button type="submit" loading={pwSaving} disabled={!pw.old_password || !pw.new_password}>Update password</Button></div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
