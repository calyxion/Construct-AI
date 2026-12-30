import React, { useState, useEffect } from 'react';
import { CreditCard, CheckCircle, ShieldAlert, MessageSquare, Pencil, Save, X } from 'lucide-react';
import axios from 'axios';

export default function CompliancePaymentsPage() {
  const [fines, setFines] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editAmount, setEditAmount] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [paymentLog, setPaymentLog] = useState(null);
  const [smsLog, setSmsLog] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const fetchFines = async () => {
      try {
        const res = await axios.get('/api/compliance/fines/pending');
        setFines(Array.isArray(res.data) ? res.data : []);
      } catch (e) {
        console.warn(e);
      }
    };
    fetchFines();
  }, []);

  const startEdit = (fine) => {
    setEditingId(fine.id);
    setEditAmount(String(fine.amount));
    setErrorMsg('');
  };

  const saveEdit = async (fineId) => {
    const numeric = parseFloat(editAmount);
    if (Number.isNaN(numeric) || numeric <= 0 || numeric > 100000) {
      setErrorMsg('Enter an amount between 0.01 and 100,000.');
      return;
    }
    setSavingId(fineId);
    setErrorMsg('');
    try {
      const res = await axios.patch(`/api/compliance/fine/${fineId}`, { amount: numeric });
      setFines((prev) =>
        prev.map((f) => (f.id === fineId ? { ...f, amount: res.data?.amount ?? numeric } : f))
      );
      setEditingId(null);
    } catch (e) {
      setErrorMsg(e.response?.data?.detail || 'Could not update fine amount.');
    } finally {
      setSavingId(null);
    }
  };

  const payFine = async (fine) => {
    try {
      const res = await axios.post('/api/compliance/fine/pay', {
        worker_id: fine.worker_id,
        violation_id: fine.id,
        amount: fine.amount,
        manager_approval: true,
      });
      setPaymentLog(res.data);
      setTimeout(() => setPaymentLog(null), 8000);
    } catch (e) {
      setErrorMsg(e.response?.data?.detail || 'Payment request failed.');
    }
  };

  const sendSms = async (fine) => {
    try {
      const res = await axios.post('/api/compliance/fine/sms', {
        worker_id: fine.worker_id,
        violation_type: fine.type,
        amount: fine.amount,
      });
      setSmsLog(res.data);
      setTimeout(() => setSmsLog(null), 8000);
    } catch (e) {
      setErrorMsg(e.response?.data?.detail || 'SMS request failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2.5">
          <CreditCard className="w-6 h-6 text-amber-500" /> Compliance Fines
        </h2>
        <p className="text-sm text-slate-500">
          Review pending fines, edit amounts, send SMS notices, or approve payments. Payments and SMS are simulated in demo mode.
        </p>
      </div>

      {errorMsg && (
        <div className="glass-panel border border-red-500/40 bg-red-500/10 p-3.5 text-xs font-semibold text-red-400">
          {errorMsg}
        </div>
      )}

      {paymentLog && (
        <div className="glass-panel border border-emerald-500/40 bg-emerald-500/10 p-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-emerald-400 font-bold text-sm flex items-center gap-2">
              <CheckCircle className="w-4 h-4" /> Payment Recorded
            </div>
            <div className="text-slate-300 text-xs mt-1">{paymentLog.message}</div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-slate-500 text-[11px]">Reference</div>
            <div className="text-slate-100 text-xs font-bold tabular-nums">{paymentLog.transaction_id}</div>
          </div>
        </div>
      )}

      {smsLog && (
        <div className="glass-panel border border-blue-500/40 bg-blue-500/10 p-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-blue-400 font-bold text-sm flex items-center gap-2">
              <MessageSquare className="w-4 h-4" /> SMS Sent
            </div>
            <div className="text-slate-300 text-xs mt-1">{smsLog.message_body}</div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-slate-500 text-[11px]">Recipient</div>
            <div className="text-slate-100 text-xs font-bold tabular-nums">{smsLog.recipient}</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {fines.map((f) => {
          const isEditing = editingId === f.id;
          return (
            <div key={f.id} className="glass-panel p-6 space-y-5">
              <div className="flex justify-between items-start gap-4">
                <div className="min-w-0">
                  <span className="bg-red-500/15 text-red-400 text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 mb-2">
                    <ShieldAlert className="w-3 h-3" /> Pending fine
                  </span>
                  <h4 className="text-base font-bold text-slate-100">{f.type}</h4>
                  <div className="text-slate-500 text-xs mt-1">
                    {f.worker_id} · {f.date} · {f.id}
                  </div>
                </div>

                {isEditing ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="1"
                      max="100000"
                      step="0.01"
                      value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                      className="w-24 rounded-lg px-2.5 py-1.5 text-sm font-bold text-slate-100 tabular-nums focus:outline-none focus:border-amber-500"
                      aria-label="Edit fine amount"
                    />
                    <button
                      type="button"
                      onClick={() => saveEdit(f.id)}
                      disabled={savingId === f.id}
                      className="p-2 rounded-lg bg-amber-500 text-slate-950 cursor-pointer cx-inline-btn"
                      aria-label="Save amount"
                    >
                      <Save className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-2 rounded-lg border border-slate-700 text-slate-400 cursor-pointer cx-inline-btn"
                      aria-label="Cancel edit"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-2xl font-bold text-slate-100 tabular-nums">${Number(f.amount).toFixed(2)}</div>
                    <button
                      type="button"
                      onClick={() => startEdit(f)}
                      className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-slate-100 cursor-pointer cx-inline-btn"
                      aria-label={`Edit amount for ${f.id}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => payFine(f)}
                  className="flex-1 bg-amber-500 text-slate-950 font-bold py-2.5 rounded-lg text-xs cursor-pointer"
                >
                  Approve & pay
                </button>
                <button
                  type="button"
                  onClick={() => sendSms(f)}
                  className="flex-1 bg-white border border-slate-700 text-slate-100 font-semibold py-2.5 rounded-lg inline-flex items-center justify-center gap-2 text-xs cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" /> Send SMS
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
