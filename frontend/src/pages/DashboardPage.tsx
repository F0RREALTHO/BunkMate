import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { formatPercentage, generateIdempotencyKey, previewAttendance } from '../lib/utils';
import type { DashboardResponse, SubjectResponse } from '../types';
import SubjectCard from '../components/SubjectCard';
import AddSubjectModal from '../components/AddSubjectModal';
import Toast from '../components/Toast';
import { LogOut, Settings, Plus, Calendar as CalendarIcon, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styles from './Dashboard.module.css';
import { motion, AnimatePresence } from 'motion/react';
import Calendar from '../components/Calendar';
import type { AttendanceRecordResponse } from '../types';
import SortDropdown from '../components/SortDropdown';
import type { SortOption } from '../components/SortDropdown';

export default function DashboardPage() {
  const { userName, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [history, setHistory] = useState<AttendanceRecordResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [toast, setToast] = useState<{ message: string } | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('default');
  
  // Date/Time State
  const [currentTime, setCurrentTime] = useState(new Date());
  
  // Date details modal state
  const [selectedDateRecords, setSelectedDateRecords] = useState<{date: Date, records: AttendanceRecordResponse[]} | null>(null);

  const [pending, setPending] = useState<number[]>([]);
  const [issue, setIssue] = useState('');
  const [historyState, setHistoryState] = useState<'loading' | 'ready' | 'error'>('loading');
  const locks = useRef(new Set<number>());
  const generation = useRef(0);
  const historyVersion = useRef(0);

  const refreshHistory = useCallback(async () => {
    const version = ++historyVersion.current;
    try {
      const rows = await api.getAllHistory();
      if (version !== historyVersion.current) return;
      setHistory(rows);
      setHistoryState('ready');
    } catch {
      if (version === historyVersion.current) setHistoryState('error');
    }
  }, []);

  const fetchDashboard = useCallback(async () => {
    if (locks.current.size) return;
    const version = ++generation.current;
    setLoading(true);
    try {
      const res = await api.getDashboard();
      if (version !== generation.current) return;
      setData(res);
      setIssue('');
      void refreshHistory();
    } catch {
      if (version === generation.current) setIssue('Could not refresh attendance. Check your connection.');
    } finally {
      if (version === generation.current) setLoading(false);
    }
  }, [refreshHistory]);

  useEffect(() => {
    void fetchDashboard();
    const reconnect = () => { if (navigator.onLine) void fetchDashboard(); };
    window.addEventListener('online', reconnect);
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => {
      generation.current++;
      historyVersion.current++;
      window.removeEventListener('online', reconnect);
      clearInterval(timer);
    };
  }, [fetchDashboard]);

  function replaceSubject(next: SubjectResponse) {
    setData(prev => {
      if (!prev) return prev;
      const subjects = prev.subjects.map(s => s.id === next.id ? next : s);
      const totalAttended = subjects.reduce((n, s) => n + s.attendedClasses, 0);
      const totalClasses = subjects.reduce((n, s) => n + s.totalClasses, 0);
      const overallPercentage = totalClasses ? Math.round(totalAttended * 1000 / totalClasses) / 10 : null;
      return { ...prev, subjects, totalClasses, totalAttended, overallPercentage };
    });
  }

  async function change(before: SubjectResponse, mark: 'PRESENT' | 'ABSENT', step: 1 | -1) {
    const id = before.id;
    if (locks.current.has(id) || issue || loading) return;
    locks.current.add(id);
    setPending([...locks.current]);
    replaceSubject(previewAttendance(before, mark, step));
    try {
      const saved = step === 1
        ? await api.recordAttendance(id, mark, generateIdempotencyKey())
        : await api.undoLatestAttendance(id, mark);
      replaceSubject(saved);
    } catch {
      replaceSubject(before);
      try {
        replaceSubject(await api.getSubject(id));
        setToast({ message: before.name + ' · Check the refreshed count before trying again.' });
      } catch {
        setIssue('Save unconfirmed. Refresh to check your counts before marking again.');
      }
    } finally {
      locks.current.delete(id);
      setPending([...locks.current]);
      if (!locks.current.size) void refreshHistory();
    }
  }

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  if (loading && !data) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.skeletonHeader} />
          <div className={styles.grid}>
            <div className={styles.skeletonCard} />
            <div className={styles.skeletonCard} />
            <div className={styles.skeletonCard} />
          </div>
        </div>
      </div>
    );
  }

  let subjects = data?.subjects || [];
  const hasSubjects = subjects.length > 0;
  const firstName = userName?.split(' ')[0] || 'Student';
  
  const formattedOverall = data?.overallPercentage != null 
    ? formatPercentage(data.overallPercentage)
    : '—';

  // Sort logic
  subjects = [...subjects].sort((a, b) => {
    const pctA = a.totalClasses > 0 ? (a.attendedClasses / a.totalClasses) * 100 : 0;
    const pctB = b.totalClasses > 0 ? (b.attendedClasses / b.totalClasses) * 100 : 0;

    switch (sortBy) {
      case 'pct-asc':
        return pctA - pctB;
      case 'pct-desc':
        return pctB - pctA;
      case 'attended-desc':
        return b.attendedClasses - a.attendedClasses;
      case 'missed-desc':
        const missedA = a.totalClasses - a.attendedClasses;
        const missedB = b.totalClasses - b.attendedClasses;
        return missedB - missedA;
      default:
        return 0;
    }
  });

  const getGreeting = () => {
    const hour = currentTime.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const formattedDate = currentTime.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  });

  const formattedTime = currentTime.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {/* Header */}
        <header className={styles.header}>
          <div className={styles.headerContent}>
            <div className={styles.timeWrapper}>
              <span className={styles.dateText}>{formattedDate}</span>
              <span className={styles.dot}>·</span>
              <span className={styles.timeText}><Clock size={14} className={styles.timeIcon}/> {formattedTime}</span>
            </div>
            <h1 className={styles.greeting}>{getGreeting()}, {firstName}</h1>
            <div className={styles.subtext}>
              {hasSubjects && data ? (
                <>
                  <span className={styles.overallMeta}>
                    Overall: <span className={styles.overallPct}>{formattedOverall}</span>
                  </span>
                  <span className={styles.dot}>·</span>
                  <span className={styles.overallRatio}>{data.totalAttended}/{data.totalClasses} classes</span>
                </>
              ) : (
                <span className={styles.overallMeta}>{issue ? 'Attendance unavailable' : 'Welcome to BunkMate'}</span>
              )}
            </div>
          </div>
          <div className={styles.headerActions}>
            <button disabled={!!pending.length} onClick={() => navigate('/settings')} className={styles.iconBtn} aria-label="Settings">
              <Settings size={20} strokeWidth={2} />
            </button>
            <button disabled={!!pending.length} onClick={handleLogout} className={styles.iconBtn} aria-label="Sign out">
              <LogOut size={20} strokeWidth={2} />
            </button>
          </div>
        </header>
        {issue && <div role="alert" className={styles.notice}>
          {issue} <button disabled={loading || !!pending.length} onClick={fetchDashboard}>{loading ? 'Refreshing…' : 'Refresh'}</button>
        </div>}

        {hasSubjects && (
          <div className={styles.controlsBar}>
            <h2 className={styles.controlsTitle}>Your Subjects</h2>
            <SortDropdown value={sortBy} onChange={setSortBy} />
          </div>
        )}

        {/* Responsive Subject Grid */}
        <div className={styles.grid}>
          {subjects.map(subject => (
            <div key={subject.id} inert={!!issue || loading}>
              <SubjectCard
                subject={subject}
                saving={pending.includes(subject.id)}
                onChange={(mark, step) => change(subject, mark, step)}
                onClick={() => pending.length ? setToast({ message: 'Finishing your save…' }) : navigate('/subjects/' + subject.id)}
              />
            </div>
          ))}

          {/* Inline Add Subject Ghost Card */}
          <motion.button 
            className={styles.addCard} disabled={!!issue || loading || !!pending.length}
            onClick={() => setShowAddModal(true)}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: 0 }}
            aria-label="Add new subject"
          >
            <div className={styles.addIconWrapper}>
              <Plus size={24} strokeWidth={2} />
            </div>
            <span className={styles.addText}>Add Subject</span>
          </motion.button>
        </div>

        {/* Global Calendar */}
        {hasSubjects && (
          <motion.div 
            className={styles.calendarSection}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0 }}
          >
            <h2 className={styles.sectionTitle}>
              <CalendarIcon size={20} />
              Attendance History
            </h2>
            <div className={styles.calendarCard}>
              {historyState === 'error' ? <button onClick={refreshHistory}>History unavailable · Retry</button>
                : historyState === 'loading' ? <p>Loading history…</p> : <Calendar 
                history={history} 
                onDateClick={(date, records) => {
                  if (records.length > 0) setSelectedDateRecords({date, records});
                }} 
              />}
            </div>
          </motion.div>
        )}
      </div>

      <AnimatePresence>
        {showAddModal && (
          <AddSubjectModal
            onClose={() => setShowAddModal(false)}
            onCreated={() => { setShowAddModal(false); fetchDashboard(); }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <Toast
            message={toast.message}
            onClose={() => setToast(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedDateRecords && (
          <div className={styles.modalOverlay} onClick={() => setSelectedDateRecords(null)}>
            <motion.div 
              className={styles.dateModal}
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3>{selectedDateRecords.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
              <div className={styles.recordList}>
                {selectedDateRecords.records.map(record => (
                  <div key={record.id} className={`${styles.recordItem} ${record.status === 'PRESENT' ? styles.recordItemSafe : styles.recordItemDanger}`}>
                    <div className={`${styles.statusDot} ${record.status === 'PRESENT' ? styles.presentDot : styles.absentDot}`} />
                    <div className={styles.recordInfo}>
                      <span className={styles.recordSubject}>{record.subjectName}</span>
                      <span className={styles.recordTime}>
                        {new Date(record.occurredAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                      </span>
                    </div>
                    <span className={record.status === 'PRESENT' ? styles.presentText : styles.absentText}>
                      {record.status === 'PRESENT' ? 'Attended' : 'Missed'}
                    </span>
                  </div>
                ))}
              </div>
              <button className={styles.closeModalBtn} onClick={() => setSelectedDateRecords(null)}>
                Close
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
