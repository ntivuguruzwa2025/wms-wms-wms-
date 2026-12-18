import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { UserPlus, Edit3, CheckCircle, XCircle } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { statusLabel } from '../utils/format';

export default function AdminManagement() {
  const { users, registerUser, updateUserStatus, updateUserCredentials, currentUser } = useAuth();
  const { logActivity } = useWMS();
  const { t } = useTranslation();
  const [showModal, setShowModal] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<any | null>(null);

  const [fullName, setFullName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (currentUser?.role !== 'SUPER_ADMIN') {
    return (
      <div className="p-8 text-center bg-white rounded-3xl shadow-xs">
        <h2 className="text-xl font-bold text-rose-600">{t.accessRestricted}</h2>
        <p className="text-slate-700 mt-2">{t.onlySuperAdminAdmins}</p>
      </div>
    );
  }

  const admins = users.filter(u => u.role === 'ADMIN');

  const handleRegisterAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!/^\d{16}$/.test(nationalId)) {
      setFeedback({ type: 'error', text: t.errorInvalidNid });
      return;
    }
    if (!/^07[2389]\d{7}$/.test(phoneNumber)) {
      setFeedback({ type: 'error', text: t.invalidPhoneStrictMsg });
      return;
    }
    if (password.length < 6) {
      setFeedback({ type: 'error', text: t.passwordTooShort });
      return;
    }

    await registerUser({
      fullName,
      nationalId,
      phoneNumber,
      email,
      role: 'ADMIN',
      accountStatus: 'Active',
      password
    });

    logActivity('REGISTER_ADMIN', `Registered new administrator: ${fullName}`, undefined, 'SUCCESS');
    setShowModal(false);
    setFullName('');
    setNationalId('');
    setPhoneNumber('');
    setEmail('');
    setPassword('');
    setFeedback({ type: 'success', text: t.adminRegisteredMsg });
  };

  const handleEditAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdmin) return;
    setFeedback(null);

    if (!/^\d{16}$/.test(nationalId)) {
      setFeedback({ type: 'error', text: t.errorInvalidNid });
      return;
    }
    if (!/^07[2389]\d{7}$/.test(phoneNumber)) {
      setFeedback({ type: 'error', text: t.invalidPhoneStrictMsg });
      return;
    }

    await updateUserCredentials(editingAdmin.uid, {
      fullName,
      nationalId,
      phoneNumber,
      email
    });

    logActivity('UPDATE_ADMIN', `Updated administrator credentials: ${fullName}`, editingAdmin.uid, 'SUCCESS');
    setEditingAdmin(null);
    setFullName('');
    setNationalId('');
    setPhoneNumber('');
    setEmail('');
    setFeedback({ type: 'success', text: t.adminUpdatedMsg });
  };

  const openEditModal = (admin: any) => {
    setEditingAdmin(admin);
    setFullName(admin.fullName);
    setNationalId(admin.nationalId || '');
    setPhoneNumber(admin.phoneNumber);
    setEmail(admin.email);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{t.adminManagementTitle}</h1>
          <p className="text-sm text-slate-700">{t.adminManagementSubtitle}</p>
        </div>
        <button
          onClick={() => {
            setFullName('');
            setNationalId('');
            setPhoneNumber('');
            setEmail('');
            setPassword('');
            setShowModal(true);
          }}
          className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg shadow-blue-600/30 flex items-center space-x-2 text-sm"
        >
          <UserPlus className="w-4 h-4" />
          <span>{t.registerAdmin}</span>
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

      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-4">{t.fullName}</th>
              <th className="p-4">{t.email}</th>
              <th className="p-4">{t.phone}</th>
              <th className="p-4">{t.nationalId}</th>
              <th className="p-4">{t.status}</th>
              <th className="p-4">{t.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {admins.map(admin => (
              <tr key={admin.uid} className="hover:bg-slate-50">
                <td className="p-4 font-semibold text-slate-800">{admin.fullName}</td>
                <td className="p-4 text-slate-800">{admin.email}</td>
                <td className="p-4 text-slate-800">{admin.phoneNumber}</td>
                <td className="p-4 text-slate-800">{admin.nationalId || 'N/A'}</td>
                <td className="p-4">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${admin.accountStatus === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {statusLabel(t, admin.accountStatus)}
                  </span>
                </td>
                <td className="p-4 flex items-center space-x-2">
                  <button
                    onClick={() => openEditModal(admin)}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-xl text-xs font-bold flex items-center space-x-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{t.edit}</span>
                  </button>
                  <button
                    onClick={() => updateUserStatus(admin.uid, admin.accountStatus === 'Active' ? 'Inactive' : 'Active')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${admin.accountStatus === 'Active' ? 'bg-rose-50 text-rose-600 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'}`}
                  >
                    {admin.accountStatus === 'Active' ? t.deactivate : t.activate}
                  </button>
                </td>
              </tr>
            ))}
            {admins.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-400">{t.noAdminsYet}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 mb-4">{t.registerNewAdministrator}</h3>
            <form onSubmit={handleRegisterAdmin} className="space-y-4">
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
                  placeholder="admin@example.com"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.password}</label>
                <input
                  type="text"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder={t.securePasswordPh}
                />
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-800 rounded-xl text-sm font-semibold hover:bg-slate-200"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-lg shadow-blue-600/30"
                >
                  {t.registerAdminShort}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Admin Credentials Modal */}
      {editingAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 mb-4">{t.editAdminCredentials}</h3>
            <form onSubmit={handleEditAdmin} className="space-y-4">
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
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingAdmin(null)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-800 rounded-xl text-sm font-semibold hover:bg-slate-200"
                >
                  {t.cancel}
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
    </div>
  );
}
