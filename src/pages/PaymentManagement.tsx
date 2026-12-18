import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { CreditCard, CheckCircle, Clock, Edit3, DollarSign } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { paymentStatusLabel } from '../utils/format';

export default function PaymentManagement() {
  const { currentUser, users } = useAuth();
  const { payments, workers, attendanceRecords, capturerAttendanceRecords, confirmPayment, settings, generateEarningsAndPayments } = useWMS();
  const { t, tr, fmtCurrency } = useTranslation();
  const [selectedPayment, setSelectedPayment] = useState<any | null>(null);

  const [amountPaidInput, setAmountPaidInput] = useState<number>(0);
  const [statusInput, setStatusInput] = useState<'Paid' | 'Partially Paid' | 'Not Paid'>('Paid');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const isCapturer = currentUser?.role === 'CAPTURER';
  const myPayments = isCapturer ? payments.filter(p => p.capturerId === currentUser.uid) : payments;

  const summaries = useMemo(() => {
    const capturers = users.filter(u => u.role === 'CAPTURER');
    const scopedWorkers = isCapturer ? workers.filter(w => w.capturerId === currentUser?.uid) : workers;
    const scopedAttendance = isCapturer
      ? attendanceRecords.filter(a => scopedWorkers.some(w => w.workerId === a.workerId))
      : attendanceRecords;
    const scopedCapturerAtt = isCapturer
      ? capturerAttendanceRecords.filter(a => a.capturerId === currentUser?.uid)
      : capturerAttendanceRecords;
    const workerEarned = scopedAttendance.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? 0) : 0), 0);
    const workerPaid = payments.filter(p => p.memberType !== 'CAPTURER' && scopedWorkers.some(w => w.workerId === p.workerId)).reduce((s, p) => s + Number(p.amountPaid || 0), 0);
    const capturerEarned = scopedCapturerAtt.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? 0) : 0), 0);
    const capturerPaid = payments.filter(p => p.memberType === 'CAPTURER' && (isCapturer ? p.capturerId === currentUser?.uid : true)).reduce((s, p) => s + Number(p.amountPaid || 0), 0);
    const teamEarned = workerEarned + capturerEarned;
    const teamPaid = workerPaid + capturerPaid;
    return {
      workerPresent: scopedAttendance.filter(a => a.status === 'PRESENT').length,
      workerAbsent: scopedAttendance.filter(a => a.status === 'ABSENT').length,
      workerEarned, workerPaid, workerBalance: Math.max(0, workerEarned - workerPaid),
      capturerPresent: scopedCapturerAtt.filter(a => a.status === 'PRESENT').length,
      capturerAbsent: scopedCapturerAtt.filter(a => a.status === 'ABSENT').length,
      capturerEarned, capturerPaid, capturerBalance: Math.max(0, capturerEarned - capturerPaid),
      teamWorkers: scopedWorkers.length,
      teamAttendance: scopedAttendance.length + scopedCapturerAtt.length,
      teamEarned, teamPaid, teamBalance: Math.max(0, teamEarned - teamPaid),
      capturerCount: isCapturer ? 1 : capturers.length,
      capturerRates: isCapturer ? (currentUser?.dailyRate || 5000) : capturers.reduce((s, c) => s + Number(c.dailyRate || 5000), 0),
    };
  }, [users, workers, attendanceRecords, capturerAttendanceRecords, payments, isCapturer, currentUser]);

  const handleOpenVerifyModal = (payment: any) => {
    setSelectedPayment(payment);
    setAmountPaidInput(payment.amountPaid || payment.totalEarned || 0);
    setStatusInput(payment.paymentStatus === 'Paid' ? 'Paid' : payment.paymentStatus === 'Partially Paid' ? 'Partially Paid' : 'Not Paid');
    setReference(payment.reference || '');
    setNotes(payment.notes || '');
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPayment) return;
    confirmPayment(selectedPayment.paymentId, Number(amountPaidInput), statusInput, reference, notes);
    setSelectedPayment(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{t.paymentManagementTitle}</h1>
          <p className="text-sm text-slate-700">{tr(t.configurePaymentCyclesMsg, { days: settings.paymentPeriodDays })}</p>
        </div>
        {!isCapturer && (
          <button
            onClick={generateEarningsAndPayments}
            className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg shadow-blue-600/30 flex items-center space-x-2 text-sm"
          >
            <DollarSign className="w-4 h-4" />
            <span>{t.prepareCyclePayments}</span>
          </button>
        )}
      </div>

      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h2 className="font-bold text-slate-800 mb-3">{t.workersSummary}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
            <div><p className="text-xs text-slate-700">{t.presentDays}</p><p className="font-bold text-emerald-700">{summaries.workerPresent}</p></div>
            <div><p className="text-xs text-slate-700">{t.absent}</p><p className="font-bold text-rose-700">{summaries.workerAbsent}</p></div>
            <div><p className="text-xs text-slate-700">{t.totalEarned}</p><p className="font-bold">{fmtCurrency(summaries.workerEarned)}</p></div>
            <div><p className="text-xs text-slate-700">{t.totalPaidLabel}</p><p className="font-bold">{fmtCurrency(summaries.workerPaid)}</p></div>
            <div><p className="text-xs text-slate-700">{t.remainingBalanceLabel}</p><p className="font-bold text-amber-700">{fmtCurrency(summaries.workerBalance)}</p></div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h2 className="font-bold text-slate-800 mb-3">{t.capturersSummary}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
            <div><p className="text-xs text-slate-700">{t.presentDays}</p><p className="font-bold text-emerald-700">{summaries.capturerPresent}</p></div>
            <div><p className="text-xs text-slate-700">{t.absent}</p><p className="font-bold text-rose-700">{summaries.capturerAbsent}</p></div>
            <div><p className="text-xs text-slate-700">{t.capturerDailyRate}</p><p className="font-bold">{fmtCurrency(summaries.capturerRates)}</p></div>
            <div><p className="text-xs text-slate-700">{t.totalEarned}</p><p className="font-bold">{fmtCurrency(summaries.capturerEarned)}</p></div>
            <div><p className="text-xs text-slate-700">{t.remainingBalanceLabel}</p><p className="font-bold text-amber-700">{fmtCurrency(summaries.capturerBalance)}</p></div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h2 className="font-bold text-slate-800 mb-3">{t.teamsSummary}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
            <div><p className="text-xs text-slate-700">{t.workerCount}</p><p className="font-bold">{summaries.teamWorkers}</p></div>
            <div><p className="text-xs text-slate-700">{t.totalTeamAttendance}</p><p className="font-bold">{summaries.teamAttendance}</p></div>
            <div><p className="text-xs text-slate-700">{t.totalTeamEarnings}</p><p className="font-bold">{fmtCurrency(summaries.teamEarned)}</p></div>
            <div><p className="text-xs text-slate-700">{t.totalPaidLabel}</p><p className="font-bold">{fmtCurrency(summaries.teamPaid)}</p></div>
            <div><p className="text-xs text-slate-700">{t.totalTeamPaymentObligations}</p><p className="font-bold text-amber-700">{fmtCurrency(summaries.teamBalance)}</p></div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs min-w-[900px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-3">{t.workerName}</th>
              <th className="p-3">{t.nidPhoneHeader}</th>
              <th className="p-3">{t.capturer}</th>
              <th className="p-3">{t.presentAbsentHeader}</th>
              <th className="p-3">{t.totalEarned}</th>
              <th className="p-3">{t.paid}</th>
              <th className="p-3">{t.balanceDue}</th>
              <th className="p-3">{t.status}</th>
              <th className="p-3 text-center">{t.actionLabel}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {myPayments.map(payment => (
              <tr key={payment.paymentId} className="hover:bg-slate-50">
                <td className="p-3 font-semibold text-slate-800">{payment.workerName}{payment.memberType === 'CAPTURER' && <span className="ml-2 text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">{t.capturer}</span>}</td>
                <td className="p-3 text-slate-800 font-mono">{payment.nationalId || 'N/A'}<br/>{payment.phoneNumber}</td>
                <td className="p-3 text-slate-800">{payment.capturerName || t.capturer}</td>
                <td className="p-3 font-bold text-slate-800">
                  <span className="text-emerald-600">{payment.presentDays || 0} P</span> / <span className="text-rose-600">{payment.absentDays || 0} A</span>
                </td>
                <td className="p-3 font-bold text-slate-800">{fmtCurrency(Number(payment.totalEarned || payment.amount || 0))}</td>
                <td className="p-3 font-semibold text-emerald-600">{fmtCurrency(Number(payment.amountPaid || 0))}</td>
                <td className="p-3 font-bold text-rose-600">{fmtCurrency(Number(payment.remainingBalance !== undefined ? payment.remainingBalance : (payment.totalEarned || payment.amount || 0)))}</td>
                <td className="p-3">
                  <span className={`px-2.5 py-1 rounded-full font-bold text-[10px] ${payment.paymentStatus === 'Paid' ? 'bg-emerald-100 text-emerald-700' : payment.paymentStatus === 'Partially Paid' ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'}`}>
                    {paymentStatusLabel(t, payment.paymentStatus)}
                  </span>
                </td>
                <td className="p-3 text-center">
                  {!isCapturer && (
                    <button
                      onClick={() => handleOpenVerifyModal(payment)}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-sm transition-all flex items-center justify-center space-x-1 mx-auto"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{t.verify}</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {myPayments.length === 0 && (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-400">{t.noPaymentRecordsMsg}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Individual Payment Verification Modal */}
      {selectedPayment && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 mb-1">{t.verifyPayment}</h3>
            <p className="text-xs text-slate-700 mb-4">{t.workerColon} <span className="font-semibold text-slate-800">{selectedPayment.workerName}</span></p>
            
            <div className="bg-slate-50 p-4 rounded-2xl mb-4 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-700">{t.presentDaysColon}</span>
                <span className="font-bold text-emerald-600">{selectedPayment.presentDays || 0} {t.daysUnit}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-700">{t.dailyRateColon}</span>
                <span className="font-bold text-slate-800">{fmtCurrency(selectedPayment.dailyRate || settings.defaultDailyRate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-700">{t.totalEarnedColon}</span>
                <span className="font-bold text-blue-600">{fmtCurrency(selectedPayment.totalEarned || selectedPayment.amount || 0)}</span>
              </div>
            </div>

            <form onSubmit={handleConfirm} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.amountActuallyPaidLabel}</label>
                <input
                  type="number"
                  required
                  value={amountPaidInput}
                  onChange={e => setAmountPaidInput(Number(e.target.value))}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.paymentStatusVerificationLabel}</label>
                <select
                  value={statusInput}
                  onChange={e => setStatusInput(e.target.value as any)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
                >
                  <option value="Paid">{t.paidFullOption}</option>
                  <option value="Partially Paid">{t.partiallyPaidOption}</option>
                  <option value="Not Paid">{t.notPaidOption}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.transactionReference}</label>
                <input
                  type="text"
                  required
                  value={reference}
                  onChange={e => setReference(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder={t.transactionRefPh}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.notesOptionalLabel}</label>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder={t.notesPh}
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedPayment(null)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-800 rounded-xl text-sm font-semibold hover:bg-slate-200"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-semibold hover:bg-emerald-700 shadow-lg shadow-emerald-600/30"
                >
                  {t.confirmVerification}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
