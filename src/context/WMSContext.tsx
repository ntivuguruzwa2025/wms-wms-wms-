import React, { createContext, useContext, useState, useEffect } from 'react';
import { Worker, Attendance, CapturerAttendance, CapturerTask, Earning, Payment, ActivityLog, SecurityEvent, DocumentImport, SystemSettings, WorkerType, TaskStatus } from '../types';
import { useAuth } from './AuthContext';
import { offlineSyncService } from '../services/offlineSync';
import { getTranslations, interpolate } from '../utils/translations';
import { todayKigali } from '../utils/kigaliDate';

export type RecordAttendanceResult =
  | { ok: true; attendanceDate: string; earnings: number }
  | { ok: false; reason: 'FORBIDDEN' | 'NOT_FOUND' | 'UNAUTHENTICATED' };

export const DEFAULT_WORKER_TYPE_RATES: Record<WorkerType, number> = {
  MASON: 15000,
  NORMAL_WORKER: 3000,
  CARPENTER: 8000,
  ELECTRICIAN: 10000,
  PLUMBER: 9000,
  PAINTER: 7000,
  OTHER: 3000,
};
export const DEFAULT_CAPTURER_DAILY_RATE = 5000;

interface WMSContextType {
  workers: Worker[];
  setWorkers: React.Dispatch<React.SetStateAction<Worker[]>>;
  attendanceRecords: Attendance[];
  capturerAttendanceRecords: CapturerAttendance[];
  tasks: CapturerTask[];
  workerTypeRates: Record<WorkerType, number>;
  earnings: Earning[];
  payments: Payment[];
  activityLogs: ActivityLog[];
  securityEvents: SecurityEvent[];
  documentImports: DocumentImport[];
  settings: SystemSettings;
  isOnline: boolean;
  addWorker: (data: { fullName: string; phoneNumber: string; nationalId: string; workerType?: WorkerType; dailyRate?: number }, assignedCapturerId?: string) => boolean;
  updateWorker: (workerId: string, data: Partial<Worker>) => void;
  archiveWorker: (workerId: string) => void;
  unarchiveWorker: (workerId: string) => void;
  deleteWorker: (workerId: string) => void;
  recordAttendance: (workerId: string, attendanceDate: string, status: 'PRESENT' | 'ABSENT') => RecordAttendanceResult;
  recordCapturerAttendance: (capturerId: string, attendanceDate: string, status: 'PRESENT' | 'ABSENT') => RecordAttendanceResult;
  assignTask: (data: { capturerId: string; title: string; description: string; deadline?: string }) => CapturerTask | null;
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  updateWorkerTypeRate: (type: string, rate: number, oldType?: string) => void;
  confirmPayment: (paymentId: string, amountPaid: number, status: 'Paid' | 'Partially Paid' | 'Not Paid', reference: string, notes: string) => void;
  generateEarningsAndPayments: () => void;
  importDocument: (fileName: string, fileType: string, recordCount: number) => void;
  updateSettings: (newSettings: Partial<SystemSettings>) => void;
  logActivity: (action: string, description: string, recordId?: string, result?: 'SUCCESS' | 'FAILURE') => void;
  logSecurityEvent: (eventType: SecurityEvent['eventType'], description: string) => void;
  deleteNotification: (activityId: string) => void;
  clearAllNotifications: () => void;
  readNotificationIds: string[];
  markNotificationRead: (activityId: string) => void;
  markAllNotificationsRead: () => void;
  unreadNotificationCount: number;
  syncPendingQueue: () => Promise<number>;
  syncStatus: 'ONLINE' | 'OFFLINE' | 'SYNCING' | 'ALL_SYNCED' | 'SYNC_FAILED';
  pendingSyncCount: number;
  resetOperationalData: () => void;
}

