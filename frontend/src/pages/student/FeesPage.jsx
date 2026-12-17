import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CreditCard, Receipt, ShieldCheck } from "lucide-react";
import api, { errorMessage } from "../../api/axios";
import { Alert, Badge, Card, EmptyState, PageHeader, Spinner } from "../../components/ui";
import { CHANNELS } from "../../components/PayChannels";
import ResourcePage from "../../components/ResourcePage";
import { paymentColumns } from "../admin/AdminPages";
import { fmtBDT, fmtDate } from "../../lib/format";

const BANNERS = {
  success: ["success", "Payment received. Thank you! Your invoice is now marked as paid."],
  failed: ["error", "The payment did not go through and you have not been charged. Please try again."],
  cancelled: ["info", "You cancelled the payment. Your invoice is still unpaid."],
};

export default function FeesPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const outcome = params.get("payment");
  const tran = params.get("tran_id");
  const [invoices, setInvoices] = useState(null);
  const [gateway, setGateway] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/invoices/", { params: { page_size: 100 } }), api.get("/invoices/gateway/")])
      .then(([i, g]) => {
        setInvoices(Array.isArray(i.data) ? i.data : i.data.results);
        setGateway(g.data);
      })
      .catch((e) => {
        setError(errorMessage(e));
        setInvoices([]);
      });
  }, [outcome]);

  const unpaid = useMemo(
    () => (invoices || []).filter((i) => i.status === "unpaid").sort((a, b) => String(a.due_date).localeCompare(String(b.due_date))),
    [invoices]
  );

  if (invoices === null) return <Spinner />;

  const due = unpaid.reduce((s, i) => s + Number(i.amount), 0);
  const next = unpaid[0];
  const banner = BANNERS[outcome];
  const goPay = (invoice, channel) => navigate(`/student/fees/pay/${invoice.id}${channel ? `?channel=${channel}` : ""}`);

  return (
    <div>
      <PageHeader title="Fees & Payments" subtitle="Pay tuition and other charges online with bKash, Nagad, Rocket or card." />
      {banner && (
        <div className="mb-6">
          <Alert type={banner[0]} onClose={() => setParams({}, { replace: true })}>
            {banner[1]} {tran && <span className="font-mono text-sm">Ref: {tran}</span>}
          </Alert>
        </div>
      )}
      {error && <div className="mb-6"><Alert type="error" onClose={() => setError("")}>{error}</Alert></div>}

      {/* Account summary */}
      <section className={`rounded-2xl p-6 text-white lg:p-8 ${due > 0 ? "bg-gradient-to-br from-blue-950 to-blue-700" : "bg-gradient-to-br from-emerald-800 to-emerald-600"}`}>
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-white/80">Student account summary</p>
            <h2 className="mt-2 text-3xl font-bold">{due > 0 ? "Outstanding balance" : "All payments cleared"}</h2>
            <p className="mt-2 text-lg text-white/85">
              {due > 0
                ? `${unpaid.length} unpaid invoice${unpaid.length === 1 ? "" : "s"}. Next due ${fmtDate(next.due_date)}.`
                : "Congratulations! You have no outstanding dues."}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-sm font-semibold uppercase tracking-widest text-white/80">Total payable amount</p>
            <p className="mt-2 text-4xl font-bold tabular-nums">{fmtBDT(due)}</p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-6">
          <p className="flex items-center gap-2 text-base text-white/85">
            <ShieldCheck size={20} /> Secure online payment{gateway?.test_mode ? " (test mode, no real money)" : ""}
          </p>
          {next && gateway && (
            <div className="flex flex-wrap gap-3">
              <button onClick={() => goPay(next)} className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-base font-semibold text-blue-900 hover:bg-blue-50">
                <CreditCard size={20} /> Pay online
              </button>
              {["bkash", "nagad"].map((c) => (
                <button key={c} onClick={() => goPay(next, c)} style={{ backgroundColor: CHANNELS[c].color }} className="rounded-lg px-5 py-3 text-base font-semibold text-white hover:opacity-90">
                  Pay with {CHANNELS[c].label}
                </button>
              ))}
            </div>
          )}
        </div>
        {unpaid.length > 1 && <p className="mt-4 text-base text-white/80">These buttons pay the earliest invoice ({next.invoice_no}). Use the table below to pay a different one.</p>}
      </section>

      <div className="mt-6">
        <Card title="Invoices" subtitle="Every charge issued to you" flush>
          {invoices.length === 0 ? (
            <EmptyState icon={Receipt} title="No fee invoices yet" text="The accounts office issues invoices each term. When one is issued to you it appears here with a Pay online button." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead className="bg-slate-50 text-sm font-semibold uppercase tracking-wide text-slate-600">
                  <tr><th className="px-6 py-3">Invoice</th><th className="px-6 py-3">Description</th><th className="px-6 py-3">Due</th><th className="px-6 py-3 text-right">Amount</th><th className="px-6 py-3">Status</th><th className="px-6 py-3 text-right">Action</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {invoices.map((i) => (
                    <tr key={i.id}>
                      <td className="whitespace-nowrap px-6 py-4 font-semibold">{i.invoice_no}</td>
                      <td className="px-6 py-4">{i.title}{i.term_name && <span className="block text-slate-500">{i.term_name}</span>}</td>
                      <td className="whitespace-nowrap px-6 py-4">{fmtDate(i.due_date)}</td>
                      <td className="whitespace-nowrap px-6 py-4 text-right font-semibold tabular-nums">{fmtBDT(i.amount)}</td>
                      <td className="px-6 py-4">{i.is_overdue ? <Badge tone="danger">Overdue</Badge> : <Badge tone={i.status === "paid" ? "success" : i.status === "unpaid" ? "warning" : "neutral"}>{i.status[0].toUpperCase() + i.status.slice(1)}</Badge>}</td>
                      <td className="px-6 py-4 text-right">
                        {i.status === "unpaid" ? (
                          <Link to={`/student/fees/pay/${i.id}`} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-base font-semibold text-white hover:bg-blue-800">
                            <CreditCard size={18} /> Pay online
                          </Link>
                        ) : i.status === "paid" ? <span className="text-slate-500">{fmtDate(i.paid_at)}</span> : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-10" key={outcome || "x"}>
        <ResourcePage title="Payment history" subtitle="Every payment made against your invoices." endpoint="/payments/" itemName="payment" canCreate={false} canEdit={false} canDelete={false} searchable={false} columns={paymentColumns(false)} pageSize={5} />
      </div>
    </div>
  );
}
