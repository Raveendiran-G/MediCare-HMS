import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Download, CreditCard, RotateCcw, Search, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusLabel, Pagination, formatINR, TableSkeleton, EmptyState } from '../components/ui/CommonUI';
import { generateInvoicePDF } from '../utils/pdfExport';
import { toast } from 'react-toastify';

const BILLING_CATEGORIES = [
  'Consultation Charges',
  'Laboratory Charges',
  'Pharmacy Charges',
  'Room Charges',
  'Admission Charges',
  'Procedure Charges',
  'Other Hospital Charges',
];

const PAYMENT_METHODS = ['Cash', 'UPI', 'Debit Card', 'Credit Card', 'Online Payment'];

interface LineItem {
  category: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export default function BillingPage() {
  const { hospital } = useAuth();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [invModal, setInvModal] = useState(false);
  const [patientId, setPatientId] = useState('');
  const [discount, setDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(hospital.taxRate || 5);
  const [items, setItems] = useState<LineItem[]>([
    { category: 'Consultation Charges', description: 'Specialist OPD Consultation', quantity: 1, unitPrice: 1000 },
  ]);

  const [payTarget, setPayTarget] = useState<any>(null);
  const [isRefund, setIsRefund] = useState(false);
  const [payForm, setPayForm] = useState({ amount: 0, paymentMethod: 'UPI', transactionReference: '', notes: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, patRes] = await Promise.all([
        api.get('/invoices', { params: { page, limit: 12, status: statusFilter, search } }),
        api.get('/patients', { params: { limit: 100 } }),
      ]);
      setInvoices(invRes.data.data || []);
      setTotal(invRes.data.total || 0);
      setTotalPages(invRes.data.totalPages || 1);
      setPatients(patRes.data.data || []);
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const subtotal = items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0), 0);
  const taxable = Math.max(0, subtotal - (Number(discount) || 0));
  const calculatedTax = Math.round(((taxable * (Number(taxRate) || 0)) / 100) * 100) / 100;
  const grandTotal = Math.round((taxable + calculatedTax) * 100) / 100;

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/invoices', { patientId, items, discount: Number(discount), taxRate: Number(taxRate) });
      toast.success('Invoice generated successfully.');
      setInvModal(false);
      setPatientId('');
      setDiscount(0);
      setItems([{ category: 'Consultation Charges', description: 'Specialist Consultation', quantity: 1, unitPrice: 1000 }]);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const openPayment = (inv: any, refundMode: boolean) => {
    setPayTarget(inv);
    setIsRefund(refundMode);
    setPayForm({
      amount: refundMode ? Number(inv.paidAmount) : Number(inv.balanceAmount),
      paymentMethod: 'UPI',
      transactionReference: '',
      notes: refundMode ? 'Patient refund issued' : '',
    });
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    try {
      await api.post('/payments', {
        invoiceId: payTarget._id,
        ...payForm,
        amount: Number(payForm.amount),
        isRefund,
      });
      toast.success(isRefund ? 'Refund recorded.' : 'Payment recorded successfully.');
      setPayTarget(null);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Billing, Invoices & Payments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Itemized hospital billing, configurable tax rates, partial payments, refunds, and PDF invoice generation
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setTaxRate(hospital.taxRate || 5);
            setInvModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg self-start"
        >
          <Plus className="w-4 h-4" />
          Generate Invoice
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Invoice ID, patient name, or Patient ID..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
          <option value="All">All Payment Statuses</option>
          <option value="Paid">Paid</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Pending">Pending</option>
          <option value="Refunded">Refunded</option>
        </select>
      </div>

      {/* Invoices Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : invoices.length === 0 ? (
          <EmptyState title="No invoices found" description="Generate a new itemized patient invoice to track payments." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {invoices.map((inv) => (
                  <tr key={inv._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#2563EB]">{inv.invoiceId}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{inv.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">{inv.patientCode}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {format(new Date(inv.invoiceDate), 'dd MMM yyyy')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {formatINR(inv.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#16A34A]">
                      {formatINR(inv.paidAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#DC2626]">
                      {formatINR(inv.balanceAmount)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={inv.paymentStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {Number(inv.balanceAmount) > 0 && (
                          <button
                            type="button"
                            onClick={() => openPayment(inv, false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#16A34A] hover:bg-green-700 rounded-md"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            Pay
                          </button>
                        )}
                        {Number(inv.paidAmount) > 0 && (
                          <button
                            type="button"
                            onClick={() => openPayment(inv, true)}
                            title="Issue refund"
                            className="p-1.5 text-slate-500 hover:text-[#DC2626] border border-slate-200 rounded-md"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => generateInvoicePDF(inv, hospital)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#2563EB] border border-blue-200 rounded-md hover:bg-blue-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                          PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && invoices.length > 0 && (
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        )}
      </div>

      {/* Create Invoice Modal */}
      <Modal open={invModal} onClose={() => setInvModal(false)} title="Generate Itemized Invoice" maxWidth="max-w-3xl">
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
              <select required value={patientId} onChange={(e) => setPatientId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Select patient</option>
                {patients.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName} ({p.patientId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tax Rate ({hospital.taxLabel} %)</label>
              <input type="number" min={0} max={50} step="0.5" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-800">Itemized Charges *</label>
              <button
                type="button"
                onClick={() => setItems([...items, { category: 'Laboratory Charges', description: '', quantity: 1, unitPrice: 500 }])}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                + Add Charge Line
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <select
                  value={it.category}
                  onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x)))}
                  className="sm:col-span-4 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded"
                >
                  {BILLING_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Description"
                  value={it.description}
                  onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))}
                  className="sm:col-span-4 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
                <input
                  type="number"
                  min={1}
                  required
                  value={it.quantity}
                  onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))}
                  className="sm:col-span-1 px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                />
                <input
                  type="number"
                  min={0}
                  required
                  value={it.unitPrice}
                  onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) } : x)))}
                  className="sm:col-span-2 px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                />
                <div className="sm:col-span-1 flex items-center justify-end">
                  {items.length > 1 && (
                    <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-[#DC2626]">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Discount (₹)</label>
              <input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="w-40 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
            </div>
            <div className="text-right space-y-1 text-xs font-mono tabular-nums">
              <p className="text-slate-600">Subtotal: {formatINR(subtotal)}</p>
              <p className="text-slate-600">
                Tax ({taxRate}%): {formatINR(calculatedTax)}
              </p>
              <p className="text-base font-bold text-slate-900">Grand Total: {formatINR(grandTotal)}</p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setInvModal(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] rounded-lg">Create Invoice</button>
          </div>
        </form>
      </Modal>

      {/* Record Payment / Refund Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={isRefund ? `Issue Refund — ${payTarget?.invoiceId}` : `Record Payment — ${payTarget?.invoiceId}`}
        subtitle={`Outstanding balance: ${formatINR(payTarget?.balanceAmount)} · Paid to date: ${formatINR(payTarget?.paidAmount)}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹) *</label>
            <input
              type="number"
              step="0.01"
              min={1}
              required
              value={payForm.amount}
              onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method *</label>
            <select value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              {PAYMENT_METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            {payForm.paymentMethod === 'Online Payment' && (
              <p className="text-[11px] text-slate-500 mt-1">
                Logs externally settled online payment references (no external payment gateway is charged directly).
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Transaction Reference / Receipt #</label>
            <input type="text" placeholder="e.g., UPI Ref / POS Auth Code" value={payForm.transactionReference} onChange={(e) => setPayForm({ ...payForm, transactionReference: e.target.value })} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input type="text" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayTarget(null)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">Cancel</button>
            <button type="submit" className={`px-4 py-2 text-xs font-medium text-white rounded-lg ${isRefund ? 'bg-[#DC2626]' : 'bg-[#16A34A]'}`}>
              {isRefund ? 'Confirm Refund' : 'Record Payment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
