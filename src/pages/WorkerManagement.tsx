import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { useTranslation } from '../hooks/useTranslation';
import TooltipComponent from '../components/Tooltip';
import { Users, UserPlus, Search, Archive, Edit3, Trash2, FolderUp, Download, CheckCircle2, AlertTriangle } from 'lucide-react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';

export default function WorkerManagement() {
  const { currentUser, users } = useAuth();
  const { workers, addWorker, updateWorker, archiveWorker, unarchiveWorker, deleteWorker, logActivity, workerTypeRates } = useWMS();
  const { t } = useTranslation();

  const [showModal, setShowModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [editingWorker, setEditingWorker] = useState<any | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [availableWorkerTypes, setAvailableWorkerTypes] = useState<{ workerType: string; dailyRate: number }[]>([]);

  useEffect(() => {
    fetch('/api/worker-types').then(r => r.json()).then(data => setAvailableWorkerTypes(data.workerTypes || [])).catch(() => setAvailableWorkerTypes([]));
  }, []);
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [assignedCapturerId, setAssignedCapturerId] = useState('');
  const [workerType, setWorkerType] = useState('');
  const [dailyPayment, setDailyPayment] = useState('');

  useEffect(() => {
    const found = availableWorkerTypes.find(wt => wt.workerType === workerType);
    const rate = found ? found.dailyRate : (workerTypeRates[workerType as keyof typeof workerTypeRates] || 3000);
    setDailyPayment(String(rate));
  }, [workerType, availableWorkerTypes, workerTypeRates]);

  // Bulk Import state
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [dryRunRows, setDryRunRows] = useState<any[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isCapturer = currentUser?.role === 'CAPTURER';
  const myWorkers = isCapturer ? workers.filter(w => w.capturerId === currentUser.uid) : workers;
  const activeCount = myWorkers.filter(w => !w.archivedAt).length;
  const archivedCount = myWorkers.filter(w => w.archivedAt).length;

  const tabWorkers = myWorkers.filter(w => activeTab === 'active' ? !w.archivedAt : !!w.archivedAt);
  const capturersList = users.filter(u => u.role === 'CAPTURER');

  const filteredWorkers = tabWorkers.filter(w =>
    w.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    w.phoneNumber.includes(searchTerm) ||
    w.nationalId.includes(searchTerm)
  );

  const handleAddWorker = (e: React.FormEvent) => {
    e.preventDefault();
    const success = addWorker({ fullName, phoneNumber, nationalId, workerType: workerType as any, dailyRate: Number(dailyPayment) }, assignedCapturerId);
    if (success) {
      setShowModal(false);
      setFullName('');
      setPhoneNumber('');
      setNationalId('');
      setAssignedCapturerId('');
      setFeedback({ type: 'success', message: t.successWorkerRegistered || 'Worker registered successfully!' });
    }
  };

  const handleEditWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWorker) return;

    if (!/^\\d{16}$/.test(nationalId)) {
      setFeedback({ type: 'error', message: t.errorInvalidNid || 'National ID must be exactly 16 digits.' });
      return;
    }
    if (!/^07\\d{8}$/.test(phoneNumber)) {
      setFeedback({ type: 'error', message: t.errorInvalidPhone || 'Phone number must be a valid 10-digit number starting with 07.' });
      return;
    }

    updateWorker(editingWorker.workerId, { fullName, phoneNumber, nationalId });
    setEditingWorker(null);
    setFullName('');
    setPhoneNumber('');
    setNationalId('');
    setFeedback({ type: 'success', message: 'Worker updated successfully!' });
  };

  const openEditModal = (worker: any) => {
    setEditingWorker(worker);
    setFullName(worker.fullName);
    setPhoneNumber(worker.phoneNumber);
    setNationalId(worker.nationalId);
  };

  const handleDelete = (workerId: string) => {
    if (window.confirm('Are you sure you want to permanently delete this worker?')) {
      deleteWorker(workerId);
      setFeedback({ type: 'success', message: 'Worker deleted permanently.' });
    }
  };

  const handleUnarchive = (workerId: string) => {
    unarchiveWorker(workerId);
    setFeedback({ type: 'success', message: 'Worker successfully unarchived and restored to active status!' });
  };

  const downloadTemplate = () => {
    const csvContent = "fullName,phoneNumber,nationalId\\nJean Claude Uwimana,0781234567,1199580000001234\\nAline Mukamana,0782345678,1199680000005678";
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'wms_worker_bulk_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleBulkFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setBulkFile(file);
      setValidationErrors([]);

      try {
        const text = await file.text();
        Papa.parse(text, {
          header: true,
          complete: (results) => {
            const rows = results.data || [];
            const errors: string[] = [];
            const validRows: any[] = [];

            rows.forEach((row: any, idx: number) => {
              if (!row.fullName || !row.phoneNumber || !row.nationalId) return;
              const rowNum = idx + 2;
              if (!/^\\d{16}$/.test(row.nationalId.trim())) {
                errors.push(`Row ${rowNum}: Invalid National ID (${row.nationalId}) - must be 16 digits.`);
              }
              if (!/^07\\d{8}$/.test(row.phoneNumber.trim())) {
                errors.push(`Row ${rowNum}: Invalid Phone Number (${row.phoneNumber}) - must start with 07 and have 10 digits.`);
              }
              validRows.push({
                fullName: row.fullName.trim(),
                phoneNumber: row.phoneNumber.trim(),
                nationalId: row.nationalId.trim()
              });
            });

            setDryRunRows(validRows);
            setValidationErrors(errors);
          }
        });
      } catch (err) {
        setValidationErrors(['Failed to parse bulk import file. Please ensure it is a valid CSV.']);
      }
    }
  };

  const confirmBulkImport = () => {
    if (dryRunRows.length === 0) {
      setFeedback({ type: 'error', message: 'No valid worker rows to import.' });
      return;
    }

    let successCount = 0;
    dryRunRows.forEach(row => {
      const res = addWorker(row);
      if (res) successCount++;
    });

    logActivity('BULK_IMPORT_WORKERS', `Bulk imported ${successCount} workers from file`, undefined, 'SUCCESS');
    setShowBulkModal(false);
    setBulkFile(null);
    setDryRunRows([]);
    setFeedback({ type: 'success', message: `Successfully bulk imported ${successCount} workers!` });
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            {isCapturer ? 'My Assigned Workers' : 'All System Workers'}
          </h1>
          <p className="text-sm text-slate-500">
            {isCapturer ? 'Manage your registered workers under strict data isolation.' : 'Overview and administrative control of all workers.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!isCapturer && (
            <button
              onClick={() => setShowBulkModal(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl font-semibold shadow-md flex items-center space-x-2 text-sm"
            >
              <FolderUp className="w-4 h-4" />
              <span>{t.bulkImport || 'Bulk Import Workers'}</span>
            </button>
          )}
          <button
            onClick={() => {
              setFullName('');
              setPhoneNumber('');
              setNationalId('');
              setAssignedCapturerId(capturersList[0]?.uid || '');
              setShowModal(true);
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg shadow-blue-600/30 flex items-center space-x-2 text-sm"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t.registerWorker || 'Register New Worker'}</span>
          </button>
        </div>
      </div>

      {/* Tabs for Active / Archived */}
      <div className="flex space-x-3">
        <button
          onClick={() => setActiveTab('active')}
          className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all shadow-xs ${activeTab === 'active' ? 'bg-blue-600 text-white shadow-blue-600/30' : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'}`}
        >
          Active Workers ({activeCount})
        </button>
        <button
          onClick={() => setActiveTab('archived')}
          className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all shadow-xs ${activeTab === 'archived' ? 'bg-blue-600 text-white shadow-blue-600/30' : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'}`}
        >
          Archived Workers ({archivedCount})
        </button>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 flex items-center space-x-3">
        <Search className="w-5 h-5 text-slate-400" />
        <input
          type="text"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          placeholder={t.searchPlaceholder || 'Search workers by name, phone, or 16-digit National ID...'}
          className="w-full bg-transparent text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
        />
      </div>

      {/* Workers Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[720px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <th className="p-4">{t.fullName || 'Full Name'}</th>
              <th className="p-4">
                <div className="flex items-center">
                  <span>{t.phone || 'Phone Number'}</span>
                  <TooltipComponent text={t.tooltipPhone || '10-digit mobile phone number.'} />
                </div>
              </th>
              <th className="p-4">
                <div className="flex items-center">
                  <span>{t.nationalId || 'National ID'}</span>
                  <TooltipComponent text={t.tooltipNationalId || 'Unique 16-digit National ID.'} />
                </div>
              </th>
              {!isCapturer && <th className="p-4">Capturer</th>}
              <th className="p-4">Registration Date</th>
              <th className="p-4">{t.status || 'Status'}</th>
              <th className="p-4">{t.actions || 'Actions'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filteredWorkers.map(worker => (
              <tr key={worker.workerId} className="hover:bg-slate-50">
                <td className="p-4 font-semibold text-slate-800">{worker.fullName}</td>
                <td className="p-4 text-slate-600">{worker.phoneNumber}</td>
                <td className="p-4 text-slate-600 font-mono">{worker.nationalId}</td>
                {!isCapturer && <td className="p-4 text-slate-600">{worker.capturerName || 'Assigned Capturer'}</td>}
                <td className="p-4 text-slate-600">{worker.registrationDate}</td>
                <td className="p-4">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${worker.archivedAt ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                    {worker.archivedAt ? 'Archived' : 'Active'}
                  </span>
                </td>
                <td className="p-4 flex items-center space-x-2">
                  <button
                    onClick={() => openEditModal(worker)}
                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl text-xs font-bold transition-all flex items-center space-x-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  {worker.archivedAt ? (
                    <button
                      onClick={() => handleUnarchive(worker.workerId)}
                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl text-xs font-bold transition-all flex items-center space-x-1"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Unarchive</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => archiveWorker(worker.workerId)}
                      className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-600 rounded-xl text-xs font-bold transition-all flex items-center space-x-1"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive</span>
                    </button>
                  )}
                  {!isCapturer && (
                    <button
                      onClick={() => handleDelete(worker.workerId)}
                      className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold transition-all flex items-center space-x-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {filteredWorkers.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-400">No workers found matching your criteria.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Bulk Import Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold text-slate-800 mb-2">Bulk Import Workers</h3>
            <p className="text-xs text-slate-500 mb-4">Upload a CSV template to ingest multiple workers with pre-validation.</p>

            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-blue-50 border border-blue-100 rounded-2xl">
                <div>
                  <p className="text-xs font-bold text-blue-800">Step 1: Download CSV Template</p>
                  <p className="text-[11px] text-blue-600">Get the exact column headers format (fullName, phoneNumber, nationalId).</p>
                </div>
                <button
                  onClick={downloadTemplate}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-md flex items-center space-x-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Template</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Step 2: Upload Filled CSV File</label>
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleBulkFileChange}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>

              {validationErrors.length > 0 && (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl space-y-1">
                  <p className="text-xs font-bold text-rose-700 flex items-center space-x-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Validation Errors Found ({validationErrors.length})</span>
                  </p>
                  <ul className="text-xs text-rose-600 list-disc list-inside max-h-32 overflow-y-auto">
                    {validationErrors.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {dryRunRows.length > 0 && validationErrors.length === 0 && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-2">
                  <p className="text-xs font-bold text-emerald-700 flex items-center space-x-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Dry-Run Passed: {dryRunRows.length} valid workers ready for import.</span>
                  </p>
                  <div className="max-h-36 overflow-y-auto border border-emerald-200 rounded-xl bg-white text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-emerald-100 text-emerald-800">
                        <tr>
                          <th className="p-2">Name</th>
                          <th className="p-2">Phone</th>
                          <th className="p-2">National ID</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-50">
                        {dryRunRows.map((r, i) => (
                          <tr key={i}>
                            <td className="p-2 font-semibold">{r.fullName}</td>
                            <td className="p-2">{r.phoneNumber}</td>
                            <td className="p-2 font-mono">{r.nationalId}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl text-sm font-semibold hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmBulkImport}
                  disabled={dryRunRows.length === 0 || validationErrors.length > 0}
                  className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-semibold hover:bg-emerald-700 shadow-lg shadow-emerald-600/30 disabled:opacity-50"
                >
                  Confirm & Ingest ({dryRunRows.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Register Worker Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 mb-2">Register Worker</h3>
            <p className="text-xs text-slate-500 mb-4">Enter worker details. { !isCapturer ? 'Select capturer to assign.' : '' }</p>
            <form onSubmit={handleAddWorker} className="space-y-4">
              {!isCapturer && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Assign to Capturer</label>
                  <select
                    required
                    value={assignedCapturerId}
                    onChange={e => setAssignedCapturerId(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
                  >
                    <option value="">Select Capturer</option>
                    {capturersList.map(c => (
                      <option key={c.uid} value={c.uid}>{c.fullName} ({c.email})</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder="Enter worker full name"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Phone Number (10 digits)</label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={phoneNumber}
                  onChange={e => setPhoneNumber(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder="078xxxxxxx"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">National ID Number (16 digits)</label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={nationalId}
                  onChange={e => setNationalId(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono"
                  placeholder="16-digit National ID"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.workerType || 'Worker Type'}</label>
                <select
                  required
                  value={workerType}
                  onChange={e => { setWorkerType(e.target.value); setDailyPayment(''); }}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
                >
                  <option value="">{t.selectWorkerType || 'Select worker type'}</option>
                  {availableWorkerTypes.map((wt) => {
                    return <option key={wt.workerType} value={wt.workerType}>{wt.workerType} ({wt.dailyRate} FRW)</option>;
                  })}
                </select>
              </div>
              {availableWorkerTypes.length === 0 && (
                <p className="text-xs text-slate-700 mt-1">{t.noWorkerTypesAvailable || 'No worker types available. Please contact your administrator.'}</p>
              )}
              <div className="mt-2">
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.dailyPaymentAmount || 'Daily Payment Amount (FRW)'}</label>
                <input
                  type="text"
                  readOnly
                  value={dailyPayment}
                  className="w-full p-3 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-500"
                  placeholder="Auto-calculated"
                />
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl text-sm font-semibold hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-lg shadow-blue-600/30"
                >
                  Save Worker
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Worker Modal */}
      {editingWorker && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 mb-2">Edit Worker</h3>
            <p className="text-xs text-slate-500 mb-4">Update worker details.</p>
            <form onSubmit={handleEditWorker} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                  placeholder="Enter worker full name"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Phone Number (10 digits)</label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={phoneNumber}
                  onChange={e => setPhoneNumber(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                  placeholder="078xxxxxxx"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">National ID Number (16 digits)</label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={nationalId}
                  onChange={e => setNationalId(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-slate-900"
                  placeholder="16-digit National ID"
                />
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingWorker(null)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl text-sm font-semibold hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-lg shadow-blue-600/30"
                >
                  Update Worker
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
