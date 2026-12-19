import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { useTranslation } from '../hooks/useTranslation';
import { statusLabel } from '../utils/format';
import { todayKigali } from '../utils/kigaliDate';
import { Worker } from '../types';
import { UserCheck, UserPlus, Eye, Edit3, UserCheck as UserCheckIcon, Trash2, Archive, CheckCircle, XCircle, MapPin, LayoutDashboard } from 'lucide-react';
export default function CapturerManagement() {
  const { users, registerUser, updateUserStatus, updateUserCredentials, currentUser, locations, addLocation } = useAuth();
  const { t, tr, localizeError, fmtDate, fmtCurrency } = useTranslation();
  const navigate = useNavigate();
  const { workers, setWorkers, addWorker, updateWorker, archiveWorker, deleteWorker, logActivity } = useWMS();
  const [showModal, setShowModal] = useState(false);
  const [selectedCapturer, setSelectedCapturer] = useState<any | null>(null);
  const [editingCapturer, setEditingCapturer] = useState<any | null>(null);

  // Worker modal state for capturer profile view
  const [showWorkerModal, setShowWorkerModal] = useState(false);
  const [editingWorker, setEditingWorker] = useState<any | null>(null);
  const [workerFullName, setWorkerFullName] = useState('');
  const [workerPhone, setWorkerPhone] = useState('');
  const [workerNid, setWorkerNid] = useState('');

  const [fullName, setFullName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [assignedLocationId, setAssignedLocationId] = useState('');
  const [capturerDailyRate, setCapturerDailyRate] = useState('5000');
  const [editLocationId, setEditLocationId] = useState('');
  const [editDailyRate, setEditDailyRate] = useState('5000');
  const [newLocationName, setNewLocationName] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const capturers = users.filter(u => u.role === 'CAPTURER');
  const activeLocations = locations.filter(l => l.isActive);
  const assignedLocationIds = new Set(
    capturers
      .filter(c => c.accountStatus === 'Active' && c.uid !== editingCapturer?.uid)
      .map(c => c.assignedLocationId)
      .filter(Boolean)
  );
  const availableLocations = activeLocations.filter(l => !assignedLocationIds.has(l.locationId));
  const editAvailableLocations = activeLocations.filter(
    l => !assignedLocationIds.has(l.locationId) || l.locationId === editingCapturer?.assignedLocationId
  );

  // Route is also wrapped in App.tsx; this guards direct access defense-in-depth.
  if (currentUser?.role === 'CAPTURER') return <Navigate to="/dashboard" replace />;

  const resetRegisterForm = () => {
    setFullName(''); setNationalId(''); setPhoneNumber(''); setEmail('');
    setPassword(''); setConfirmPassword(''); setAssignedLocationId(''); setCapturerDailyRate('5000');
  };

  const handleCreateLocation = (selectAfter: boolean, onCreated?: (id: string) => void) => {
    setFeedback(null);
    try {
      const loc = addLocation(newLocationName);
      logActivity('CREATE_LOCATION', `Created location: ${loc.name}`, loc.locationId, 'SUCCESS');
      setNewLocationName('');
      setFeedback({ type: 'success', text: t.locationCreated });
      if (selectAfter) setAssignedLocationId(loc.locationId);
      if (onCreated) onCreated(loc.locationId);
    } catch (err: any) {
      setFeedback({ type: 'error', text: localizeError(err) });
    }
  };

  const handleRegisterCapturer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!/^\d{16}$/.test(nationalId)) {
      setFeedback({ type: 'error', text: t.errorInvalidNid });
      return;
    }
    if (!/^07\d{8}$/.test(phoneNumber)) {
      setFeedback({ type: 'error', text: t.errorInvalidPhone });
      return;
    }
    if (password.length < 6) {
      setFeedback({ type: 'error', text: t.passwordTooShort });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'error', text: t.passwordMismatch });
      return;
    }
    if (!assignedLocationId) {
      setFeedback({ type: 'error', text: t.locationRequired });
      return;
    }
    const rate = Number(capturerDailyRate);
    if (!Number.isFinite(rate) || rate <= 0) {
      setFeedback({ type: 'error', text: t.invalidDailyRate });
      return;
    }

    try {
      await registerUser({
        fullName,
        nationalId,
        phoneNumber,
        email,
        role: 'CAPTURER',
        assignedLocationId,
        dailyRate: rate,
        accountStatus: 'Active',
        password
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: localizeError(err) });
      return;
    }

    // Auto-create worker record for the new capturer
    const workerId = 'w_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    // Prepend the worker so capturer appears first in their list
    const newWorker: Worker = {
      workerId,
      fullName,
      phoneNumber,
      nationalId,
      capturerId: currentUser?.uid || 'u_capturer_a',
      capturerName: fullName,
      locationId: assignedLocationId || 'loc_1',
      locationName: locations.find(l => l.locationId === assignedLocationId)?.name || 'Default Location',
      registeredBy: currentUser?.uid || 'u_capturer_a',
      registrationDate: todayKigali(),
      workerType: 'NORMAL_WORKER',
      dailyRate: rate,
      teamId: 'team_' + workerId,
      archivedAt: null,
      createdAt: new Date().toISOString(),
    };
    setWorkers((prev: Worker[]) => [newWorker, ...prev]);

    logActivity('REGISTER_CAPTURER', `Registered new capturer: ${fullName} at ${locations.find(l => l.locationId === assignedLocationId)?.name || ''} with team and daily rate ${rate} RWF`, undefined, 'SUCCESS');
    logActivity('AUTO_WORKER_CREATED', `Auto-created worker ${workerId} for new capturer ${fullName}`, undefined, 'SUCCESS');
    setShowModal(false);
    resetRegisterForm();
    setFeedback({ type: 'success', text: t.capturerWorkerAutoCreated });
  };

  const handleEditCapturer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCapturer) return;
    setFeedback(null);

    if (!/^\d{16}$/.test(nationalId)) {
      setFeedback({ type: 'error', text: t.errorInvalidNid });
      return;
    }
    if (!/^07\d{8}$/.test(phoneNumber)) {
      setFeedback({ type: 'error', text: t.errorInvalidPhone });
      return;
    }

    if (!editLocationId) {
      setFeedback({ type: 'error', text: t.locationRequired });
      return;
    }
    const rate = Number(editDailyRate);
    if (!Number.isFinite(rate) || rate <= 0) {
      setFeedback({ type: 'error', text: t.invalidDailyRate });
      return;
    }
    try {
      await updateUserCredentials(editingCapturer.uid, {
        fullName,
        nationalId,
        phoneNumber,
        email,
        assignedLocationId: editLocationId,
        dailyRate: rate,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: localizeError(err) });
      return;
    }

    logActivity('UPDATE_CAPTURER', `Updated capturer credentials: ${fullName}`, editingCapturer.uid, 'SUCCESS');
    setEditingCapturer(null);
    setFullName('');
    setNationalId('');
    setPhoneNumber('');
    setEmail('');
    setFeedback({ type: 'success', text: t.capturerUpdatedMsg });
  };

  const openEditModal = (capturer: any) => {
    setEditingCapturer(capturer);
    setFullName(capturer.fullName);
    setNationalId(capturer.nationalId || '');
    setPhoneNumber(capturer.phoneNumber);
    setEmail(capturer.email);
    setEditLocationId(capturer.assignedLocationId || '');
    setEditDailyRate(String(capturer.dailyRate || 5000));
  };

  const handleSaveWorkerModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCapturer) return;
    setFeedback(null);

    if (!/^\d{16}$/.test(workerNid)) {
      setFeedback({ type: 'error', text: t.errorInvalidNid });
      return;
    }
    if (!/^07\d{8}$/.test(workerPhone)) {
      setFeedback({ type: 'error', text: t.errorInvalidPhone });
      return;
    }

    if (editingWorker) {
      updateWorker(editingWorker.workerId, {
        fullName: workerFullName,
        phoneNumber: workerPhone,
        nationalId: workerNid
      });
      setFeedback({ type: 'success', text: t.workerUpdatedAssignMsg });
    } else {
      const success = addWorker({
        fullName: workerFullName,
        phoneNumber: workerPhone,
        nationalId: workerNid
      }, selectedCapturer.uid);
      if (success) {
        setFeedback({ type: 'success', text: t.workerRegisteredAssignedMsg });
      }
    }

    setShowWorkerModal(false);
    setEditingWorker(null);
    setWorkerFullName('');
    setWorkerPhone('');
    setWorkerNid('');
  };

  const openAddWorkerModal = () => {
    setEditingWorker(null);
    setWorkerFullName('');
    setWorkerPhone('');
    setWorkerNid('');
    setShowWorkerModal(true);
  };

  const openEditWorkerModal = (worker: any) => {
    setEditingWorker(worker);
    setWorkerFullName(worker.fullName);
    setWorkerPhone(worker.phoneNumber);
    setWorkerNid(worker.nationalId);
    setShowWorkerModal(true);
  };

  const handleDeleteWorker = (workerId: string) => {
    deleteWorker(workerId);
    setFeedback({ type: 'success', text: t.workerRemovedMsg });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{t.capturers}</h1>
          <p className="text-sm text-slate-700">{t.capturerManagementSubtitle}</p>
        </div>
        <button
          onClick={() => {
            resetRegisterForm();
            setShowModal(true);
          }}
          className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg shadow-blue-600/30 flex items-center space-x-2 text-sm"
        >
          <UserPlus className="w-4 h-4" />
          <span>{t.registerCapturer}</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 p-3.5 rounded-2xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bg-white rounded-3xl p-5 border border-slate-200">
        <div className="flex items-center gap-2 mb-3">
          <MapPin className="w-4 h-4 text-blue-600" />
          <h2 className="font-bold text-slate-800">{t.locations}</h2>
        </div>
        {activeLocations.length === 0 ? (
          <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-3">{t.noLocationsYet}</p>
        ) : (
          <div className="flex flex-wrap gap-2 mb-3">
            {activeLocations.map(l => (
              <span key={l.locationId} className="px-2.5 py-1 bg-blue-50 text-blue-700 font-bold rounded-full text-xs flex items-center gap-1">
                <MapPin className="w-3 h-3" /> {l.name} · {capturers.filter(c => c.assignedLocationId === l.locationId).length}
              </span>
            ))}
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); handleCreateLocation(false); }} className="flex gap-2 max-w-md">
          <input type="text" value={newLocationName} onChange={e => setNewLocationName(e.target.value)} placeholder={t.newLocationName} className="flex-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm" />
          <button type="submit" className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-xl text-sm font-semibold">{t.createLocation}</button>
        </form>
      </div>

      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-4">{t.fullName}</th>
              <th className="p-4">{t.email}</th>
              <th className="p-4">{t.phone}</th>
              <th className="p-4">{t.nationalId}</th>
              <th className="p-4">{t.assignedLocation}</th>
              <th className="p-4">{t.workers}</th>
              <th className="p-4">{t.dailyRate}</th>
              <th className="p-4">{t.status}</th>
              <th className="p-4">{t.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {capturers.map(capturer => {
              const capturerWorkersCount = workers.filter(w => w.capturerId === capturer.uid).length;
              return (
                <tr key={capturer.uid} className="hover:bg-slate-50">
                  <td className="p-4 font-semibold text-slate-800">{capturer.fullName}</td>
                  <td className="p-4 text-slate-800">{capturer.email}</td>
                  <td className="p-4 text-slate-800">{capturer.phoneNumber}</td>
                  <td className="p-4 text-slate-800">{capturer.nationalId || 'N/A'}</td>
                  <td className="p-4 text-slate-800"><span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-blue-500" />{capturer.assignedLocationName || locations.find(l => l.locationId === capturer.assignedLocationId)?.name || '—'}</span></td>
                  <td className="p-4">
                    <span className="px-2.5 py-1 bg-blue-50 text-blue-700 font-bold rounded-full text-xs">
                      {tr(t.workersCountLabel, { count: capturerWorkersCount })}
                    </span>
                  </td>
                  <td className="p-4 font-semibold text-slate-800">{fmtCurrency(capturer.dailyRate || 5000)}</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${capturer.accountStatus === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {statusLabel(t, capturer.accountStatus)}
                    </span>
                  </td>
                  <td className="p-4 flex items-center space-x-2">
                    <button
                      onClick={() => {
                        logActivity('VIEW_CAPTURER_DASHBOARD', `Admin viewed capturer dashboard for ${capturer.fullName}`, capturer.uid);
                        navigate('/capturers/' + capturer.uid);
                      }}
                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl text-xs font-bold flex items-center space-x-1"
                      title={t.viewDashboard}
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>{t.viewDashboard}</span>
                    </button>
                    <button
                      onClick={() => setSelectedCapturer(capturer)}
                      className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl text-xs font-bold flex items-center space-x-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{t.view}</span>
                    </button>
                    <button
                      onClick={() => openEditModal(capturer)}
                      className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-xl text-xs font-bold flex items-center space-x-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{t.edit}</span>
                    </button>
                    <button
                      onClick={() => updateUserStatus(capturer.uid, capturer.accountStatus === 'Active' ? 'Inactive' : 'Active')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${capturer.accountStatus === 'Active' ? 'bg-rose-50 text-rose-600 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'}`}
                    >
                      {capturer.accountStatus === 'Active' ? t.deactivate : t.activate}
                    </button>
                  </td>
                </tr>
              );
            })}
            {capturers.length === 0 && (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-400">{t.noCapturersYet}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Register Capturer Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 mb-4">{t.registerNewCapturer}</h3>
            <form onSubmit={handleRegisterCapturer} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.fullName}</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder={t.enterFullNamePh}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.nidSixteenDigits}</label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={nationalId}
                  onChange={e => setNationalId(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder={t.nidSixteenPlaceholder}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.phoneTenDigits}</label>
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
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.email}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder="capturer@example.com"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.password}</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder={t.securePasswordPh}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.confirmPassword}</label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder={t.confirmPassword}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.capturerDailyRate} *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={capturerDailyRate}
                  onChange={e => setCapturerDailyRate(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder="5000"
                />
                <p className="mt-1 text-xs text-slate-700">{t.dailyRatePerDay}</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.assignedLocation} *</label>
                <select required value={assignedLocationId} onChange={e => setAssignedLocationId(e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold">
                  <option value="">{t.selectLocation}</option>
                  {availableLocations.map(l => <option key={l.locationId} value={l.locationId}>{l.name}</option>)}
                </select>
                {availableLocations.length === 0 && (
                  <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                    <p className="text-xs text-amber-800 font-semibold">{t.noLocationsYet}</p>
                    <div className="flex gap-2">
                      <input type="text" value={newLocationName} onChange={e => setNewLocationName(e.target.value)} placeholder={t.newLocationName} className="flex-1 p-2 bg-white border border-amber-200 rounded-lg text-sm" />
                      <button type="button" onClick={() => handleCreateLocation(true)} className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-2 rounded-lg text-xs font-bold">{t.createLocation}</button>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-800 rounded-xl text-sm font-semibold hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-lg shadow-blue-600/30"
                >
                  {t.registerCapturer}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Capturer Credentials Modal */}
      {editingCapturer && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 mb-4">{t.editCapturerCredentials}</h3>
            <form onSubmit={handleEditCapturer} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.fullName}</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.nidSixteenDigits}</label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={nationalId}
                  onChange={e => setNationalId(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.phoneTenDigits}</label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={phoneNumber}
                  onChange={e => setPhoneNumber(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.email}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.assignedLocation} *</label>
                <select required value={editLocationId} onChange={e => setEditLocationId(e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold">
                  <option value="">{t.selectLocation}</option>
                  {editAvailableLocations.map(l => <option key={l.locationId} value={l.locationId}>{l.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.capturerDailyRate} *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={editDailyRate}
                  onChange={e => setEditDailyRate(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingCapturer(null)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-800 rounded-xl text-sm font-semibold hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-lg shadow-blue-600/30"
                >
                  {t.updateCredentials}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Capturer Profile & Workers Modal */}
      {selectedCapturer && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
              <div>
                <h3 className="text-xl font-bold text-slate-800">{selectedCapturer.fullName}</h3>
                <p className="text-xs text-slate-700">{t.capturerProfileTitle}</p>
              </div>
              <button
                onClick={() => setSelectedCapturer(null)}
                className="p-2 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6 bg-slate-50 p-4 rounded-2xl text-sm">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase">{t.email}</p>
                <p className="font-semibold text-slate-800">{selectedCapturer.email}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase">{t.phone}</p>
                <p className="font-semibold text-slate-800">{selectedCapturer.phoneNumber}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase">{t.nationalId}</p>
                <p className="font-semibold text-slate-800">{selectedCapturer.nationalId || 'N/A'}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase">{t.assignedLocation}</p>
                <p className="font-semibold text-slate-800 flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-blue-500" />{selectedCapturer.assignedLocationName || locations.find(l => l.locationId === selectedCapturer.assignedLocationId)?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase">{t.capturerDailyRate}</p>
                <p className="font-semibold text-slate-800">{fmtCurrency(selectedCapturer.dailyRate || 5000)}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase">{t.status}</p>
                <p className="font-semibold text-emerald-600">{statusLabel(t, selectedCapturer.accountStatus)}</p>
              </div>
            </div>

            <div className="flex items-center justify-between mb-3">
              <h4 className="font-bold text-slate-800">{t.workersRegisteredByCapturer}</h4>
              <button
                onClick={openAddWorkerModal}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl font-semibold text-xs shadow-md shadow-blue-600/30 flex items-center space-x-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{t.addWorker}</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase">
                    <th className="p-3">{t.workerName}</th>
                    <th className="p-3">{t.phone}</th>
                    <th className="p-3">{t.nationalId}</th>
                    <th className="p-3">{t.date}</th>
                    <th className="p-3 text-center">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workers.filter(w => w.capturerId === selectedCapturer.uid && !w.archivedAt).map(w => (
                    <tr key={w.workerId} className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-800">{w.fullName}</td>
                      <td className="p-3 text-slate-800">{w.phoneNumber}</td>
                      <td className="p-3 text-slate-800 font-mono">{w.nationalId}</td>
                      <td className="p-3 text-slate-800">{fmtDate(w.registrationDate)}</td>
                      <td className="p-3 flex items-center justify-center space-x-2">
                        <button
                          onClick={() => openEditWorkerModal(w)}
                          className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg text-xs font-bold flex items-center space-x-1"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{t.edit}</span>
                        </button>
                        <button
                          onClick={() => handleDeleteWorker(w.workerId)}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg text-xs font-bold flex items-center space-x-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{t.delete}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {workers.filter(w => w.capturerId === selectedCapturer.uid && !w.archivedAt).length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-400">{t.noWorkersByCapturerMsg}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Worker Modal inside Capturer Profile */}
      {showWorkerModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 mb-2">
              {editingWorker ? t.editWorkerTitle : tr(t.addWorkerForMsg, { name: selectedCapturer?.fullName || '' })}
            </h3>
            <p className="text-xs text-slate-700 mb-4">{t.enterWorkerDetailsExactly3}</p>
            <form onSubmit={handleSaveWorkerModal} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.fullName}</label>
                <input
                  type="text"
                  required
                  value={workerFullName}
                  onChange={e => setWorkerFullName(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder={t.enterWorkerNamePh}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.phoneTenDigits}</label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={workerPhone}
                  onChange={e => setWorkerPhone(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder="078xxxxxxx"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.nidSixteenDigits}</label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={workerNid}
                  onChange={e => setWorkerNid(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono"
                  placeholder={t.nidSixteenPlaceholder}
                />
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowWorkerModal(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-800 rounded-xl text-sm font-semibold hover:bg-slate-200"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-lg shadow-blue-600/30"
                >
                  {editingWorker ? t.updateWorkerBtn : t.saveWorker}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
