export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'CAPTURER';

export type AccountStatus = 'Active' | 'Inactive';
export type WorkerType = 'MASON' | 'NORMAL_WORKER' | 'CARPENTER' | 'ELECTRICIAN' | 'PLUMBER' | 'PAINTER' | 'OTHER';
export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface Location {
  locationId: string;
  name: string;
  description?: string;
  isActive: boolean;
  createdAt: string;
}

export interface User {
  uid: string;
  fullName: string;
  nationalId?: string;
  phoneNumber: string;
  email: string;
  role: UserRole;
  /** CAPTURER only: FK to Location.locationId (+ snapshot name for display). */
  assignedLocationId?: string;
  assignedLocationName?: string;
  /** Legacy free-text mirror of assignedLocationName (pre-migration rows). */
  assignedLocation?: string;
  profilePhoto?: string;
  /** Per-user UI language; restored on login. Falls back to settings.language. */
  preferredLanguage?: 'en' | 'rw' | 'fr';
  /** CAPTURER only: daily payment rate in RWF. */
  dailyRate?: number;
  /** CAPTURER only: team identifier. */
  teamId?: string;
  accountStatus: AccountStatus;
  mustChangePassword?: boolean;
  createdAt: string;
  lastLogin?: string;
}

export interface Worker {
  workerId: string;
  fullName: string;
  phoneNumber: string;
  nationalId: string;
  capturerId: string;
  capturerName?: string;
  /** Snapshot of the capturer's assigned location at registration time (immutable). Access is by capturerId only — sharing a location grants nothing. */
  locationId?: string | null;
  locationName?: string | null;
  workerType?: WorkerType;
  dailyRate?: number;
  teamId?: string;
  registeredBy: string;
  registrationDate: string;
  createdAt: string;
  archivedAt?: string | null;
}

export type AttendanceStatus = 'PRESENT' | 'ABSENT';

export interface Attendance {
  attendanceId: string;
  workerId: string;
  workerName?: string;
  capturerId: string;
  attendanceDate: string; // YYYY-MM-DD
  status: AttendanceStatus;
  workerType?: WorkerType;
  /** Rate snapshot used when this attendance row was recorded (RWF). */
  dailyRate?: number;
  /** Calculated earnings for this day: rate when PRESENT, 0 when ABSENT. */
  earnings?: number;
  recordedBy: string;
  createdAt: string;
}

export interface CapturerAttendance {
  attendanceId: string;
  capturerId: string;
  capturerName: string;
  attendanceDate: string;
  status: AttendanceStatus;
  dailyRate: number;
  earnings: number;
  recordedBy: string;
  createdAt: string;
}

export interface CapturerTask {
  taskId: string;
  capturerId: string;
  title: string;
  description: string;
  assignedDate: string;
  deadline?: string;
  status: TaskStatus;
  completedAt?: string;
  assignedBy: string;
  createdAt: string;
}

export interface Earning {
  earningId: string;
  workerId: string;
  workerName?: string;
  capturerId: string;
  presentDays: number;
  dailyRate: number;
  totalAmount: number;
  periodStart: string;
  periodEnd: string;
  createdAt: string;
}

export type PaymentStatus = 'Paid' | 'Partially Paid' | 'Not Paid' | 'Unpaid' | 'Pending';

export interface Payment {
  paymentId: string;
  workerId: string;
  workerName?: string;
  nationalId?: string;
  phoneNumber?: string;
  capturerId: string;
  capturerName?: string;
  paymentPeriodStart: string;
  paymentPeriodEnd: string;
  presentDays: number;
  absentDays: number;
  dailyRate: number;
  totalEarned: number;
  amountPaid: number;
  remainingBalance: number;
  amount: number;
  paymentStatus: PaymentStatus;
  memberType?: 'WORKER' | 'CAPTURER';
  paymentDate?: string;
  recordedBy: string;
  reference?: string;
  notes?: string;
  createdAt: string;
}

export interface ActivityLog {
  activityId: string;
  userId: string;
  userName: string;
  role: UserRole;
  action: string;
  description: string;
  relatedRecordId?: string;
  timestamp: string;
  result: 'SUCCESS' | 'FAILURE';
}

export interface SecurityEvent {
  eventId: string;
  userId?: string;
  userName?: string;
  eventType: 'FAILED_LOGIN' | 'UNAUTHORIZED_ACCESS' | 'CROSS_CAPTURER_ATTEMPT' | 'SUSPICIOUS_ACTIVITY';
  description: string;
  ipAddress?: string;
  timestamp: string;
}

export interface DocumentImport {
  importId: string;
  fileName: string;
  fileType: string;
  uploadedBy: string;
  recordCount: number;
  status: 'SUCCESS' | 'REVIEW_NEEDED' | 'FAILED';
  createdAt: string;
}

export interface SystemSettings {
  appName: string;
  organizationName: string;
  organizationLogo?: string;
  appIcon?: string;
  defaultDailyRate: number;
  paymentPeriodDays: number;
  theme: 'light' | 'dark' | 'blue' | 'green' | 'purple';
  language: 'en' | 'rw' | 'fr';
  workerTypeRates?: Partial<Record<WorkerType, number>>;
}
