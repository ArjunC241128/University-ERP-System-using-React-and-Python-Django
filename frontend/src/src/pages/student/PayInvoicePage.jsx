import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Lock, MapPin, User } from "lucide-react";
import api, { errorMessage, fieldErrors } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { Alert, Button, Card, Field, PageHeader, Spinner, inputClass } from "../../components/ui";
import { CHANNELS } from "../../components/PayChannels";
import { fmtBDT, fmtDate } from "../../lib/format";

export default function PayInvoicePage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [invoice, setInvoice] = useState(null);
  const [gateway, setGateway] = useState(null);
  const [form, setForm] = useState({
    channel: CHANNELS[params.get("channel")] ? params.get("channel") : "bkash",
    first_name: user.first_name || "",
    last_name: user.last_name || "",
    email: user.email || "",
    phone: user.phone || "",
    country: "Bangladesh",
    address: "",
    city: "",
    state: "",
    postcode: "",
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    Promise.all([api.get(`/invoices/${id}/`), api.get("/invoices/gateway/")])
      .then(([i, g]) => {
        setInvoice(i.data);
        setGateway(g.data);
      })
      .catch((e) => setError(errorMessage(e, "This invoice could not be loaded.")));
  }, [id]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSending(true);
    setError("");
    setErrors({});
    try {
      const { data } = await api.post(`/invoices/${id}/pay/`, form);
      window.location.assign(data.gateway_url); // on to bKash / Nagad / the gateway page
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err, "Could not start the payment."));
      setSending(false);
    }
  }

  if (!invoice && !error) return <Spinner />;
  if (!invoice) return <div><Alert type="error">{error}</Alert><Link to="/student/fees" className="mt-4 inline-block font-semibold text-blue-700 hover:underline">Back to fees</Link></div>;
  if (invoice.status !== "unpaid") {
    return (
      <div>
        <Alert type="info">This invoice is {invoice.status}. There is nothing to pay.</Alert>
        <Link to="/student/fees" className="mt-4 inline-block font-semibold text-blue-700 hover:underline">Back to fees</Link>
      </div>
    );
  }

  const ready = gateway?.configured;
  const ch = CHANNELS[form.channel];

  return (
    <div>
      <Link to="/student/fees" className="mb-4 inline-flex items-center gap-2 text-base font-medium text-slate-600 hover:text-blue-700"><ArrowLeft size={18} /> Back to fees</Link>
      <PageHeader title="Student payment information" subtitle="Please check your details and the amount before you continue to the payment page." />

      {gateway && !ready && <div className="mb-6"><Alert type="warning">Online payment is not available right now. Please contact the accounts office.</Alert></div>}
      {gateway?.test_mode && ready && <div className="mb-6"><Alert type="info">Test mode: {gateway.label}. No real money will be charged.</Alert></div>}
      <Alert type="error">{error}</Alert>

      <form onSubmit={submit} noValidate>
        <div className="grid gap-6 xl:grid-cols-2">
          <Card title="Student information">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="sid" label="Student ID" className="sm:col-span-2"><input id="sid" className={`${inputClass} bg-slate-100 font-semibold`} value={user.username} readOnly /></Field>
              <Field id="fn" label="First name" required error={errors.first_name}><input id="fn" className={inputClass} value={form.first_name} onChange={set("first_name")} autoComplete="given-name" /></Field>
              <Field id="ln" label="Last name" required error={errors.last_name}><input id="ln" className={inputClass} value={form.last_name} onChange={set("last_name")} autoComplete="family-name" /></Field>
              <Field id="em" label="Email address" required error={errors.email}><input id="em" type="email" className={inputClass} value={form.email} onChange={set("email")} autoComplete="email" /></Field>
              <Field id="ph" label="Mobile number" required error={errors.phone} hint="For example 01712345678"><input id="ph" inputMode="tel" className={inputClass} value={form.phone} onChange={set("phone")} autoComplete="tel" /></Field>
            </div>
          </Card>

          <Card title="Billing information">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="amt" label="Payment amount" className="sm:col-span-2" hint={`${invoice.invoice_no} · ${invoice.title} · due ${fmtDate(invoice.due_date)}`}>
                <input id="amt" className={`${inputClass} bg-slate-100 text-xl font-bold`} value={fmtBDT(invoice.amount)} readOnly />
              </Field>
              <Field id="co" label="Country" required error={errors.country}><input id="co" className={inputClass} value={form.country} onChange={set("country")} autoComplete="country-name" /></Field>
              <Field id="pc" label="Postcode" error={errors.postcode}><input id="pc" className={inputClass} value={form.postcode} onChange={set("postcode")} autoComplete="postal-code" /></Field>
              <Field id="ad" label="Address" required error={errors.address} className="sm:col-span-2"><input id="ad" className={inputClass} value={form.address} onChange={set("address")} autoComplete="street-address" /></Field>
              <Field id="ct" label="City" required error={errors.city}><input id="ct" className={inputClass} value={form.city} onChange={set("city")} autoComplete="address-level2" /></Field>
              <Field id="st" label="State / division" required error={errors.state}><input id="st" className={inputClass} value={form.state} onChange={set("state")} autoComplete="address-level1" /></Field>
            </div>
          </Card>
        </div>

        <div className="mt-6">
          <Card title="Pay with" subtitle="You will be taken to the payment page to finish the payment.">
            <div role="radiogroup" aria-label="Payment method" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Object.entries(CHANNELS).map(([key, c]) => {
                const on = form.channel === key;
                return (
                  <button type="button" key={key} role="radio" aria-checked={on} onClick={() => setForm((f) => ({ ...f, channel: key }))}
                    style={on ? { borderColor: c.color, boxShadow: `0 0 0 3px ${c.color}33` } : undefined}
                    className={`flex items-center gap-3 rounded-xl border-2 px-5 py-4 text-left text-lg font-semibold ${on ? "bg-white" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                    <span className="h-4 w-4 rounded-full" style={{ backgroundColor: c.color }} /> {c.label}
                  </button>
                );
              })}
            </div>
            {errors.channel && <p className="mt-3 text-base font-medium text-red-600">{errors.channel}</p>}
          </Card>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="flex items-center gap-2 text-base text-slate-600"><Lock size={18} /> Your wallet PIN and card details are entered on the payment page only. We never see or store them.</p>
          <div className="flex gap-3">
            <Button type="button" variant="secondary" onClick={() => navigate("/student/fees")}>Cancel</Button>
            <button type="submit" disabled={sending || !ready} style={{ backgroundColor: ch.color }} className="inline-flex items-center gap-2 rounded-lg px-8 py-3 text-lg font-semibold text-white hover:opacity-90 disabled:opacity-50">
              {sending ? "Please wait…" : `Pay ${fmtBDT(invoice.amount)} with ${ch.label}`}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
