import { Eye, EyeOff, MailCheck, MailOpen } from "lucide-react";
import api, { errorMessage } from "../../api/axios";
import ResourcePage from "../../components/ResourcePage";
import { Badge } from "../../components/ui";
import { fmtDate } from "../../lib/format";

const NOTICE_CATS = [
  { value: "general", label: "General" }, { value: "registration", label: "Registration" },
  { value: "examination", label: "Examination" }, { value: "scholarship", label: "Scholarship" },
  { value: "holiday", label: "Holiday" }, { value: "event", label: "Event" },
];
const EVENT_CATS = [
  { value: "semester", label: "Semester" }, { value: "registration", label: "Registration" },
  { value: "exam", label: "Exam" }, { value: "holiday", label: "Holiday" }, { value: "event", label: "Event" },
];
const iconBtn = "rounded-lg p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-700";

export function NoticesAdminPage() {
  return (
    <ResourcePage
      title="Notices"
      subtitle="Published notices appear on the public homepage immediately."
      endpoint="/notices/"
      itemName="notice"
      searchPlaceholder="Search notices…"
      filters={[{ name: "category", label: "All categories", options: NOTICE_CATS }, { name: "published", label: "All notices", options: [{ value: "1", label: "Published" }, { value: "0", label: "Hidden" }] }]}
      columns={[
        { key: "title", label: "Title", render: (r) => (<div className="leading-tight"><p className="font-semibold text-slate-900">{r.pinned ? "📌 " : ""}{r.title}</p><p className="max-w-md truncate text-slate-500">{r.body}</p></div>) },
        { key: "category_label", label: "Category", render: (r) => <Badge tone="info">{r.category_label}</Badge> },
        { key: "publish_date", label: "Date", render: (r) => fmtDate(r.publish_date) },
        { key: "is_published", label: "Status", render: (r) => <Badge tone={r.is_published ? "success" : "warning"}>{r.is_published ? "Published" : "Hidden"}</Badge> },
      ]}
      rowActions={(row, { reload, notify }) => (
        <button title={row.is_published ? "Hide from website" : "Publish"} aria-label="Toggle publish" className={iconBtn}
          onClick={async () => { try { await api.patch(`/notices/${row.id}/`, { is_published: !row.is_published }); notify(row.is_published ? "Notice hidden." : "Notice published."); reload(); } catch (e) { notify(errorMessage(e), "error"); } }}>
          {row.is_published ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      )}
      fields={[
        { name: "title", label: "Title", required: true, wide: true },
        { name: "body", label: "Details", type: "textarea", required: true },
        { name: "category", label: "Category", type: "select", required: true, default: "general", options: NOTICE_CATS },
        { name: "publish_date", label: "Publish date", type: "date", required: true, default: new Date().toISOString().slice(0, 10) },
        { name: "is_published", label: "Publish on the website", type: "checkbox", default: true },
        { name: "pinned", label: "Pin to the top", type: "checkbox" },
      ]}
    />
  );
}

export function CalendarAdminPage() {
  return (
    <ResourcePage
      title="Academic Calendar"
      subtitle="Events shown on the public Full Calendar page."
      endpoint="/calendar-events/"
      itemName="event"
      searchPlaceholder="Search events…"
      filters={[{ name: "category", label: "All types", options: EVENT_CATS }]}
      columns={[
        { key: "title", label: "Event", render: (r) => <span className="font-semibold text-slate-900">{r.title}</span> },
        { key: "category_label", label: "Type", render: (r) => <Badge tone="info">{r.category_label}</Badge> },
        { key: "date", label: "Date", render: (r) => (r.end_date ? `${fmtDate(r.date)} – ${fmtDate(r.end_date)}` : fmtDate(r.date)) },
      ]}
      fields={[
        { name: "title", label: "Title", required: true, wide: true },
        { name: "category", label: "Type", type: "select", required: true, default: "event", options: EVENT_CATS },
        { name: "date", label: "Start date", type: "date", required: true },
        { name: "end_date", label: "End date (optional)", type: "date" },
      ]}
    />
  );
}

export function ContactInboxPage() {
  return (
    <ResourcePage
      title="Contact Messages"
      subtitle="Messages sent from the homepage contact form."
      endpoint="/contact-messages/"
      itemName="message"
      canCreate={false}
      canEdit={false}
      searchPlaceholder="Search messages…"
      filters={[{ name: "unread", label: "All messages", options: [{ value: "1", label: "Unread only" }] }]}
      columns={[
        { key: "name", label: "From", render: (r) => (<div className="leading-tight"><p className={r.is_read ? "text-slate-700" : "font-semibold text-slate-900"}>{r.name}</p><a className="text-blue-700 hover:underline" href={`mailto:${r.email}`}>{r.email}</a>{r.phone && <p className="text-slate-500">{r.phone}</p>}</div>) },
        { key: "subject", label: "Message", render: (r) => (<div className="max-w-xl leading-snug"><p className={r.is_read ? "text-slate-700" : "font-semibold text-slate-900"}>{r.subject}</p><p className="whitespace-pre-line text-slate-600">{r.message}</p></div>) },
        { key: "created_at", label: "Received", render: (r) => fmtDate(r.created_at) },
        { key: "is_read", label: "Status", render: (r) => <Badge tone={r.is_read ? "neutral" : "warning"}>{r.is_read ? "Read" : "New"}</Badge> },
      ]}
      rowActions={(row, { reload, notify }) => (
        <button title={row.is_read ? "Mark unread" : "Mark read"} aria-label="Toggle read" className={iconBtn}
          onClick={async () => { try { await api.patch(`/contact-messages/${row.id}/`, { is_read: !row.is_read }); reload(); } catch (e) { notify(errorMessage(e), "error"); } }}>
          {row.is_read ? <MailOpen size={20} /> : <MailCheck size={20} />}
        </button>
      )}
    />
  );
}
