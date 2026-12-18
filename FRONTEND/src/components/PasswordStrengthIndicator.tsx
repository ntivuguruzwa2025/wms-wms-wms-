import React from 'react';
import { useTranslation } from '../hooks/useTranslation';

interface PasswordStrengthIndicatorProps {
  password: string;
}

export default function PasswordStrengthIndicator({ password }: PasswordStrengthIndicatorProps) {
  const { t } = useTranslation();
  const getStrength = (pwd: string) => {
    if (!pwd) return { score: 0, label: '', color: 'bg-slate-200 text-slate-500' };
    let score = 0;
    if (pwd.length >= 6) score++;
    if (pwd.length >= 10) score++;
    if (/[A-Z]/.test(pwd)) score++;
    if (/[0-9]/.test(pwd)) score++;
    if (/[^A-Za-z0-9]/.test(pwd)) score++;

    if (score <= 2) return { score: 1, label: t.strengthWeak, color: 'bg-rose-500 text-rose-600' };
    if (score <= 4) return { score: 2, label: t.strengthFair, color: 'bg-amber-500 text-amber-600' };
    return { score: 3, label: t.strengthStrong, color: 'bg-emerald-500 text-emerald-600' };
  };

  const strength = getStrength(password);

  if (!password) return null;

  return (
    <div className="space-y-1.5 mt-2">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="text-slate-500">{t.passwordStrengthLabel}</span>
        <span className={strength.color.split(' ')[1]}>{strength.label}</span>
      </div>
      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden flex space-x-1">
        <div className={`h-full transition-all duration-300 ${strength.score >= 1 ? strength.color.split(' ')[0] : 'bg-slate-200'} w-1/3`}></div>
        <div className={`h-full transition-all duration-300 ${strength.score >= 2 ? strength.color.split(' ')[0] : 'bg-slate-200'} w-1/3`}></div>
        <div className={`h-full transition-all duration-300 ${strength.score >= 3 ? strength.color.split(' ')[0] : 'bg-slate-200'} w-1/3`}></div>
      </div>
    </div>
  );
}
