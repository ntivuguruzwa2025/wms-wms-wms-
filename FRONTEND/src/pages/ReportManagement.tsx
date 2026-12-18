import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { FileText, Download, CalendarCheck, FileSpreadsheet } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { documentService } from '../services/documentService';
import { useTranslation } from '../hooks/useTranslation';
import { paymentStatusLabel, roleLabel } from '../utils/format';
import { WORKER_TYPE_LABEL_KEY } from '../utils/workerTypes';

export default function ReportManagement() {
  const { currentUser, users } = useAuth();
  const { workers, earnings, payments, attendanceRecords, capturerAttendanceRecords } = useWMS();
  const { t, tr, fmtDate } = useTranslation();
  const [reportType, setReportType] = useState('workers');
  const [dateRangeStart, setDateRangeStart] = useState('');
  const [dateRangeEnd, setDateRangeEnd] = useState('');
  const [filterWorker, setFilterWorker] = useState('');
  const [filterWorkerType, setFilterWorkerType] = useState('');
  const [filterCapturer, setFilterCapturer] = useState('');

  const isCapturer = currentUser?.role === 'CAPTURER';
  const myWorkers = isCapturer ? workers.filter(w => w.capturerId === currentUser.uid) : workers;
  const myWorkerIds = new Set(myWorkers.map(w => w.workerId));
  const myEarnings = isCapturer ? earnings.filter(e => myWorkerIds.has(e.workerId)) : earnings;
  const myPayments = isCapturer ? payments.filter(p => myWorkerIds.has(p.workerId)) : payments;
  const myAttendance = isCapturer ? attendanceRecords.filter(a => myWorkerIds.has(a.workerId)) : attendanceRecords;

  const attendanceReportData = myWorkers.map(w => {
    const workerAttendance = myAttendance.filter(a => a.workerId === w.workerId);
    const presentDays = workerAttendance.filter(a => a.status === 'PRESENT').length;
    const absentDays = workerAttendance.filter(a => a.status === 'ABSENT').length;
    const totalEarned = workerAttendance.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? w.dailyRate ?? 0) : 0), 0);
    return {
      workerName: w.fullName,
      phoneNumber: w.phoneNumber,
      nationalId: w.nationalId,
      workerType: w.workerType || '',
      presentDays,
      absentDays,
      totalRecorded: presentDays + absentDays,
      totalEarned
    };
  });

  const allCapturers = isCapturer ? users.filter(u => u.uid === currentUser?.uid) : users.filter(u => u.role === 'CAPTURER');
  const capturerReportData = allCapturers.map(c => {
    const rows = capturerAttendanceRecords.filter(a => a.capturerId === c.uid);
    const presentDays = rows.filter(a => a.status === 'PRESENT').length;
    const absentDays = rows.filter(a => a.status === 'ABSENT').length;
    const totalEarned = rows.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? c.dailyRate ?? 0) : 0), 0);
    const capPayments = payments.filter(p => p.memberType === 'CAPTURER' && p.capturerId === c.uid);
    const totalPaid = capPayments.reduce((s, p) => s + Number(p.amountPaid || 0), 0);
    return {
      capturerName: c.fullName,
      contact: `${c.email} / ${c.phoneNumber}`,
      location: c.assignedLocationName || c.assignedLocation || '',
      dailyRate: c.dailyRate || 5000,
      presentDays, absentDays, totalEarned, totalPaid,
      balance: Math.max(0, totalEarned - totalPaid),
    };
  });

  const teamReportData = allCapturers.map(c => {
    const team = myWorkers.filter(w => w.capturerId === c.uid);
    const teamIds = new Set(team.map(w => w.workerId));
    const teamAtt = myAttendance.filter(a => teamIds.has(a.workerId));
    const workerEarned = teamAtt.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? 0) : 0), 0);
    const capRows = capturerAttendanceRecords.filter(a => a.capturerId === c.uid);
    const capturerEarned = capRows.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? 0) : 0), 0);
    const teamPayments = payments.filter(p => p.capturerId === c.uid || teamIds.has(p.workerId));
    const totalPaid = teamPayments.reduce((s, p) => s + Number(p.amountPaid || 0), 0);
    const obligations = workerEarned + capturerEarned;
    return {
      capturerName: c.fullName,
      workerCount: team.length,
      teamAttendance: teamAtt.length + capRows.length,
      workerEarned, capturerEarned, obligations, totalPaid,
      balance: Math.max(0, obligations - totalPaid),
    };
  });

  // Paid Workers Report: workers who have received payments
  const paidWorkersReportData = myPayments
    .filter(p => p.memberType === 'WORKER' || !p.memberType)
    .filter(p => p.amountPaid > 0 || p.paymentStatus === 'Paid' || p.paymentStatus === 'Partially Paid')
    .filter(p => {
      if (dateRangeStart && p.paymentDate && p.paymentDate < dateRangeStart) return false;
      if (dateRangeEnd && p.paymentDate && p.paymentDate > dateRangeEnd) return false;
      if (filterWorker && p.workerId !== filterWorker) return false;
      if (filterWorkerType) {
        const w = myWorkers.find(w => w.workerId === p.workerId);
        if (!w || w.workerType !== filterWorkerType) return false;
      }
      if (filterCapturer && p.capturerId !== filterCapturer) return false;
      return true;
    })
    .map(p => {
      const w = myWorkers.find(w => w.workerId === p.workerId);
      return {
        workerName: p.workerName || w?.fullName || '',
        nationalId: p.nationalId || w?.nationalId || '',
        phoneNumber: p.phoneNumber || w?.phoneNumber || '',
        workerType: w?.workerType || '',
        capturerName: p.capturerName || '',
        paymentPeriod: `${p.paymentPeriodStart} ${t.toLabel} ${p.paymentPeriodEnd}`,
        totalEarned: p.totalEarned,
        amountPaid: p.amountPaid,
        paymentDate: p.paymentDate || '',
        paymentStatus: p.paymentStatus,
        reference: p.reference || '',
      };
    });

  // Unpaid Workers Report: workers with outstanding payments
  const unpaidWorkersReportData = myWorkers
    .map(w => {
      const workerPayments = myPayments.filter(p => p.workerId === w.workerId && (p.memberType === 'WORKER' || !p.memberType));
      const totalEarned = workerPayments.reduce((s, p) => s + (p.totalEarned || 0), 0);
      const totalPaid = workerPayments.reduce((s, p) => s + (p.amountPaid || 0), 0);
      const remainingBalance = Math.max(0, totalEarned - totalPaid);
      const latestPayment = workerPayments.length > 0 ? workerPayments[workerPayments.length - 1] : null;
      const presentDays = workerPayments.reduce((s, p) => s + (p.presentDays || 0), 0);
      const paymentStatus = remainingBalance <= 0 ? 'Paid' : totalPaid > 0 ? 'Partially Paid' : 'Unpaid';
      return {
        workerName: w.fullName,
        nationalId: w.nationalId,
        phoneNumber: w.phoneNumber,
        workerType: w.workerType || '',
        capturerName: w.capturerName || '',
        paymentPeriod: latestPayment ? `${latestPayment.paymentPeriodStart} ${t.toLabel} ${latestPayment.paymentPeriodEnd}` : '',
        presentDays,
        totalEarned,
        amountPaid: totalPaid,
        remainingBalance,
        paymentStatus,
      };
    })
    .filter(r => r.remainingBalance > 0)
    .filter(r => {
      if (filterWorker) {
        const w = myWorkers.find(w => w.workerId === filterWorker);
        if (!w || r.workerName !== w.fullName) return false;
      }
      if (filterWorkerType && r.workerType !== filterWorkerType) return false;
      return true;
    });

  // Report Summary
  const totalPaidWorkers = paidWorkersReportData.length;
  const totalPartiallyPaidWorkers = unpaidWorkersReportData.filter(r => r.paymentStatus === 'Partially Paid').length;
  const totalUnpaidWorkers = unpaidWorkersReportData.filter(r => r.paymentStatus === 'Unpaid').length;
  const totalAmountPaid = paidWorkersReportData.reduce((s, r) => s + r.amountPaid, 0);
  const totalOutstandingBalance = unpaidWorkersReportData.reduce((s, r) => s + r.remainingBalance, 0);

  const allWorkerTypes = [...new Set(myWorkers.map(w => w.workerType || '').filter(t => t))];
  const workerTypeReportData = allWorkerTypes.map(type => {
    const typeWorkers = myWorkers.filter(w => w.workerType === type);
    const ids = new Set(typeWorkers.map(w => w.workerId));
    const rows = myAttendance.filter(a => ids.has(a.workerId));
    return {
      workerType: type || '',
      workerCount: typeWorkers.length,
      presentDays: rows.filter(a => a.status === 'PRESENT').length,
      absentDays: rows.filter(a => a.status === 'ABSENT').length,
      totalEarned: rows.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? 0) : 0), 0),
    };
  });


  // Localized row objects keyed by the active language's labels (PDF/Excel/CSV/Word exports).
  const localizedRows = () => {
    if (reportType === 'workers') return { fields: [t.fullName, t.phone, t.nationalId, t.workerType, t.dailyPaymentAmount, t.registrationDate], rows: myWorkers.map(w => ({ [t.fullName]: w.fullName, [t.phone]: w.phoneNumber, [t.nationalId]: w.nationalId,       [t.workerType]: w.workerType || '', [t.dailyPaymentAmount]: w.dailyRate || 0, [t.registrationDate]: w.registrationDate })) };
    if (reportType === 'attendance') return { fields: [t.workerName, t.workerType, t.phone, t.presentDays, t.absentDaysLabel, t.totalDaysLabel, t.totalEarned], rows: attendanceReportData.map(r => ({ [t.workerName]: r.workerName, [t.workerType]: r.workerType, [t.phone]: r.phoneNumber, [t.presentDays]: r.presentDays, [t.absentDaysLabel]: r.absentDays, [t.totalDaysLabel]: r.totalRecorded, [t.totalEarned]: r.totalEarned })) };
    if (reportType === 'earnings') return { fields: [t.workerName, t.presentDays, t.dailyRateLabel, t.totalAmount], rows: myEarnings.map(e => ({ [t.workerName]: e.workerName, [t.presentDays]: e.presentDays, [t.dailyRateLabel]: e.dailyRate, [t.totalAmount]: e.totalAmount })) };
    if (reportType === 'worker-types') return { fields: [t.workerType, t.workerCount, t.presentDays, t.absentDaysLabel, t.totalEarned], rows: workerTypeReportData.map(r => ({ [t.workerType]: r.workerType, [t.workerCount]: r.workerCount, [t.presentDays]: r.presentDays, [t.absentDaysLabel]: r.absentDays, [t.totalEarned]: r.totalEarned })) };
    if (reportType === 'capturers') return { fields: [t.capturer, t.contactInformation, t.assignedLocation, t.dailyRate, t.presentDays, t.absentDaysLabel, t.totalEarned, t.totalPaidLabel, t.remainingBalanceLabel], rows: capturerReportData.map(r => ({ [t.capturer]: r.capturerName, [t.contactInformation]: r.contact, [t.assignedLocation]: r.location, [t.dailyRate]: r.dailyRate, [t.presentDays]: r.presentDays, [t.absentDaysLabel]: r.absentDays, [t.totalEarned]: r.totalEarned, [t.totalPaidLabel]: r.totalPaid, [t.remainingBalanceLabel]: r.balance })) };
    if (reportType === 'teams') return { fields: [t.capturer, t.workerCount, t.totalTeamAttendance, t.dailyEarnings, t.capturerEarnings, t.totalTeamPaymentObligations, t.totalPaidLabel, t.remainingBalanceLabel], rows: teamReportData.map(r => ({ [t.capturer]: r.capturerName, [t.workerCount]: r.workerCount, [t.totalTeamAttendance]: r.teamAttendance, [t.dailyEarnings]: r.workerEarned, [t.capturerEarnings]: r.capturerEarned, [t.totalTeamPaymentObligations]: r.obligations, [t.totalPaidLabel]: r.totalPaid, [t.remainingBalanceLabel]: r.balance })) };
    if (reportType === 'paid-workers') return { fields: [t.workerName, t.nationalId, t.phone, t.workerType, t.capturer, t.paymentPeriod, t.totalEarned, t.amountPaid, t.paymentDate, t.paymentStatus, t.reference], rows: paidWorkersReportData.map(r => ({ [t.workerName]: r.workerName, [t.nationalId]: r.nationalId, [t.phone]: r.phoneNumber, [t.workerType]: r.workerType, [t.capturer]: r.capturerName, [t.paymentPeriod]: r.paymentPeriod, [t.totalEarned]: r.totalEarned, [t.amountPaid]: r.amountPaid, [t.paymentDate]: r.paymentDate, [t.paymentStatus]: r.paymentStatus, [t.reference]: r.reference })) };
    if (reportType === 'unpaid-workers') return { fields: [t.workerName, t.nationalId, t.phone, t.workerType, t.capturer, t.paymentPeriod, t.presentDays, t.totalEarned, t.amountPaid, t.remainingBalance, t.paymentStatus], rows: unpaidWorkersReportData.map(r => ({ [t.workerName]: r.workerName, [t.nationalId]: r.nationalId, [t.phone]: r.phoneNumber, [t.workerType]: r.workerType, [t.capturer]: r.capturerName, [t.paymentPeriod]: r.paymentPeriod, [t.presentDays]: r.presentDays, [t.totalEarned]: r.totalEarned, [t.amountPaid]: r.amountPaid, [t.remainingBalance]: r.remainingBalance, [t.paymentStatus]: r.paymentStatus })) };
    return { fields: [t.workerName, t.periodLabel, t.amountRwfLabel, t.status], rows: myPayments.map(p => ({ [t.workerName]: p.workerName, [t.periodLabel]: `${p.paymentPeriodStart} ${t.toLabel} ${p.paymentPeriodEnd}`, [t.amountRwfLabel]: p.amount, [t.status]: paymentStatusLabel(t, p.paymentStatus) })) };
  };

  // Export filenames follow the active language (sheet/report word is localized).
  const fileBase = () => 'wms_' + t.reportSheetName.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + reportType;

  const exportPDF = async () => {
    const doc = new jsPDF();
    doc.text(tr(t.reportTitleMsg, { type: reportType.toUpperCase() }), 14, 20);
    doc.setFontSize(10);
    doc.text(tr(t.generatedByLabel, { name: currentUser?.fullName || '', role: roleLabel(t, currentUser?.role) }), 14, 28);
    doc.text(`${t.date}: ${fmtDate(new Date())}`, 14, 34);

    let tableData: any[] = [];
    let headers: string[] = [];

    if (reportType === 'workers') {
      headers = [t.fullName, t.phone, t.nationalId, t.workerType, t.dailyPaymentAmount, t.registrationDate];
      tableData = myWorkers.map(w => [w.fullName, w.phoneNumber, w.nationalId, w.workerType || '', w.dailyRate || 0, w.registrationDate]);
    } else if (reportType === 'attendance') {
      headers = [t.workerName, t.workerType, t.phone, t.presentDays, t.absentDaysLabel, t.totalDaysLabel, t.totalEarned];
      tableData = attendanceReportData.map(r => [r.workerName, r.workerType, r.phoneNumber, r.presentDays, r.absentDays, r.totalRecorded, r.totalEarned]);
    } else if (reportType === 'earnings') {
      headers = [t.workerName, t.presentDays, t.dailyRateLabel, `${t.totalAmount} (RWF)`];
      tableData = myEarnings.map(e => [e.workerName, e.presentDays, e.dailyRate, e.totalAmount]);
    } else if (reportType === 'worker-types') {
      headers = [t.workerType, t.workerCount, t.presentDays, t.absentDaysLabel, t.totalEarned];
      tableData = workerTypeReportData.map(r => [r.workerType, r.workerCount, r.presentDays, r.absentDays, r.totalEarned]);
    } else if (reportType === 'capturers') {
      headers = [t.capturer, t.contactInformation, t.assignedLocation, t.dailyRate, t.presentDays, t.absentDaysLabel, t.totalEarned, t.totalPaidLabel, t.remainingBalanceLabel];
      tableData = capturerReportData.map(r => [r.capturerName, r.contact, r.location, r.dailyRate, r.presentDays, r.absentDays, r.totalEarned, r.totalPaid, r.balance]);
    } else if (reportType === 'teams') {
      headers = [t.capturer, t.workerCount, t.totalTeamAttendance, t.dailyEarnings, t.capturerEarnings, t.totalTeamPaymentObligations, t.totalPaidLabel, t.remainingBalanceLabel];
      tableData = teamReportData.map(r => [r.capturerName, r.workerCount, r.teamAttendance, r.workerEarned, r.capturerEarned, r.obligations, r.totalPaid, r.balance]);
    } else if (reportType === 'paid-workers') {
      headers = [t.workerName, t.nationalId, t.phone, t.workerType, t.capturer, t.paymentPeriod, t.totalEarned, t.amountPaid, t.paymentDate, t.paymentStatus, t.reference];
      tableData = paidWorkersReportData.map(r => [r.workerName, r.nationalId, r.phoneNumber, r.workerType, r.capturerName, r.paymentPeriod, r.totalEarned, r.amountPaid, r.paymentDate, r.paymentStatus, r.reference]);
    } else if (reportType === 'unpaid-workers') {
      headers = [t.workerName, t.nationalId, t.phone, t.workerType, t.capturer, t.paymentPeriod, t.presentDays, t.totalEarned, t.amountPaid, t.remainingBalance, t.paymentStatus];
      tableData = unpaidWorkersReportData.map(r => [r.workerName, r.nationalId, r.phoneNumber, r.workerType, r.capturerName, r.paymentPeriod, r.presentDays, r.totalEarned, r.amountPaid, r.remainingBalance, r.paymentStatus]);
    } else {
      headers = [t.workerName, t.periodLabel, t.amountRwfLabel, t.status];
      tableData = myPayments.map(p => [p.workerName, `${p.paymentPeriodStart} ${t.toLabel} ${p.paymentPeriodEnd}`, p.amount, paymentStatusLabel(t, p.paymentStatus)]);
    }

    autoTable(doc, {
      startY: 40,
      head: [headers],
      body: tableData,
    });

    const pdfBlob = doc.output('blob');
    const pdfFile = new File([pdfBlob], `${fileBase()}.pdf`, { type: 'application/pdf' });
    await documentService.parseAndIngest(pdfFile);

    doc.save(`${fileBase()}.pdf`);
  };

  const exportExcel = async () => {
    const { rows } = localizedRows();

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, t.reportSheetName);
    
    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const excelFile = new File([excelBuffer], `${fileBase()}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    await documentService.parseAndIngest(excelFile);

    XLSX.writeFile(workbook, `${fileBase()}.xlsx`);
  };

  const exportCSV = async () => {
    const { fields, rows } = localizedRows();

    const csv = Papa.unparse({ fields, data: rows });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const csvFile = new File([blob], `${fileBase()}.csv`, { type: 'text/csv' });
    await documentService.parseAndIngest(csvFile);

    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `${fileBase()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  const exportWord = async () => {
    const { fields, rows } = localizedRows();
    const esc = (v: unknown) => String(v ?? '').split('&').join('&amp;').split('\u003c').join('&lt;');
    const head = fields.map(f => `<th style="border:1px solid #999;padding:4px">${esc(f)}</th>`).join('');
    const body = rows.map(r => `<tr>${fields.map(f => `<td style="border:1px solid #999;padding:4px">${esc((r as any)[f])}</td>`).join('')}</tr>`).join('');
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(tr(t.reportTitleMsg, { type: reportType.toUpperCase() }))}</title></head><body><h2>${esc(tr(t.reportTitleMsg, { type: reportType.toUpperCase() }))}</h2><p>${esc(tr(t.generatedByLabel, { name: currentUser?.fullName || '', role: roleLabel(t, currentUser?.role) }))} | ${esc(t.date)}: ${esc(fmtDate(new Date()))}</p><table style="border-collapse:collapse"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const wordFile = new File([blob], `${fileBase()}.doc`, { type: 'application/msword' });
    await documentService.parseAndIngest(wordFile);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `${fileBase()}.doc`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">{t.reportManagementTitle}</h1>
        <p className="text-sm text-slate-700">{t.reportManagementSubtitle}</p>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 uppercase mb-2">{t.reportSelectCategory}</label>
          <select
            value={reportType}
            onChange={e => setReportType(e.target.value)}
            className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
          >
            <option value="workers">{t.workersReport}</option>
            <option value="attendance">{t.attendanceReport}</option>
            <option value="earnings">{t.earningsReport}</option>
            <option value="payments">{t.paymentsReport}</option>
            <option value="paid-workers">{t.paidWorkersReport}</option>
            <option value="unpaid-workers">{t.unpaidWorkersReport}</option>
            <option value="worker-types">{t.earningsByWorkerType}</option>
            <option value="capturers">{t.capturersSummary}</option>
            <option value="teams">{t.teamsSummary}</option>
          </select>
        </div>

        <div className="flex items-end">
          <button
            onClick={exportPDF}
            className="w-full bg-rose-600 hover:bg-rose-700 text-white font-semibold py-3 px-4 rounded-xl shadow-lg shadow-rose-600/30 flex items-center justify-center space-x-2 text-sm"
          >
            <Download className="w-4 h-4" />
            <span>{t.exportPdf}</span>
          </button>
        </div>

        <div className="flex items-end">
          <button
            onClick={exportExcel}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-xl shadow-lg shadow-emerald-600/30 flex items-center justify-center space-x-2 text-sm"
          >
            <Download className="w-4 h-4" />
            <span>{t.exportExcel}</span>
          </button>
        </div>

        <div className="flex items-end">
          <button
            onClick={exportCSV}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-4 rounded-xl shadow-lg shadow-blue-600/30 flex items-center justify-center space-x-2 text-sm"
          >
            <Download className="w-4 h-4" />
            <span>{t.exportCsv}</span>
          </button>
        </div>

        <div className="flex items-end">
          <button
            onClick={exportWord}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-4 rounded-xl shadow-lg shadow-indigo-600/30 flex items-center justify-center space-x-2 text-sm"
          >
            <Download className="w-4 h-4" />
            <span>{t.exportWord}</span>
          </button>
        </div>
      </div>

      {/* Preview table for attendance report */}
      {reportType === 'attendance' && (
        <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-slate-800">{t.attendanceSummaryPreviewTitle}</h3>
            <span className="text-xs text-slate-700">{tr(t.workersRecordedCount, { count: attendanceReportData.length })}</span>
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
                <th className="p-4">{t.workerName}</th>
                <th className="p-4">{t.phone}</th>
                <th className="p-4">{t.presentDays}</th>
                <th className="p-4">{t.absentDaysLabel}</th>
                <th className="p-4">{t.totalDaysRecorded}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {attendanceReportData.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  <td className="p-4 font-semibold text-slate-800">{row.workerName}</td>
                  <td className="p-4 text-slate-800">{row.phoneNumber}</td>
                  <td className="p-4 font-bold text-emerald-600">{row.presentDays} {t.daysUnit}</td>
                  <td className="p-4 font-bold text-rose-600">{row.absentDays} {t.daysUnit}</td>
                  <td className="p-4 text-slate-800">{row.totalRecorded} {t.daysUnit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Preview table for paid workers report */}
      {reportType === 'paid-workers' && (
        <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-slate-800">{t.paidWorkersReport}</h3>
            <span className="text-xs text-slate-700">{tr(t.workersRecordedCount, { count: paidWorkersReportData.length })}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  <th className="p-4">{t.workerName}</th>
                  <th className="p-4">{t.nationalId}</th>
                  <th className="p-4">{t.phone}</th>
                  <th className="p-4">{t.workerType}</th>
                  <th className="p-4">{t.capturer}</th>
                  <th className="p-4">{t.paymentPeriod}</th>
                  <th className="p-4">{t.totalEarned}</th>
                  <th className="p-4">{t.amountPaid}</th>
                  <th className="p-4">{t.paymentDate}</th>
                  <th className="p-4">{t.paymentStatus}</th>
                  <th className="p-4">{t.reference}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paidWorkersReportData.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="p-4 font-semibold text-slate-800">{row.workerName}</td>
                    <td className="p-4 text-slate-800">{row.nationalId}</td>
                    <td className="p-4 text-slate-800">{row.phoneNumber}</td>
                    <td className="p-4 text-slate-800">{row.workerType}</td>
                    <td className="p-4 text-slate-800">{row.capturerName}</td>
                    <td className="p-4 text-slate-800">{row.paymentPeriod}</td>
                    <td className="p-4 font-bold text-emerald-600">{row.totalEarned}</td>
                    <td className="p-4 font-bold text-emerald-600">{row.amountPaid}</td>
                    <td className="p-4 text-slate-800">{row.paymentDate}</td>
                    <td className="p-4 text-slate-800">{row.paymentStatus}</td>
                    <td className="p-4 text-slate-800">{row.reference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview table for unpaid workers report */}
      {reportType === 'unpaid-workers' && (
        <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-slate-800">{t.unpaidWorkersReport}</h3>
            <span className="text-xs text-slate-700">{tr(t.workersRecordedCount, { count: unpaidWorkersReportData.length })}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  <th className="p-4">{t.workerName}</th>
                  <th className="p-4">{t.nationalId}</th>
                  <th className="p-4">{t.phone}</th>
                  <th className="p-4">{t.workerType}</th>
                  <th className="p-4">{t.capturer}</th>
                  <th className="p-4">{t.paymentPeriod}</th>
                  <th className="p-4">{t.presentDays}</th>
                  <th className="p-4">{t.totalEarned}</th>
                  <th className="p-4">{t.amountPaid}</th>
                  <th className="p-4">{t.remainingBalance}</th>
                  <th className="p-4">{t.paymentStatus}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {unpaidWorkersReportData.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="p-4 font-semibold text-slate-800">{row.workerName}</td>
                    <td className="p-4 text-slate-800">{row.nationalId}</td>
                    <td className="p-4 text-slate-800">{row.phoneNumber}</td>
                    <td className="p-4 text-slate-800">{row.workerType}</td>
                    <td className="p-4 text-slate-800">{row.capturerName}</td>
                    <td className="p-4 text-slate-800">{row.paymentPeriod}</td>
                    <td className="p-4 font-bold text-emerald-600">{row.presentDays}</td>
                    <td className="p-4 font-bold text-emerald-600">{row.totalEarned}</td>
                    <td className="p-4 font-bold text-emerald-600">{row.amountPaid}</td>
                    <td className="p-4 font-bold text-rose-600">{row.remainingBalance}</td>
                    <td className="p-4 text-slate-800">{row.paymentStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Report Summary */}
      {(reportType === 'paid-workers' || reportType === 'unpaid-workers') && (
        <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
          <h3 className="font-bold text-slate-800 mb-4">{t.reportSummaryTitle}</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-emerald-50 rounded-xl p-4">
              <p className="text-xs font-semibold text-emerald-700 uppercase">{t.totalPaidWorkers}</p>
              <p className="text-2xl font-bold text-emerald-800">{totalPaidWorkers}</p>
            </div>
            <div className="bg-amber-50 rounded-xl p-4">
              <p className="text-xs font-semibold text-amber-700 uppercase">{t.totalPartiallyPaidWorkers}</p>
              <p className="text-2xl font-bold text-amber-800">{totalPartiallyPaidWorkers}</p>
            </div>
            <div className="bg-rose-50 rounded-xl p-4">
              <p className="text-xs font-semibold text-rose-700 uppercase">{t.totalUnpaidWorkers}</p>
              <p className="text-2xl font-bold text-rose-800">{totalUnpaidWorkers}</p>
            </div>
            <div className="bg-blue-50 rounded-xl p-4">
              <p className="text-xs font-semibold text-blue-700 uppercase">{t.totalAmountPaid}</p>
              <p className="text-2xl font-bold text-blue-800">{totalAmountPaid}</p>
            </div>
            <div className="bg-purple-50 rounded-xl p-4">
              <p className="text-xs font-semibold text-purple-700 uppercase">{t.totalOutstandingBalance}</p>
              <p className="text-2xl font-bold text-purple-800">{totalOutstandingBalance}</p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