const DEFAULT_WORKERS: Worker[] = [
  // Capturer A (Marie Claire - u_capturer_a)
  { workerId: 'w_1', fullName: 'Jean Claude Uwimana', phoneNumber: '0781234567', nationalId: '1199580000001234', capturerId: 'u_capturer_a', capturerName: 'Marie Claire', registeredBy: 'u_capturer_a', registrationDate: '2026-11-01', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_2', fullName: 'Aline Mukamana', phoneNumber: '0782345678', nationalId: '1199680000005678', capturerId: 'u_capturer_a', capturerName: 'Marie Claire', registeredBy: 'u_capturer_a', registrationDate: '2026-11-02', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_5', fullName: 'Clarisse Ingabire', phoneNumber: '0785551111', nationalId: '1199880000001111', capturerId: 'u_capturer_a', capturerName: 'Marie Claire', registeredBy: 'u_capturer_a', registrationDate: '2026-11-03', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_6', fullName: 'Emmanuel Nsanzimana', phoneNumber: '0785552222', nationalId: '1199880000002222', capturerId: 'u_capturer_a', capturerName: 'Marie Claire', registeredBy: 'u_capturer_a', registrationDate: '2026-11-03', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_7', fullName: 'Jeanne d\'Arc Mukandayisenga', phoneNumber: '0785553333', nationalId: '1199880000003333', capturerId: 'u_capturer_a', capturerName: 'Marie Claire', registeredBy: 'u_capturer_a', registrationDate: '2026-11-04', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_8', fullName: 'Theogene Habimana', phoneNumber: '0785554444', nationalId: '1199880000004444', capturerId: 'u_capturer_a', capturerName: 'Marie Claire', registeredBy: 'u_capturer_a', registrationDate: '2026-11-04', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_9', fullName: 'Beata Nyirabagenzi', phoneNumber: '0785555555', nationalId: '1199880000005555', capturerId: 'u_capturer_a', capturerName: 'Marie Claire', registeredBy: 'u_capturer_a', registrationDate: '2026-11-05', createdAt: new Date().toISOString(), archivedAt: null },

  // Capturer B (Patrick Mugabo - u_capturer_b)
  { workerId: 'w_3', fullName: 'Eric Nshimiyimana', phoneNumber: '0783456789', nationalId: '1199780000009012', capturerId: 'u_capturer_b', capturerName: 'Patrick Mugabo', registeredBy: 'u_capturer_b', registrationDate: '2026-11-03', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_4', fullName: 'Diane Uwase', phoneNumber: '0784567890', nationalId: '1199880000003456', capturerId: 'u_capturer_b', capturerName: 'Patrick Mugabo', registeredBy: 'u_capturer_b', registrationDate: '2026-11-04', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_10', fullName: 'Innocent Bizimana', phoneNumber: '0786661111', nationalId: '1199980000001111', capturerId: 'u_capturer_b', capturerName: 'Patrick Mugabo', registeredBy: 'u_capturer_b', registrationDate: '2026-11-05', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_11', fullName: 'Chantal Uwamariya', phoneNumber: '0786662222', nationalId: '1199980000002222', capturerId: 'u_capturer_b', capturerName: 'Patrick Mugabo', registeredBy: 'u_capturer_b', registrationDate: '2026-11-05', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_12', fullName: 'Fiston Niyonzima', phoneNumber: '0786663333', nationalId: '1199980000003333', capturerId: 'u_capturer_b', capturerName: 'Patrick Mugabo', registeredBy: 'u_capturer_b', registrationDate: '2026-11-06', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_13', fullName: 'Gorette Mukeshimana', phoneNumber: '0786664444', nationalId: '1199980000004444', capturerId: 'u_capturer_b', capturerName: 'Patrick Mugabo', registeredBy: 'u_capturer_b', registrationDate: '2026-11-06', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_14', fullName: 'Jean Paul Gakuba', phoneNumber: '0786665555', nationalId: '1199980000005555', capturerId: 'u_capturer_b', capturerName: 'Patrick Mugabo', registeredBy: 'u_capturer_b', registrationDate: '2026-11-07', createdAt: new Date().toISOString(), archivedAt: null },

  // Capturer C (New Demo Capturer - u_capturer_c)
  { workerId: 'w_15', fullName: 'Alice Kankindi', phoneNumber: '0787771111', nationalId: '1197780000001111', capturerId: 'u_capturer_c', capturerName: 'Claudine Uwimbabazi', registeredBy: 'u_capturer_c', registrationDate: '2026-11-01', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_16', fullName: 'Bonane Gasana', phoneNumber: '0787772222', nationalId: '1197780000002222', capturerId: 'u_capturer_c', capturerName: 'Claudine Uwimbabazi', registeredBy: 'u_capturer_c', registrationDate: '2026-11-02', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_17', fullName: 'Denise Mutuyimana', phoneNumber: '0787773333', nationalId: '1197780000003333', capturerId: 'u_capturer_c', capturerName: 'Claudine Uwimbabazi', registeredBy: 'u_capturer_c', registrationDate: '2026-11-03', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_18', fullName: 'Evariste Sebatware', phoneNumber: '0787774444', nationalId: '1197780000004444', capturerId: 'u_capturer_c', capturerName: 'Claudine Uwimbabazi', registeredBy: 'u_capturer_c', registrationDate: '2026-11-04', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_19', fullName: 'Florence Nyiramasabo', phoneNumber: '0787775555', nationalId: '1197780000005555', capturerId: 'u_capturer_c', capturerName: 'Claudine Uwimbabazi', registeredBy: 'u_capturer_c', registrationDate: '2026-11-05', createdAt: new Date().toISOString(), archivedAt: null },
  { workerId: 'w_20', fullName: 'Gratien Karake', phoneNumber: '0787776666', nationalId: '1197780000006666', capturerId: 'u_capturer_c', capturerName: 'Claudine Uwimbabazi', registeredBy: 'u_capturer_c', registrationDate: '2026-11-06', createdAt: new Date().toISOString(), archivedAt: null }
];

const DEFAULT_SETTINGS: SystemSettings = {
  appName: 'Workers Management System',
  organizationName: 'WMS Operations Ltd',
  appIcon: '',
  defaultDailyRate: 3000,
  paymentPeriodDays: 15,
  theme: 'blue',
  language: 'en',
  workerTypeRates: { ...DEFAULT_WORKER_TYPE_RATES }
};

const WMSContext = createContext<WMSContextType | undefined>(undefined);

