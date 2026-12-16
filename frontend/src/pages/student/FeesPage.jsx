import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CreditCard, Receipt, ShieldCheck, Wallet } from "lucide-react";
import api, { errorMessage } from "../../api/axios";
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner, StatCard } from "../../components/ui";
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
  const outcome = params.get("payment");
  const tran = params.get("tran_id");
  const [invoices, setInvoices] = useState(null);
  const [paying, setPaying] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/invoices/", { params: { page_size: 100 } });
      setInvoices(Array.isArray(data) ? data : data.results);
    } catch (e) {
      setError(errorMessage(e));
      setInvoices([]);
    }
  }, []);

  useEffect(() => {
    load();
    setTick((t) => t + 1);
  }, [load, outcome]);

  async function payOnline(inv) {
    setPaying(inv.id);
    setError("");
    try {
      const { data } = await api.post(`/invoices/${inv.id}/pay/`);
      window.location.assign(data.gateway_url);
    } catch (e) {
      setError(errorMessage(e, "Could not start the payment."));
      setPaying(null);
    }
  }

  if (invoices === null) return <Spinner />;

  const unpaid = invoices.filter((i) => i.status === "unpaid");
  const due = unpaid.reduce((s, i) => s + Number(i.amount), 0);
  const paid = invoices.filter((i) => i.status === "paid").reduce((s, i) => s + Number(i.amount), 0);
  const banner = BANNERS[outcome];

  return (
    <div>
      <PageHeader title="Fees & Payments" subtitle="Pay tuition and other charges online by card, mobile banking or net banking." />
      {banner && (
        <div className="mb-6">
          <Alert type={banner[0]} onClose={() => setParams({}, { replace: true })}>
            {banner[1]} {tran && <span className="font-mono text-sm">Ref: {tran}</span>}
          </Alert>
        </div>
      )}
      {error && <div className="mb-6"><Alert type="error" onClose={() => setError("")}>{error}</Alert></div>}

      <div className="grid gap-6 sm:grid-cols-2">
        <StatCard label="Outstanding" value={fmtBDT(due)} icon={Wallet} tone={due ? "amber" : "green"} hint={`${unpaid.length} unpaid invoice${unpaid.length === 1 ? "" : "s"}`} />
        <StatCard label="Paid to date" value={fmtBDT(paid)} icon={Receipt} tone="green" />
      </div>

      <div className="mt-6">
        <Card title="Invoices" subtitle="Payments are processed securely by SSLCommerz" flush>
          {invoices.length === 0 ? (
            <EmptyState icon={Receipt} title="No invoices yet" text="Fee invoices issued to you will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead className="bg-slate-50 text-sm font-semibold uppercase tracking-wide text-slate-600">
                  <tr><th className="px-6 py-3">Invoice</th><th className="px-6 py-3">Description</th><th className="px-6 py-3">Due</th><th className="px-6 py-3 text-right">Amount</th><th className="px-6 py-3">Status</th><th className="px-6 py-3 text-right">Action</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {invoices.map((i) => (
                    <tr key={i.id}>
                      <td className="px-6 py-4 font-semibold">{i.invoice_no}</td>
                      <td className="px-6 py-4">{i.title}{i.term_name && <span className="block text-slate-500">{i.term_name}</span>}</td>
                      <td className="whitespace-nowrap px-6 py-4">{fmtDate(i.due_date)}</td>
                      <td className="px-6 py-4 text-right font-semibold tabular-nums">{fmtBDT(i.amount)}</td>
                      <td className="px-6 py-4">{i.is_overdue ? <Badge tone="danger">Overdue</Badge> : <Badge tone={i.status === "paid" ? "success" : i.status === "unpaid" ? "warning" : "neutral"}>{i.status[0].toUpperCase() + i.status.slice(1)}</Badge>}</td>
                      <td className="px-6 py-4 text-right">
                        {i.status === "unpaid" ? (
                          <Button className="px-4 py-2" loading={paying === i.id} onClick={() => payOnline(i)}><CreditCard size={18} /> Pay online</Button>
                        ) : i.status === "paid" ? <span className="text-slate-500">{fmtDate(i.paid_at)}</span> : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <p className="mt-3 flex items-center gap-2 text-base text-slate-500"><ShieldCheck size={20} /> You are redirected to SSLCommerz to pay. We never see or store your card details.</p>
      </div>

      <div className="mt-10" key={tick}>
        <ResourcePage title="Payment history" subtitle="Every payment made against your invoices." endpoint="/payments/" itemName="payment" canCreate={false} canEdit={false} canDelete={false} searchable={false} columns={paymentColumns(false)} pageSize={5} />
      </div>
    </div>
  );
}
