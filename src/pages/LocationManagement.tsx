import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { useTranslation } from '../hooks/useTranslation';
import { Edit3, Trash2, Shield, FolderUp, CheckCircle, XCircle } from 'lucide-react';

export default function LocationManagement() {
  const { currentUser, users, locations, addLocation } = useAuth();
  const { logActivity: wmsLog } = useWMS();
  const { t } = useTranslation();
  const createLocation = addLocation as any;
  const updateLocation = (id: any, data: any) => false;
  const deleteLocation = (id: any) => false;
  const logActivity = wmsLog;

  // Permission check
  if (currentUser?.role !== 'SUPER_ADMIN' && currentUser?.role !== 'ADMIN') {
    return (
      <div className="p-8 text-center bg-white rounded-3xl shadow-xs">
        <h2 className="text-xl font-bold text-rose-600">{t.accessRestricted}</h2>
        <p className="text-slate-700 mt-2">{t.onlySuperAdminAdmins}</p>
      </div>
    );
  }

  const [showModal, setShowModal] = useState(false);
  const [editingLocation, setEditingLocation] = useState<any | null>(null);
  const [locationName, setLocationName] = useState('');
  const [locationDescription, setLocationDescription] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    
    if (!locationName.trim()) {
      setFeedback({ type: 'error', text: t.locationNameRequired });
      return;
    }

    // Check for duplicate
    const dup = locations.find((l: any) => l.name.toLowerCase() === locationName.toLowerCase());
    if (dup) {
      setFeedback({ type: 'error', text: t.locationExists });
      return;
    }

    const success = createLocation({ name: locationName, description: locationDescription || null });
    if (success) {
      setShowModal(false);
      setLocationName('');
      setLocationDescription('');
      setFeedback({ type: 'success', text: t.locationCreated });
      // Refresh locations
      // Note: In a real app with live data, we'd refetch from the server
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLocation) return;
    setFeedback(null);

    if (!locationName.trim()) {
      setFeedback({ type: 'error', text: t.locationNameRequired });
      return;
    }

    // Check for duplicate (excluding current location)
    const dup = locations.find((l: any) => l.name.toLowerCase() === locationName.toLowerCase() && l.id !== editingLocation.id);
    if (dup) {
      setFeedback({ type: 'error', text: t.locationExists });
      return;
    }

    const success = updateLocation(editingLocation.id, { name: locationName, description: locationDescription || null });
    if (success) {
      setShowModal(false);
      setLocationName('');
      setLocationDescription('');
      setEditingLocation(null);
      setFeedback({ type: 'success', text: t.locationUpdated });
    }
  };

  const handleDelete = async (locationId: string) => {
    setDeletingId(locationId);
  };

  const confirmDelete = async (locationId: string) => {
    if (deletingId === locationId) {
      const success = deleteLocation(locationId);
      if (success) {
        wmsLog('DELETE_LOCATION', `Deleted location ${locationId}`, locationId, 'SUCCESS');
        setDeletingId(null);
        setFeedback({ type: 'success', text: t.locationDeletedSuccessfully });
      } else {
        setFeedback({ type: 'error', text: t.locationInUseCannotDelete });
        setDeletingId(null);
      }
    }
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
              <CheckCircle className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline"
          >
            {t.dismiss}
          </button>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-800">{t.locationManagementTitle}</h1>
        <button
          onClick={() => {
            setShowModal(true);
            setEditingLocation(null);
            setLocationName('');
            setLocationDescription('');
          }}
          className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg shadow-blue-600/30 flex items-center space-x-2 text-sm"
        >
          <FolderUp className="w-4 h-4" />
          <span>{t.addLocation}</span>
        </button>
      </div>

      {/* Location Form Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 mb-4">
              {editingLocation ? t.editLocation : t.addLocation}
            </h3>
            <p className="text-xs text-slate-700 mb-4">
              {editingLocation ? t.editLocationDetails : t.enterLocationDetails}
            </p>
            <form onSubmit={editingLocation ? handleEdit : handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  {t.locationName}
                </label>
                <input
                  type="text"
                  required
                  value={locationName}
                  onChange={e => setLocationName(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder={t.newLocationName}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  {t.descriptionLabel || t.optionalDescription}
                </label>
                <input
                  type="text"
                  value={locationDescription}
                  onChange={e => setLocationDescription(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder={t.optionalDescription}
                />
              </div>
              {editingLocation && (
                <input type="hidden" value={editingLocation.id} />
              )}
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
                  {editingLocation ? t.updateWorkerBtn || t.save : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingId && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-rose-600 mb-4">{t.locationDelete || 'Delete Location'}</h3>
            <p className="text-slate-700 mb-6">{t.locationDeleteConfirm}</p>
            <div className="flex justify-end space-x-3 pt-4">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="px-4 py-2.5 bg-slate-100 text-slate-800 rounded-xl text-sm font-semibold hover:bg-slate-200"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => confirmDelete(deletingId!)}
                className="px-5 py-2.5 bg-rose-500 text-white rounded-xl text-sm font-semibold hover:bg-rose-600 shadow-lg shadow-rose-500/30"
              >
                {t.delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Locations Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-4">{t.locationName}</th>
              <th className="p-4">{t.descriptionLabel || t.optionalDescription}</th>
              <th className="p-4">{t.createdBy}</th>
              <th className="p-4">{t.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {locations.map((location: any) => (
              <tr key={location.id} className="hover:bg-slate-50">
                <td className="p-4 font-semibold text-slate-800">{location.name}</td>
                <td className="p-4 text-slate-800">{location.description || '—'}</td>
                <td className="p-4 text-slate-800">{location.createdBy || '—'}</td>
                <td className="p-4 flex items-center space-x-2">
                  <button
                    onClick={() => {
                      setEditingLocation(location);
                      setShowModal(true);
                      setLocationName(location.name);
                      setLocationDescription(location.description || '');
                    }}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-xl text-xs font-bold transition-all flex items-center space-x-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{t.edit}</span>
                  </button>
                  <button
                    onClick={() => handleDelete(location.id)}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold transition-all flex items-center space-x-1"
                    disabled={location.usedBy && location.usedBy > 0}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.delete}</span>
                  </button>
                </td>
              </tr>
            ))}
            {locations.length === 0 && (
              <tr>
                <td colSpan={4} className="p-8 text-center text-slate-400">{t.noLocationsYet}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}