export const WMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncFailed, setSyncFailed] = useState<boolean>(false);

  const [workers, setWorkers] = useState<Worker[]>(() => {
    const saved = localStorage.getItem('wms_workers');
    const raw: Worker[] = saved ? JSON.parse(saved) : DEFAULT_WORKERS;
    return raw.map((w, i) => ({
      ...w,
      workerType: w.workerType || (i % 3 === 0 ? 'MASON' : 'NORMAL_WORKER'),
      dailyRate: w.dailyRate || (i % 3 === 0 ? 15000 : 3000),
      teamId: w.teamId || 'team_' + w.capturerId,
    }));
  });

  const [attendanceRecords, setAttendanceRecords] = useState<Attendance[]>(() => {
    const saved = localStorage.getItem('wms_attendance');
    return saved ? JSON.parse(saved) : [
      {
        attendanceId: 'att_1',
        workerId: 'w_1',
        workerName: 'Jean Claude Uwimana',
        capturerId: 'u_capturer_a',
        attendanceDate: '2026-11-10',
        status: 'PRESENT',
        recordedBy: 'u_capturer_a',
        createdAt: new Date().toISOString()
      },
      {
        attendanceId: 'att_2',
        workerId: 'w_1',
        workerName: 'Jean Claude Uwimana',
        capturerId: 'u_capturer_a',
        attendanceDate: '2026-11-11',
        status: 'PRESENT',
        recordedBy: 'u_capturer_a',
        createdAt: new Date().toISOString()
      },
      {
        attendanceId: 'att_3',
        workerId: 'w_2',
        workerName: 'Aline Mukamana',
        capturerId: 'u_capturer_a',
        attendanceDate: '2026-11-10',
        status: 'PRESENT',
        recordedBy: 'u_capturer_a',
        createdAt: new Date().toISOString()
      },
      {
        attendanceId: 'att_4',
        workerId: 'w_3',
        workerName: 'Eric Nshimiyimana',
        capturerId: 'u_capturer_b',
        attendanceDate: '2026-11-10',
        status: 'PRESENT',
        recordedBy: 'u_capturer_b',
        createdAt: new Date().toISOString()
      }
    ];
  });

  const [capturerAttendanceRecords, setCapturerAttendanceRecords] = useState<CapturerAttendance[]>(() => {
    const saved = localStorage.getItem('wms_capturer_attendance');
    return saved ? JSON.parse(saved) : [];
  });

  const [tasks, setTasks] = useState<CapturerTask[]>(() => {
    const saved = localStorage.getItem('wms_tasks');
    return saved ? JSON.parse(saved) : [];
  });

  const [earnings, setEarnings] = useState<Earning[]>(() => {
    const saved = localStorage.getItem('wms_earnings');
    return saved ? JSON.parse(saved) : [
      {
        earningId: 'earn_w_1',
        workerId: 'w_1',
        workerName: 'Jean Claude Uwimana',
        capturerId: 'u_capturer_a',
        presentDays: 12,
        dailyRate: 3000,
        totalAmount: 36000,
        periodStart: '2026-11-01',
        periodEnd: '2026-11-15',
        createdAt: new Date().toISOString()
      },
      {
        earningId: 'earn_w_2',
        workerId: 'w_2',
        workerName: 'Aline Mukamana',
        capturerId: 'u_capturer_a',
        presentDays: 10,
        dailyRate: 3000,
        totalAmount: 30000,
        periodStart: '2026-11-01',
        periodEnd: '2026-11-15',
        createdAt: new Date().toISOString()
      }
    ];
  });

  const [payments, setPayments] = useState<Payment[]>(() => {
    const saved = localStorage.getItem('wms_payments');
    return saved ? JSON.parse(saved) : [
      {
        paymentId: 'pay_1',
        workerId: 'w_1',
        workerName: 'Jean Claude Uwimana',
        nationalId: '1199580000001234',
        phoneNumber: '0781234567',
        capturerId: 'u_capturer_a',
        capturerName: 'Marie Claire',
        paymentPeriodStart: '2026-11-01',
        paymentPeriodEnd: '2026-11-15',
        presentDays: 12,
        absentDays: 2,
        dailyRate: 3000,
        totalEarned: 36000,
        amountPaid: 20000,
        remainingBalance: 16000,
        amount: 20000,
        paymentStatus: 'Partially Paid',
        paymentDate: '2026-11-16',
        recordedBy: 'u_admin_1',
        reference: 'MTN-MOMO-REF-9988',
        notes: 'Partial payment verified by admin',
        createdAt: new Date().toISOString()
      },
      {
        paymentId: 'pay_2',
        workerId: 'w_2',
        workerName: 'Aline Mukamana',
        nationalId: '1199680000005678',
        phoneNumber: '0782345678',
        capturerId: 'u_capturer_a',
        capturerName: 'Marie Claire',
        paymentPeriodStart: '2026-11-01',
        paymentPeriodEnd: '2026-11-15',
        presentDays: 10,
        absentDays: 4,
        dailyRate: 3000,
        totalEarned: 30000,
        amountPaid: 30000,
        remainingBalance: 0,
        amount: 30000,
        paymentStatus: 'Paid',
        paymentDate: '2026-11-16',
        recordedBy: 'u_admin_1',
        reference: 'MTN-MOMO-REF-7766',
        notes: 'Full payment verified by admin',
        createdAt: new Date().toISOString()
      }
    ];
  });

  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(() => {
    const saved = localStorage.getItem('wms_activity_logs');
    return saved ? JSON.parse(saved) : [];
  });

  const readStorageKey = currentUser ? `wms_notification_reads_${currentUser.uid}` : 'wms_notification_reads_guest';
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(readStorageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(readStorageKey);
      setReadNotificationIds(raw ? JSON.parse(raw) : []);
    } catch {
      setReadNotificationIds([]);
    }
  }, [readStorageKey]);

  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>(() => {
    const saved = localStorage.getItem('wms_security_events');
    return saved ? JSON.parse(saved) : [];
  });

  const [documentImports, setDocumentImports] = useState<DocumentImport[]>(() => {
    const saved = localStorage.getItem('wms_document_imports');
    return saved ? JSON.parse(saved) : [];
  });

  const [settings, setSettings] = useState<SystemSettings>(() => {
    const saved = localStorage.getItem('wms_settings');
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  });
  // Localized strings for context-level alerts (effective lang mirrors useTranslation).
  const tr = getTranslations((currentUser?.preferredLanguage as 'en' | 'rw' | 'fr' | undefined) || settings.language);

  const pendingSyncCount = offlineSyncService.getQueue().filter(item => item.status !== 'synced').length;

  const syncPendingQueue = React.useCallback(async (): Promise<number> => {
    if (!navigator.onLine) return 0;
    setSyncing(true);
    setSyncFailed(false);
    try {
      const synced = await offlineSyncService.processQueue(() => true);
      return synced;
    } catch {
      setSyncFailed(true);
      return 0;
    } finally {
      setSyncing(false);
    }
  }, []);

  const resetOperationalData = React.useCallback(() => {
    setWorkers([]);
    setAttendanceRecords([]);
    setCapturerAttendanceRecords([]);
    setTasks([]);
    setEarnings([]);
    setPayments([]);
    setActivityLogs([]);
    setSecurityEvents([]);
    setDocumentImports([]);
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void syncPendingQueue();
    };
    const handleOffline = () => setIsOnline(false);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void syncPendingQueue();
      }
    };
    const handleFocus = () => {
      void syncPendingQueue();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [syncPendingQueue]);

  useEffect(() => {
    localStorage.setItem('wms_workers', JSON.stringify(workers));
    localStorage.setItem('wms_attendance', JSON.stringify(attendanceRecords));
    localStorage.setItem('wms_capturer_attendance', JSON.stringify(capturerAttendanceRecords));
    localStorage.setItem('wms_tasks', JSON.stringify(tasks));
    localStorage.setItem('wms_earnings', JSON.stringify(earnings));
    localStorage.setItem('wms_payments', JSON.stringify(payments));
    localStorage.setItem('wms_activity_logs', JSON.stringify(activityLogs));
    localStorage.setItem('wms_security_events', JSON.stringify(securityEvents));
    localStorage.setItem('wms_document_imports', JSON.stringify(documentImports));
    localStorage.setItem('wms_settings', JSON.stringify(settings));
  }, [workers, attendanceRecords, capturerAttendanceRecords, tasks, earnings, payments, activityLogs, securityEvents, documentImports, settings]);

  const workerTypeRates: Record<string, number> = {
    ...(settings.workerTypeRates || {}),
  };

  const logActivity = (action: string, description: string, recordId?: string, result: 'SUCCESS' | 'FAILURE' = 'SUCCESS') => {
    if (!currentUser) return;
    const newLog: ActivityLog = {
      activityId: 'act_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      userId: currentUser.uid,
      userName: currentUser.fullName,
      role: currentUser.role,
      action,
      description,
      relatedRecordId: recordId,
      timestamp: new Date().toISOString(),
      result
    };
    setActivityLogs(prev => [newLog, ...prev]);
  };

  const logSecurityEvent = (eventType: SecurityEvent['eventType'], description: string) => {
    const newEvent: SecurityEvent = {
      eventId: 'sec_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      userId: currentUser?.uid,
      userName: currentUser?.fullName,
      eventType,
      description,
      timestamp: new Date().toISOString()
    };
    setSecurityEvents(prev => [newEvent, ...prev]);
  };

  const deleteNotification = (activityId: string) => {
    if (!currentUser) return;
    setActivityLogs(prev => prev.filter(log => {
      if (log.activityId === activityId) {
        if (currentUser.role === 'CAPTURER') {
          return log.userId !== currentUser.uid;
        }
        return false;
      }
      return true;
    }));
  };

  const clearAllNotifications = () => {
    if (!currentUser) return;
    if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN') {
      setActivityLogs([]);
      setReadNotificationIds([]);
      try { localStorage.setItem(readStorageKey, JSON.stringify([])); } catch {}
    } else {
      setActivityLogs(prev => prev.filter(log => log.userId !== currentUser.uid));
      setReadNotificationIds([]);
      try { localStorage.setItem(readStorageKey, JSON.stringify([])); } catch {}
    }
  };

  const markNotificationRead = (activityId: string) => {
    if (!activityId) return;
    setReadNotificationIds(prev => {
      if (prev.includes(activityId)) return prev;
      const next = [...prev, activityId];
      try { localStorage.setItem(readStorageKey, JSON.stringify(next)); } catch {}
      // Best-effort persist to backend (when available)
      try {
        const token = localStorage.getItem('wms_token');
        fetch('/api/notifications/' + encodeURIComponent(activityId) + '/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        }).catch(() => {});
      } catch {}
      return next;
    });
  };

  const markAllNotificationsRead = () => {
    const visibleIds = (currentUser?.role === 'CAPTURER'
      ? activityLogs.filter(log => log.userId === currentUser.uid)
      : activityLogs
    ).map(l => l.activityId);
    setReadNotificationIds(prev => {
      const merged = Array.from(new Set([...prev, ...visibleIds]));
      try { localStorage.setItem(readStorageKey, JSON.stringify(merged)); } catch {}
      try {
        const token = localStorage.getItem('wms_token');
        fetch('/api/notifications/read-all', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        }).catch(() => {});
      } catch {}
      return merged;
    });
  };

  const unreadNotificationCount = (currentUser?.role === 'CAPTURER'
    ? activityLogs.filter(log => log.userId === currentUser.uid)
    : activityLogs
  ).filter(log => !readNotificationIds.includes(log.activityId)).length;

  const addWorker = (data: { fullName: string; phoneNumber: string; nationalId: string; workerType?: WorkerType; dailyRate?: number }, assignedCapturerId?: string): boolean => {
    if (!currentUser) return false;

    // Validation: National ID exactly 16 digits
    if (!/^\d{16}$/.test(data.nationalId)) {
      alert(tr.errorInvalidNid);
      return false;
    }

    // Validation: Phone number exactly 10 digits starting with supported Rwandan format (07... or 078, 079, 072, 073)
    if (!/^07[2389]\d{7}$/.test(data.phoneNumber)) {
      alert(tr.errorInvalidPhone);
      return false;
    }

    const workerType: WorkerType = data.workerType || 'NORMAL_WORKER';
    const rate = data.dailyRate !== undefined ? Number(data.dailyRate) : workerTypeRates[workerType];
    if (!Number.isFinite(rate) || rate <= 0) {
      alert(tr.invalidDailyRate);
      return false;
    }

    // Check duplicates
    const duplicate = workers.some(w => w.nationalId === data.nationalId || w.phoneNumber === data.phoneNumber);
    if (duplicate) {
      alert(tr.errorDuplicateWorker);
      logActivity('REGISTER_WORKER', `Failed registration duplicate: ${data.fullName}`, undefined, 'FAILURE');
      return false;
    }

    // Resolve the owning capturer. Workers are PRIVATE to their capturer:
    // location is stamped as a snapshot for display only and grants no access.
    let targetCapturerId = currentUser.uid;
    let targetCapturerName = currentUser.fullName;
    let targetLocationId: string | null = currentUser.assignedLocationId || null;
    let targetLocationName: string | null = currentUser.assignedLocationName || currentUser.assignedLocation || null;

    if (currentUser.role === 'CAPTURER') {
      // Capturers can only register workers for themselves; ignore any
      // assignedCapturerId that doesn't match (safety guard).
      if (assignedCapturerId && assignedCapturerId !== currentUser.uid) {
        alert(tr.accessDeniedOwn);
        logActivity('REGISTER_WORKER', 'Capturer attempted to assign a worker to another capturer', undefined, 'FAILURE');
        return false;
      }
      // Ensure capturer's own data is used
      targetCapturerId = currentUser.uid;
      targetCapturerName = currentUser.fullName;
      targetLocationId = currentUser.assignedLocationId || null;
      targetLocationName = currentUser.assignedLocationName || currentUser.assignedLocation || null;
    } else if (assignedCapturerId) {
      const allUsers = JSON.parse(localStorage.getItem('wms_users') || '[]');
      const selectedCapturerUser = allUsers.find((u: any) => u.uid === assignedCapturerId);
      if (!selectedCapturerUser) {
        alert(tr.selectedCapturerMissing);
        return false;
      }
      if (selectedCapturerUser.role !== 'CAPTURER') {
        alert(tr.selectedUserNotCapturer);
        logActivity('REGISTER_WORKER', `Failed registration: non-capturer selected`, undefined, 'FAILURE');
        return false;
      }
      targetCapturerId = selectedCapturerUser.uid;
      targetCapturerName = selectedCapturerUser.fullName;
      targetLocationId = selectedCapturerUser.assignedLocationId || null;
      targetLocationName = selectedCapturerUser.assignedLocationName || selectedCapturerUser.assignedLocation || null;
    }

    const newWorker: Worker = {
      workerId: 'w_' + Date.now(),
      fullName: data.fullName,
      phoneNumber: data.phoneNumber,
      nationalId: data.nationalId,
      workerType,
      dailyRate: rate,
      teamId: 'team_' + targetCapturerId,
      capturerId: targetCapturerId,
      capturerName: targetCapturerName,
      locationId: targetLocationId,
      locationName: targetLocationName,
      registeredBy: currentUser.uid,
      registrationDate: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      archivedAt: null
    };

    if (!isOnline) {
      offlineSyncService.addToQueue('CREATE_WORKER', newWorker as unknown as Record<string, unknown>);
    }

    setWorkers(prev => [newWorker, ...prev]);
    logActivity('REGISTER_WORKER', `Registered worker: ${data.fullName} assigned to ${targetCapturerName}${targetLocationName ? ' (' + targetLocationName + ')' : ''}`, newWorker.workerId, 'SUCCESS');
    return true;
  };

  const updateWorker = (workerId: string, data: Partial<Worker>) => {
    const target = workers.find(w => w.workerId === workerId);
    if (!target) return;
    if (currentUser?.role === 'CAPTURER' && target.capturerId !== currentUser.uid) {
      logSecurityEvent('CROSS_CAPTURER_ATTEMPT', `Capturer attempted to update worker ${workerId}`);
      alert(tr.accessDeniedOwn);
      return;
    }
    if (!isOnline) {
      offlineSyncService.addToQueue('UPDATE_WORKER', { workerId, data });
    }
    if (data.dailyRate !== undefined && (!Number.isFinite(Number(data.dailyRate)) || Number(data.dailyRate) <= 0)) {
      alert(tr.invalidDailyRate);
      return;
    }
    setWorkers(prev => prev.map(w => w.workerId === workerId ? { ...w, ...data } : w));
    if (data.dailyRate !== undefined && data.dailyRate !== target.dailyRate) {
      logActivity('UPDATE_WORKER_RATE', `Changed daily rate for ${target.fullName} from ${target.dailyRate || 0} to ${data.dailyRate} RWF`, workerId, 'SUCCESS');
    } else {
      logActivity('UPDATE_WORKER', `Updated worker ${workerId}`, workerId, 'SUCCESS');
    }
  };

  const archiveWorker = (workerId: string) => {
    const target = workers.find(w => w.workerId === workerId);
    if (!target) return;
    if (currentUser?.role === 'CAPTURER' && target.capturerId !== currentUser.uid) {
      logSecurityEvent('CROSS_CAPTURER_ATTEMPT', `Capturer attempted to archive worker ${workerId}`);
      alert(tr.accessDeniedOwn);
      return;
    }
    const data = { archivedAt: new Date().toISOString() };
    if (!isOnline) {
      offlineSyncService.addToQueue('ARCHIVE_WORKER', { workerId, data });
    }
    setWorkers(prev => prev.map(w => w.workerId === workerId ? { ...w, ...data } : w));
    logActivity('ARCHIVE_WORKER', `Archived worker ${workerId}`, workerId, 'SUCCESS');
  };

  const unarchiveWorker = (workerId: string) => {
    const target = workers.find(w => w.workerId === workerId);
    if (!target) return;
    if (currentUser?.role === 'CAPTURER' && target.capturerId !== currentUser.uid) {
      logSecurityEvent('CROSS_CAPTURER_ATTEMPT', `Capturer attempted to unarchive worker ${workerId}`);
      alert(tr.accessDeniedOwn);
      return;
    }
    const data = { archivedAt: null };
    if (!isOnline) {
      offlineSyncService.addToQueue('UNARCHIVE_WORKER', { workerId, data });
    }
    setWorkers(prev => prev.map(w => w.workerId === workerId ? { ...w, ...data } : w));
    logActivity('UNARCHIVE_WORKER', `Unarchived worker ${workerId}`, workerId, 'SUCCESS');
  };

  const deleteWorker = (workerId: string) => {
    if (currentUser?.role === 'CAPTURER') {
      alert(tr.onlyAdminDeleteWorker);
      return;
    }
    const target = workers.find(w => w.workerId === workerId);
    if (currentUser?.role !== 'SUPER_ADMIN' && currentUser?.role !== 'ADMIN') {
      return;
    }
    if (!isOnline) {
      offlineSyncService.addToQueue('DELETE_WORKER', { workerId });
    }
    setWorkers(prev => prev.filter(w => w.workerId !== workerId));
    logActivity('DELETE_WORKER', `Deleted worker ${workerId}`, workerId, 'SUCCESS');
  };

  const recordAttendance = (workerId: string, attendanceDate: string, status: 'PRESENT' | 'ABSENT'): RecordAttendanceResult => {
    const date = attendanceDate || todayKigali();
    if (!currentUser) return { ok: false, reason: 'UNAUTHENTICATED' };
    const targetWorker = workers.find(w => w.workerId === workerId);
    if (!targetWorker) return { ok: false, reason: 'NOT_FOUND' };
    if (currentUser.role === 'CAPTURER' && targetWorker.capturerId !== currentUser.uid) {
      logSecurityEvent('CROSS_CAPTURER_ATTEMPT', `Capturer ${currentUser.fullName} attempted to record attendance for worker ${workerId}`);
      return { ok: false, reason: 'FORBIDDEN' };
    }
    const existing = attendanceRecords.find(a => a.workerId === workerId && a.attendanceDate === date);
    // Keep the rate snapshot from the first record for that date so later rate
    // changes cannot rewrite historical earnings.
    const rate = existing?.dailyRate !== undefined
      ? existing.dailyRate
      : (targetWorker.dailyRate || workerTypeRates[targetWorker.workerType || 'NORMAL_WORKER'] || settings.defaultDailyRate);
    const earnings = status === 'PRESENT' ? rate : 0;
    const newAttendance: Attendance = {
      attendanceId: existing ? existing.attendanceId : 'att_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      workerId,
      workerName: targetWorker.fullName,
      capturerId: targetWorker.capturerId,
      attendanceDate: date,
      status,
      workerType: targetWorker.workerType || 'NORMAL_WORKER',
      dailyRate: rate,
      earnings,
      recordedBy: currentUser.uid,
      createdAt: existing ? existing.createdAt : new Date().toISOString()
    };
    if (!isOnline) offlineSyncService.addToQueue('RECORD_ATTENDANCE', { workerId, attendanceDate: date, status, dailyRate: rate, earnings });
    setAttendanceRecords(prev => {
      const exists = prev.some(a => a.workerId === workerId && a.attendanceDate === date);
      return exists
        ? prev.map(a => (a.workerId === workerId && a.attendanceDate === date) ? { ...a, status, earnings, dailyRate: rate, workerType: targetWorker.workerType || 'NORMAL_WORKER', recordedBy: currentUser.uid } : a)
        : [newAttendance, ...prev];
    });
    logActivity('RECORD_ATTENDANCE', `Recorded ${status} for worker ${targetWorker.fullName} on ${date} (earnings ${earnings} RWF)`, workerId, 'SUCCESS');
    return { ok: true, attendanceDate: date, earnings };
  };

  const recordCapturerAttendance = (capturerId: string, attendanceDate: string, status: 'PRESENT' | 'ABSENT'): RecordAttendanceResult => {
    const date = attendanceDate || todayKigali();
    if (!currentUser) return { ok: false, reason: 'UNAUTHENTICATED' };
    if (currentUser.role === 'CAPTURER' && capturerId !== currentUser.uid) {
      logSecurityEvent('CROSS_CAPTURER_ATTEMPT', `Capturer ${currentUser.fullName} attempted to record attendance for another capturer`);
      return { ok: false, reason: 'FORBIDDEN' };
    }
    if (!['ADMIN', 'SUPER_ADMIN', 'CAPTURER'].includes(currentUser.role)) return { ok: false, reason: 'FORBIDDEN' };
    let target: { uid: string; fullName: string; role?: string; dailyRate?: number } | undefined;
    if (currentUser.uid === capturerId) target = currentUser;
    else {
      try {
        const allUsers = JSON.parse(localStorage.getItem('wms_users') || '[]');
        target = allUsers.find((u: any) => u.uid === capturerId && u.role === 'CAPTURER');
      } catch { target = undefined; }
    }
    if (!target) return { ok: false, reason: 'NOT_FOUND' };
    const existing = capturerAttendanceRecords.find(a => a.capturerId === capturerId && a.attendanceDate === date);
    const rate = existing?.dailyRate !== undefined ? existing.dailyRate : (target.dailyRate || DEFAULT_CAPTURER_DAILY_RATE);
    const earnings = status === 'PRESENT' ? rate : 0;
    const record: CapturerAttendance = {
      attendanceId: existing ? existing.attendanceId : 'catt_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      capturerId,
      capturerName: target.fullName,
      attendanceDate: date,
      status,
      dailyRate: rate,
      earnings,
      recordedBy: currentUser.uid,
      createdAt: existing ? existing.createdAt : new Date().toISOString()
    };
    if (!isOnline) offlineSyncService.addToQueue('RECORD_ATTENDANCE', { capturerId, attendanceDate: date, status, dailyRate: rate, earnings });
    setCapturerAttendanceRecords(prev => {
      const exists = prev.some(a => a.capturerId === capturerId && a.attendanceDate === date);
      return exists
        ? prev.map(a => (a.capturerId === capturerId && a.attendanceDate === date) ? { ...a, status, earnings, recordedBy: currentUser.uid } : a)
        : [record, ...prev];
    });
    logActivity('RECORD_CAPTURER_ATTENDANCE', `Recorded ${status} for capturer ${target.fullName} on ${date} (earnings ${earnings} RWF)`, capturerId, 'SUCCESS');
    return { ok: true, attendanceDate: date, earnings };
  };

  const assignTask = (data: { capturerId: string; title: string; description: string; deadline?: string }): CapturerTask | null => {
    if (!currentUser || !['ADMIN', 'SUPER_ADMIN'].includes(currentUser.role)) return null;
    if (!data.title.trim() || !data.description.trim()) return null;
    let target: { uid: string; role?: string } | undefined;
    try {
      const allUsers = JSON.parse(localStorage.getItem('wms_users') || '[]');
      target = allUsers.find((u: any) => u.uid === data.capturerId && u.role === 'CAPTURER');
    } catch { target = undefined; }
    if (!target) return null;
    const task: CapturerTask = {
      taskId: 'task_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      capturerId: data.capturerId,
      title: data.title.trim(),
      description: data.description.trim(),
      assignedDate: todayKigali(),
      deadline: data.deadline || undefined,
      status: 'PENDING',
      assignedBy: currentUser.uid,
      createdAt: new Date().toISOString()
    };
    setTasks(prev => [task, ...prev]);
    logActivity('ASSIGN_TASK', `Assigned task "${task.title}" to capturer ${data.capturerId}`, task.taskId, 'SUCCESS');
    return task;
  };

  const updateTaskStatus = (taskId: string, status: TaskStatus) => {
    if (!currentUser) return;
    const task = tasks.find(t => t.taskId === taskId);
    if (!task) return;
    if (currentUser.role === 'CAPTURER' && task.capturerId !== currentUser.uid) return;
    const completedAt = status === 'COMPLETED' ? new Date().toISOString() : undefined;
    setTasks(prev => prev.map(t => t.taskId === taskId ? { ...t, status, completedAt } : t));
    logActivity('UPDATE_TASK_STATUS', `Task "${task.title}" changed to ${status}`, taskId, 'SUCCESS');
  };

  const updateWorkerTypeRate = (type: string, rate: number, oldType?: string) => {
    if (!currentUser || !['ADMIN', 'SUPER_ADMIN'].includes(currentUser.role)) return;
    if (!Number.isFinite(rate) || rate <= 0) {
      alert(tr.invalidDailyRate);
      return;
    }
    setSettings(prev => {
      const currentRates = { ...DEFAULT_WORKER_TYPE_RATES, ...(prev.workerTypeRates || {}) };
      if (oldType && oldType !== type) {
        delete currentRates[oldType as keyof typeof currentRates];
      }
      currentRates[type as keyof typeof currentRates] = rate;
      return {
        ...prev,
        workerTypeRates: currentRates
      };
    });
    logActivity('UPDATE_WORKER_TYPE_RATE', `Updated worker type ${type} rate to ${rate} RWF`, type, 'SUCCESS');
  };

  const confirmPayment = (
    paymentId: string, 
    amountPaid: number, 
    status: 'Paid' | 'Partially Paid' | 'Not Paid', 
    reference: string, 
    notes: string
  ) => {
    if (!currentUser || currentUser.role === 'CAPTURER') {
      alert(tr.unauthorizedPayment);
      return;
    }
    if (!isOnline) {
      offlineSyncService.addToQueue('CONFIRM_PAYMENT', { paymentId, amountPaid, status, reference, notes });
    }
    setPayments(prev => prev.map(p => {
      if (p.paymentId === paymentId) {
        const remainingBalance = Math.max(0, p.totalEarned - amountPaid);
        return {
          ...p,
          amountPaid,
          remainingBalance,
          amount: amountPaid,
          paymentStatus: status,
          paymentDate: new Date().toISOString().split('T')[0],
          recordedBy: currentUser.uid,
          reference,
          notes
        };
      }
      return p;
    }));
    logActivity('CONFIRM_PAYMENT', `Confirmed payment ${paymentId} as ${status} (Paid: ${amountPaid} RWF)`, paymentId, 'SUCCESS');
  };

  const generateEarningsAndPayments = () => {
    const periodDays = settings.paymentPeriodDays || 15;
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - periodDays);

    const periodStartStr = startDate.toISOString().split('T')[0];
    const periodEndStr = endDate.toISOString().split('T')[0];

    const newEarnings: Earning[] = workers.filter(w => !w.archivedAt).map(w => {
      const workerAttendance = attendanceRecords.filter(a => a.workerId === w.workerId);
      const presentDays = workerAttendance.filter(a => a.status === 'PRESENT').length;
      const totalAmount = workerAttendance.reduce((sum, a) => sum + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? w.dailyRate ?? settings.defaultDailyRate) : 0), 0);
      return {
        earningId: 'earn_' + w.workerId + '_' + Date.now(),
        workerId: w.workerId,
        workerName: w.fullName,
        capturerId: w.capturerId,
        presentDays,
        dailyRate: w.dailyRate || settings.defaultDailyRate,
        totalAmount,
        periodStart: periodStartStr,
        periodEnd: periodEndStr,
        createdAt: new Date().toISOString()
      };
    });
    setEarnings(newEarnings);

    // Generate or update payment records for each worker carrying forward unpaid balances
    const updatedPayments = [...payments];
    workers.filter(w => !w.archivedAt).forEach(w => {
      const workerEarning = newEarnings.find(e => e.workerId === w.workerId);
      const presentDays = workerEarning ? workerEarning.presentDays : 0;
      const absentDays = attendanceRecords.filter(a => a.workerId === w.workerId && a.status === 'ABSENT').length;
      const totalEarned = workerEarning ? workerEarning.totalAmount : 0;

      // Find existing unpaid or carry forward balance
      const existingPay = updatedPayments.find(p => p.workerId === w.workerId && p.paymentStatus !== 'Paid');
      const prevUnpaid = existingPay ? existingPay.remainingBalance : 0;
      const combinedTotalEarned = totalEarned + prevUnpaid;

      if (existingPay) {
        existingPay.presentDays = presentDays;
        existingPay.absentDays = absentDays;
        existingPay.totalEarned = combinedTotalEarned;
        existingPay.amount = combinedTotalEarned;
        existingPay.remainingBalance = combinedTotalEarned - existingPay.amountPaid;
      } else if (combinedTotalEarned > 0) {
        updatedPayments.unshift({
          paymentId: 'pay_' + w.workerId + '_' + Date.now(),
          workerId: w.workerId,
          workerName: w.fullName,
          nationalId: w.nationalId,
          phoneNumber: w.phoneNumber,
          capturerId: w.capturerId,
          capturerName: w.capturerName || 'Capturer',
          paymentPeriodStart: periodStartStr,
          paymentPeriodEnd: periodEndStr,
          presentDays,
          absentDays,
          dailyRate: w.dailyRate || settings.defaultDailyRate,
          memberType: 'WORKER',
          totalEarned: combinedTotalEarned,
          amountPaid: 0,
          remainingBalance: combinedTotalEarned,
          amount: combinedTotalEarned,
          paymentStatus: 'Not Paid',
          recordedBy: currentUser?.uid || 'system',
          createdAt: new Date().toISOString()
        });
      }
    });

    // Capturer earnings summary rows (calculated earnings stay separate from paid amounts).
    try {
      const allUsers = JSON.parse(localStorage.getItem('wms_users') || '[]');
      const capturers = allUsers.filter((u: any) => u.role === 'CAPTURER');
      capturers.forEach((c: any) => {
        const cAtt = capturerAttendanceRecords.filter(a => a.capturerId === c.uid);
        const presentDays = cAtt.filter(a => a.status === 'PRESENT').length;
        const absentDays = cAtt.filter(a => a.status === 'ABSENT').length;
        const totalEarned = cAtt.reduce((sum, a) => sum + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? c.dailyRate ?? DEFAULT_CAPTURER_DAILY_RATE) : 0), 0);
        const existing = updatedPayments.find(p => p.memberType === 'CAPTURER' && p.workerId === c.uid && p.paymentStatus !== 'Paid');
        if (existing) {
          existing.presentDays = presentDays;
          existing.absentDays = absentDays;
          existing.dailyRate = c.dailyRate || DEFAULT_CAPTURER_DAILY_RATE;
          existing.totalEarned = totalEarned;
          existing.amount = totalEarned;
          existing.remainingBalance = Math.max(0, totalEarned - existing.amountPaid);
        } else if (totalEarned > 0) {
          updatedPayments.unshift({
            paymentId: 'cp_' + c.uid + '_' + Date.now(),
            workerId: c.uid,
            workerName: c.fullName,
            nationalId: c.nationalId,
            phoneNumber: c.phoneNumber,
            capturerId: c.uid,
            capturerName: c.fullName,
            paymentPeriodStart: periodStartStr,
            paymentPeriodEnd: periodEndStr,
            presentDays,
            absentDays,
            dailyRate: c.dailyRate || DEFAULT_CAPTURER_DAILY_RATE,
            memberType: 'CAPTURER',
            totalEarned,
            amountPaid: 0,
            remainingBalance: totalEarned,
            amount: totalEarned,
            paymentStatus: 'Not Paid',
            recordedBy: currentUser?.uid || 'system',
            createdAt: new Date().toISOString()
          });
        }
      });
    } catch { /* users not available */ }

    setPayments(updatedPayments);
    logActivity('GENERATE_EARNINGS', `Generated payment records for ${periodDays}-day cycle (${periodStartStr} to ${periodEndStr})`, undefined, 'SUCCESS');
    alert(interpolate(tr.paymentsPreparedMsg, { days: periodDays }));
  };

  const importDocument = (fileName: string, fileType: string, recordCount: number) => {
    const newImport: DocumentImport = {
      importId: 'imp_' + Date.now(),
      fileName,
      fileType,
      uploadedBy: currentUser?.fullName || 'Admin',
      recordCount,
      status: 'SUCCESS',
      createdAt: new Date().toISOString()
    };
    setDocumentImports(prev => [newImport, ...prev]);
    logActivity('IMPORT_DOCUMENT', `Imported document ${fileName} with ${recordCount} records`, newImport.importId, 'SUCCESS');
  };

  const updateSettings = (newSettings: Partial<SystemSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
    logActivity('UPDATE_SETTINGS', 'Updated system-wide settings', undefined, 'SUCCESS');
  };

  return (
    <WMSContext.Provider value={{
      workers,
      setWorkers,
      attendanceRecords,
      capturerAttendanceRecords,
      tasks,
      workerTypeRates,
      earnings,
      payments,
      activityLogs,
      securityEvents,
      documentImports,
      settings,
      isOnline,
      addWorker,
      updateWorker,
      archiveWorker,
      unarchiveWorker,
      deleteWorker,
      recordAttendance,
      recordCapturerAttendance,
      assignTask,
      updateTaskStatus,
      updateWorkerTypeRate,
      confirmPayment,
      generateEarningsAndPayments,
      importDocument,
      updateSettings,
      logActivity,
      logSecurityEvent,
      deleteNotification,
      clearAllNotifications,
      readNotificationIds,
      markNotificationRead,
      markAllNotificationsRead,
      unreadNotificationCount,
      syncPendingQueue,
      syncStatus: isOnline ? (syncing ? 'SYNCING' : (pendingSyncCount > 0 ? 'OFFLINE' : 'ALL_SYNCED')) : 'OFFLINE',
      pendingSyncCount,
      resetOperationalData
    }}>
      {children}
    </WMSContext.Provider>
  );
};

export const useWMS = () => {
  const context = useContext(WMSContext);
  if (!context) throw new Error('useWMS must be used within a WMSProvider');
  return context;
};
