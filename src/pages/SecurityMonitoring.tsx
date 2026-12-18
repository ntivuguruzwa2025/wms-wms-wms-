import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { ShieldAlert } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';

export default function SecurityMonitoring() {
  const { currentUser } = useAuth();
  const { securityEvents } = useWMS();
  const { t, fmtDateTime } = useTranslation();

  if (currentUser?.role === 'CAPTURER') {
    return (
      <div className="p-8 text-center bg-white rounded-3xl shadow-xs">
        <h2 className="text-xl font-bold text-rose-600">{t.accessRestricted}</h2>
        <p className="text-slate-700 mt-2">{t.accessRestrictedSecurity}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">{t.securityTitleFull}</h1>
        <p className="text-sm text-slate-700">{t.securitySubtitle}</p>
      </div>

      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-4">{t.eventType}</th>
              <th className="p-4">{t.userLabel}</th>
              <th className="p-4">{t.descriptionLabel}</th>
              <th className="p-4">{t.timestamp}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {securityEvents.map(event => (
              <tr key={event.eventId} className="hover:bg-slate-50">
                <td className="p-4">
                  <span className="px-2.5 py-1 bg-rose-100 text-rose-700 font-bold rounded-full text-xs">
                    {event.eventType}
                  </span>
                </td>
                <td className="p-4 font-semibold text-slate-800">{event.userName || t.unknownGuest}</td>
                <td className="p-4 text-slate-800">{event.description}</td>
                <td className="p-4 text-slate-800">{fmtDateTime(event.timestamp)}</td>
              </tr>
            ))}
            {securityEvents.length === 0 && (
              <tr>
                <td colSpan={4} className="p-8 text-center text-slate-400">{t.noSecurityEvents}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
