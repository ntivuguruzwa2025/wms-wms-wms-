import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { verifyEmailChange } from '../services/emailChange';
import { useTranslation } from '../hooks/useTranslation';

export default function VerifyEmail() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) { setStatus('error'); setMessage('Invalid or missing verification token.'); return; }
    verifyEmailChange(token).then((r) => {
      if (r.ok) { setStatus('success'); setMessage(r.message || 'Your email address has been successfully updated and verified.'); }
      else { setStatus('error'); setMessage(r.message || 'This verification link is invalid, expired, or has already been used.'); }
    });
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-slate-100 via-blue-50 to-slate-100">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-6 sm:p-8 text-center">
        {status === 'loading' && <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600" />}
        {status === 'success' && (
          <div className="space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-emerald-800">{message}</p>
          </div>
        )}
        {status === 'error' && (
          <div className="space-y-3">
            <AlertTriangle className="w-10 h-10 text-rose-600 mx-auto" />
            <p className="text-sm font-semibold text-rose-700">{message}</p>
          </div>
        )}
        <div className="mt-6">
          <Link to="/login" className="text-sm font-semibold text-blue-600 hover:underline">{t.backToLogin}</Link>
        </div>
      </div>
    </div>
  );
}
