import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, ShoppingBag, PackagePlus, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusLabel, formatINR, TableSkeleton } from '../components/ui/CommonUI';
import { toast } from 'react-toastify';

export default function PharmacyPage() {
  const { hasRole } = useAuth();
  const [medicines, setMedicines] = useState<any[]>([]);
  const [stockSummary, setStockSummary] = useState<any>(null);
  const [patients, setPatients] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [medModal, setMedModal] = useState(false);
  const [medForm, setMedForm] = useState({
    medicineName: '',
    genericName: '',
    category: 'Antibiotic',
    manufacturer: '',
    supplierName: '',
    minimumStock: 30,
    batchNumber: '',
    expiryDate: '',
    purchasePrice: 10,
    sellingPrice: 18,
    quantity: 100,
  });

  const [batchTarget, setBatchTarget] = useState<any>(null);
  const [batchForm, setBatchForm] = useState({ batchNumber: '', expiryDate: '', purchasePrice: 10, sellingPrice: 18, quantity: 50, supplierId: '' });

  const [saleModal, setSaleModal] = useState(false);
  const [saleForm, setSaleForm] = useState({ patientId: '', prescriptionId: '', batchId: '', quantity: 1 });

  const canManage = hasRole('Super Admin', 'Hospital Admin', 'Pharmacist');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, stRes, pRes, rxRes] = await Promise.all([
        api.get('/medicines', { params: { search } }),
        api.get('/pharmacy/stock'),
        api.get('/patients', { params: { limit: 100 } }),
        api.get('/prescriptions', { params: { limit: 50 } }),
      ]);
      setMedicines(mRes.data.data || []);
      setStockSummary(stRes.data);
      setPatients(pRes.data.data || []);
      setPrescriptions((rxRes.data.data || []).filter((rx: any) => !rx.dispensed));
    } catch (err) {
      toast.error(getApiError(err, 'Failed to load pharmacy inventory.'));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleAddMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/medicines', medForm);
      toast.success('Medicine and initial stock batch added.');
      setMedModal(false);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchTarget) return;
    try {
      await api.post('/pharmacy/batches', { ...batchForm, medicineId: batchTarget._id });
      toast.success(`Stock batch added for ${batchTarget.medicineName}.`);
      setBatchTarget(null);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleDispenseSale = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/pharmacy/sales', {
        patientId: saleForm.patientId,
        prescriptionId: saleForm.prescriptionId || null,
        items: [{ batchId: saleForm.batchId, quantity: Number(saleForm.quantity) }],
      });
      toast.success('Medicine dispensed and stock automatically updated.');
      setSaleModal(false);
      setSaleForm({ patientId: '', prescriptionId: '', batchId: '', quantity: 1 });
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const allAvailableBatches = medicines.flatMap((m) =>
    (m.batches || [])
      .filter((b: any) => Number(b.quantity) > 0)
      .map((b: any) => ({ ...b, medicineName: m.medicineName }))
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Pharmacy & Inventory Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Batch stock tracking, expiry surveillance, low-stock alerts, and prescription dispensing
          </p>
        </div>
        {canManage && (
          <div className="flex items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => setSaleModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-lg"
            >
              <ShoppingBag className="w-4 h-4" />
              Dispense / Sale
            </button>
            <button
              type="button"
              onClick={() => setMedModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Add Medicine
            </button>
          </div>
        )}
      </div>

      {/* Alert KPIs */}
      {stockSummary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Catalog Medicines</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{stockSummary.summary.totalMedicines}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Low Stock Alerts</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#D97706] mt-1">{stockSummary.summary.lowStockCount}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Out of Stock</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#DC2626] mt-1">{stockSummary.summary.outOfStockCount}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Expiring Within 45d</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#D97706] mt-1">{stockSummary.summary.expiringSoonCount}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Expired Batches</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#DC2626] mt-1">{stockSummary.summary.expiredCount}</p>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicines by name, generic name, manufacturer..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
      </div>

      {/* Medicines Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Medicine ID</th>
                  <th className="py-3 px-4">Medicine & Generic</th>
                  <th className="py-3 px-4">Category / Manufacturer</th>
                  <th className="py-3 px-4 text-right">Selling Price</th>
                  <th className="py-3 px-4 text-right">Stock / Min</th>
                  <th className="py-3 px-4">Nearest Expiry</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Restock</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {medicines.map((m) => (
                  <tr key={m._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#2563EB]">{m.medicineId}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{m.medicineName}</div>
                      <div className="text-xs text-slate-500">{m.genericName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{m.category}</div>
                      <div className="text-slate-400">{m.manufacturer}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-900">
                      {formatINR(m.sellingPrice)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      <span className={m.totalQuantity <= m.minimumStock ? 'font-bold text-[#DC2626]' : 'text-slate-900'}>
                        {m.totalQuantity}
                      </span>
                      <span className="text-slate-400"> / {m.minimumStock}</span>
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap">
                      {m.nearestExpiry ? (
                        <span className={m.isExpired ? 'text-[#DC2626] font-semibold' : m.isExpiringSoon ? 'text-[#D97706] font-semibold inline-flex items-center gap-1' : 'text-slate-600'}>
                          {(m.isExpired || m.isExpiringSoon) && <AlertTriangle className="w-3.5 h-3.5" />}
                          {format(new Date(m.nearestExpiry), 'dd MMM yyyy')}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={m.stockStatus} />
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setBatchTarget(m);
                            setBatchForm({
                              batchNumber: `BCH-${Date.now().toString().slice(-5)}`,
                              expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                              purchasePrice: m.purchasePrice || 10,
                              sellingPrice: m.sellingPrice || 18,
                              quantity: 100,
                              supplierId: m.supplierName || '',
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2563EB] border border-blue-200 rounded-md hover:bg-blue-50"
                        >
                          <PackagePlus className="w-3.5 h-3.5" />
                          Add Batch
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Medicine Modal */}
      <Modal open={medModal} onClose={() => setMedModal(false)} title="Add Medicine & Initial Batch">
        <form onSubmit={handleAddMedicine} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Medicine Name *</label>
              <input type="text" required value={medForm.medicineName} onChange={(e) => setMedForm({ ...medForm, medicineName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Generic Name *</label>
              <input type="text" required value={medForm.genericName} onChange={(e) => setMedForm({ ...medForm, genericName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
              <input type="text" required value={medForm.category} onChange={(e) => setMedForm({ ...medForm, category: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Manufacturer *</label>
              <input type="text" required value={medForm.manufacturer} onChange={(e) => setMedForm({ ...medForm, manufacturer: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
              <input type="text" value={medForm.supplierName} onChange={(e) => setMedForm({ ...medForm, supplierName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Minimum Stock Alert Level *</label>
              <input type="number" min={1} required value={medForm.minimumStock} onChange={(e) => setMedForm({ ...medForm, minimumStock: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Initial Batch # *</label>
              <input type="text" required value={medForm.batchNumber} onChange={(e) => setMedForm({ ...medForm, batchNumber: e.target.value })} className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date *</label>
              <input type="date" required value={medForm.expiryDate} onChange={(e) => setMedForm({ ...medForm, expiryDate: e.target.value })} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
              <input type="number" min={0} required value={medForm.quantity} onChange={(e) => setMedForm({ ...medForm, quantity: Number(e.target.value) })} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Price (₹)</label>
              <input type="number" step="0.01" min={0} value={medForm.purchasePrice} onChange={(e) => setMedForm({ ...medForm, purchasePrice: Number(e.target.value) })} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Selling Price (₹)</label>
              <input type="number" step="0.01" min={0} value={medForm.sellingPrice} onChange={(e) => setMedForm({ ...medForm, sellingPrice: Number(e.target.value) })} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setMedModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">Save Medicine</button>
          </div>
        </form>
      </Modal>

      {/* Restock Batch Modal */}
      <Modal open={Boolean(batchTarget)} onClose={() => setBatchTarget(null)} title={`Add Stock Batch — ${batchTarget?.medicineName}`} maxWidth="max-w-md">
        <form onSubmit={handleAddBatch} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Batch Number *</label>
              <input type="text" required value={batchForm.batchNumber} onChange={(e) => setBatchForm({ ...batchForm, batchNumber: e.target.value })} className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date *</label>
              <input type="date" required value={batchForm.expiryDate} onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
              <input type="number" min={1} required value={batchForm.quantity} onChange={(e) => setBatchForm({ ...batchForm, quantity: Number(e.target.value) })} className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Selling Price (₹)</label>
              <input type="number" step="0.01" min={0} value={batchForm.sellingPrice} onChange={(e) => setBatchForm({ ...batchForm, sellingPrice: Number(e.target.value) })} className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBatchTarget(null)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">Add Stock</button>
          </div>
        </form>
      </Modal>

      {/* Dispense / Pharmacy Sale Modal */}
      <Modal open={saleModal} onClose={() => setSaleModal(false)} title="Dispense Prescription / Pharmacy Sale" maxWidth="max-w-lg">
        <form onSubmit={handleDispenseSale} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
            <select required value={saleForm.patientId} onChange={(e) => setSaleForm({ ...saleForm, patientId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="">Select patient</option>
              {patients.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.fullName} ({p.patientId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Link Pending Prescription (Optional)</label>
            <select value={saleForm.prescriptionId} onChange={(e) => setSaleForm({ ...saleForm, prescriptionId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="">Walk-in / OTC Dispensing</option>
              {prescriptions.map((rx) => (
                <option key={rx._id} value={rx._id}>
                  {rx.prescriptionId} — {rx.patientName} ({rx.diagnosis})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Medicine Batch *</label>
              <select required value={saleForm.batchId} onChange={(e) => setSaleForm({ ...saleForm, batchId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Select available batch</option>
                {allAvailableBatches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.medicineName} ({b.batchNumber} · {b.quantity} avail · {formatINR(b.sellingPrice)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
              <input type="number" min={1} required value={saleForm.quantity} onChange={(e) => setSaleForm({ ...saleForm, quantity: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSaleModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#0D9488] rounded-lg">Dispense & Deduct Stock</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
