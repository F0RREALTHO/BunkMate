import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Pencil, Trash2, RotateCcw, Check, X, Clock3, CalendarDays, Target, BookOpen, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { formatPercentage, generateIdempotencyKey, previewAttendance } from '../lib/utils';
import type { SubjectResponse, AttendanceRecordResponse } from '../types';
import Toast from '../components/Toast';
import styles from './SubjectDetail.module.css';

export default function SubjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [subject, setSubject] = useState<SubjectResponse | null>(null);
  const [history, setHistory] = useState<AttendanceRecordResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'reset' | 'delete' | null>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editPct, setEditPct] = useState('');
  const [busy, setBusy] = useState(false);

  const subjectId = Number(id);

  const revision = useRef(0);
  const [historyError, setHistoryError] = useState(false);
  const refreshHistory = useCallback(async () => {
    const version = ++revision.current;
    setHistoryLoading(true);
    try {
      const rows = await api.getHistory(subjectId);
      if (version === revision.current) {
        setHistory(rows);
        setHistoryError(false);
      }
    } catch {
      if (version === revision.current) setHistoryError(true);
    } finally {
      if (version === revision.current) setHistoryLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    setHistory([]);
    void refreshHistory();
    api.getSubject(subjectId).then(s => {
      if (!active) return;
      setSubject(s);
      setEditName(s.name);
      setEditCode(s.code || '');
      setEditPct(String(s.requiredPercentage));
      setLoading(false);
    }).catch(() => { if (active) { setLoadError(true); setLoading(false); } });
    return () => { active = false; revision.current++; };
  }, [subjectId, retry, refreshHistory]);

  const handleAttendance = async (status: 'PRESENT' | 'ABSENT') => {
    if (busy || !subject) return;
    setBusy(true);

    // Optimistic update: show new numbers instantly
    const prevSubject = subject;
    const isPresent = status === 'PRESENT';
    setSubject(previewAttendance(subject, status, 1));

    try {
      const key = generateIdempotencyKey();
      const updated = await api.recordAttendance(subjectId, status, key);
      setSubject(updated); // Replace with server truth
      // Refresh history in background (non-blocking)
      void refreshHistory();
      setToast(isPresent ? 'Marked as attended' : 'Marked as missed');
    } catch (err: any) {
      setSubject(prevSubject);
      try {
        setSubject(await api.getSubject(subjectId));
        void refreshHistory();
      } catch { /* Keep the last confirmed totals. */ }
      setToast(err.message || 'Failed to update');
    } finally {
      setBusy(false);
    }
  };

  const editValid = !!editName.trim() && editPct !== '' && Number.isFinite(Number(editPct)) && Number(editPct) >= 0 && Number(editPct) <= 100;
  const handleSaveEdit = async () => {
    if (busy || !editValid) return;
    setBusy(true);
    try {
      const updated = await api.updateSubject(subjectId, {
        name: editName.trim(),
        code: editCode.trim() || undefined,
        requiredPercentage: parseFloat(editPct),
      });
      setSubject(updated);
      setEditing(false);
      setToast('Subject updated');
    } catch (err: any) {
      setToast(err.message || 'Failed to update');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.deleteSubject(subjectId);
      navigate('/', { replace: true });
    } catch (err: any) {
      setToast(err.message || 'Failed to delete');
      setConfirm(null);
    } finally { setBusy(false); }
  };

  const handleReset = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const updated = await api.resetSubject(subjectId);
      setSubject(updated);
      revision.current++;
      setHistoryError(false);
      setHistoryLoading(false);
      setHistory([]);
      setConfirm(null);
      setToast('Attendance reset');
    } catch (err: any) {
      setToast(err.message || 'Failed to reset');
    } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!confirm) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, [confirm]);

  if (loading || loadError || !subject) {
    return <div className={styles.page}><main className={styles.container}>
      <button onClick={() => navigate('/')} className={styles.backBtn}><ArrowLeft size={18} /> Dashboard</button>
      {loading ? <div className={styles.skeleton} role="status">Loading subject…</div> : <div className={styles.panel}>
        <h1>Subject unavailable</h1><p className={styles.muted}>We couldn't load this subject. Please try again.</p>
        <button className={styles.primaryBtn} onClick={() => setRetry(n => n + 1)}>Retry</button>
      </div>}
    </main></div>;
  }

  const pct = subject.attendancePercentage;
  const missed = subject.totalClasses - subject.attendedClasses;
  const tone = subject.totalClasses === 0 ? 'empty' : subject.status === 'DANGER' ? 'danger' : subject.status === 'SAFE' ? 'safe' : 'warning';
  const statusLabel = tone === 'empty' ? 'Not started' : tone === 'danger' ? 'Below target' : tone === 'safe' ? 'On track' : 'Near target';
  const statusMessage = tone === 'empty' ? 'Mark your first class to start tracking attendance.' : subject.statusMessage;
  const dateLabel = (date: string) => new Date(date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const records = history.slice(0, 20);
  const startEdit = () => {
    setEditName(subject.name);
    setEditCode(subject.code || '');
    setEditPct(String(subject.requiredPercentage));
    setEditing(true);
  };
  return (
    <div className={styles.page}>
      <main className={styles.container}>
        <nav className={styles.nav}>
          <button disabled={busy} onClick={() => navigate('/')} className={styles.backBtn} aria-label="Back to dashboard"><ArrowLeft size={18} /> Dashboard</button>
          <button disabled={busy} onClick={editing ? () => setEditing(false) : startEdit} className={styles.outlineBtn} aria-label="Edit subject" aria-expanded={editing}><Pencil size={16} /> {editing ? 'Close editor' : 'Edit subject'}</button>
        </nav>

        <header className={styles.heading}>
          <div className={styles.subjectIcon}><BookOpen size={25} /></div>
          <div className={styles.headingText}>{subject.code && <span className={styles.subjectCode}>{subject.code}</span>}<h1>{subject.name}</h1></div>
        </header>

        {editing && <form className={styles.panel + ' ' + styles.editCard} onSubmit={e => { e.preventDefault(); void handleSaveEdit(); }}>
          <h2>Edit subject</h2>
          <div className={styles.editFields}>
            <label>Subject name<input required maxLength={150} value={editName} onChange={e => setEditName(e.target.value)} disabled={busy} /></label>
            <label>Subject code<input maxLength={30} value={editCode} onChange={e => setEditCode(e.target.value)} placeholder="Optional" disabled={busy} /></label>
            <label>Required attendance (%)<input type="number" min="0" max="100" step="any" required value={editPct} onChange={e => setEditPct(e.target.value)} disabled={busy} /></label>
          </div>
          <div className={styles.editActions}><button type="button" disabled={busy} onClick={() => setEditing(false)} className={styles.outlineBtn}>Cancel</button><button type="submit" disabled={busy || !editValid} className={styles.primaryBtn}>Save changes</button></div>
        </form>}

        <div className={styles.layout}>
          <div className={styles.mainColumn}>
            <section className={styles.hero} data-tone={tone} aria-label="Attendance overview">
              <div className={styles.heroTop}><span>Current attendance</span><span className={styles.statusBadge}><i />{statusLabel}</span></div>
              <div className={styles.numberRow}><strong className={styles.bigPct} aria-live="polite">{formatPercentage(pct)}</strong><span><Target size={15} /> {subject.requiredPercentage}% target</span></div>
              <div className={styles.track} role="meter" aria-label="Current attendance percentage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? 0} aria-valuetext={pct === null ? 'No classes recorded' : formatPercentage(pct)}>
                <div className={styles.fill} style={{ width: (pct ?? 0) + '%' }} /><i className={styles.marker} style={{ left: subject.requiredPercentage + '%' }} />
              </div>
              <div className={styles.trackLabels}><span>0%</span><span>100%</span></div>
              <div className={styles.heroStats}>
                <div><strong>{subject.attendedClasses}</strong><span>Attended</span></div>
                <div><strong>{missed}</strong><span>Missed</span></div>
                <div><strong>{subject.totalClasses}</strong><span>Total classes</span></div>
              </div>
            </section>
            <section className={styles.panel + ' ' + styles.guidance} data-tone={tone}>
              <div className={styles.guidanceIcon}>{tone === 'danger' ? <AlertCircle size={22} /> : <Target size={22} />}</div>
              <div><h2>{tone === 'empty' ? 'Your attendance starts here' : tone === 'danger' ? 'Get back on track' : 'Your attendance buffer'}</h2><p>{statusMessage}</p></div>
              {subject.totalClasses > 0 && subject.requiredPercentage > 0 && !(subject.requiredPercentage === 100 && tone === 'danger') && <div className={styles.guidanceValue}><strong>{tone === 'danger' ? subject.classesNeeded : subject.classesCanSkip}</strong><small>{tone === 'danger' ? 'classes needed' : 'can miss'}</small></div>}
            </section>
            <section className={styles.panel}>
              <div className={styles.sectionTitle}><h2>Mark attendance</h2>{busy && <span role="status" className={styles.muted}>Saving…</span>}</div>
              <div className={styles.controls}>
                <motion.button className={styles.presentBtn} onClick={() => handleAttendance('PRESENT')} disabled={busy} whileTap={{ scale: 0.98 }} aria-label="Mark class attended"><span><Check size={25} strokeWidth={2.8} /></span><div><strong>Present</strong><small>Attended class</small></div></motion.button>
                <motion.button className={styles.absentBtn} onClick={() => handleAttendance('ABSENT')} disabled={busy} whileTap={{ scale: 0.98 }} aria-label="Mark class absent"><span><X size={25} strokeWidth={2.8} /></span><div><strong>Absent</strong><small>Missed class</small></div></motion.button>
              </div>
            </section>
            <section className={styles.panel + ' ' + styles.settings}>
              <h2>Manage subject</h2>
              <button disabled={busy} onClick={() => setConfirm('reset')} className={styles.settingBtn} aria-label="Reset attendance"><RotateCcw size={18} /><span><strong>Reset attendance</strong><small>Clear all attendance and keep this subject</small></span></button>
              <button disabled={busy} onClick={() => setConfirm('delete')} className={styles.settingBtn + ' ' + styles.deleteSetting} aria-label="Delete subject"><Trash2 size={18} /><span><strong>Delete subject</strong><small>Remove this subject and its records</small></span></button>
            </section>
          </div>
          <section className={styles.panel + ' ' + styles.history}>
            <div className={styles.sectionTitle}><h2><Clock3 size={19} /> Recent activity</h2>{records.length > 0 && !historyError && <span className={styles.historyCount}>{records.length} recent</span>}</div>
            {historyError ? <div className={styles.empty}><AlertCircle size={26} /><strong>History unavailable</strong><button className={styles.outlineBtn} onClick={refreshHistory}>Retry</button></div>
            : historyLoading && records.length === 0 ? <div className={styles.empty} role="status">Loading attendance history…</div>
            : records.length === 0 ? <div className={styles.empty}><CalendarDays size={30} /><strong>No activity yet</strong><p>New attendance marks will appear here. Previously entered class totals may not have individual records.</p></div>
            : <div className={styles.historyList}>{records.map((record, i) => {
              const present = record.status === 'PRESENT';
              const date = dateLabel(record.occurredAt);
              return <div key={record.id}>
                {(i === 0 || date !== dateLabel(records[i - 1].occurredAt)) && <h3 className={styles.dateHeading}>{date}</h3>}
                <div className={styles.historyItem}><span className={present ? styles.presentIcon : styles.absentIcon}>{present ? <Check size={18} /> : <X size={18} />}</span><strong>{present ? 'Present' : 'Absent'}</strong><time dateTime={record.occurredAt}>{new Date(record.occurredAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</time></div>
              </div>;
            })}</div>}
          </section>
        </div>
      </main>
      {confirm && <div className={styles.deleteOverlay} onClick={e => { if (!busy && e.target === e.currentTarget) setConfirm(null); }}>
        <div ref={confirmRef} className={styles.deleteModal} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc"
          onKeyDown={e => {
            if (e.key === 'Escape' && !busy) setConfirm(null);
            if (e.key !== 'Tab') return;
            const buttons = confirmRef.current?.querySelectorAll('button:not(:disabled)');
            if (!buttons?.length) return;
            if (e.shiftKey && document.activeElement === buttons[0]) { e.preventDefault(); (buttons[buttons.length - 1] as HTMLElement).focus(); }
            else if (!e.shiftKey && document.activeElement === buttons[buttons.length - 1]) { e.preventDefault(); (buttons[0] as HTMLElement).focus(); }
          }}>
          <div className={styles.confirmIcon}>{confirm === 'delete' ? <Trash2 size={23} /> : <RotateCcw size={23} />}</div>
          <h2 id="confirm-title">{confirm === 'delete' ? 'Delete ' + subject.name + '?' : 'Reset attendance?'}</h2>
          <p id="confirm-desc">{confirm === 'delete' ? 'This permanently deletes this subject and all attendance records.' : 'This clears all attendance counts and history for this subject. Your name, code and attendance target stay the same.'} This cannot be undone.</p>
          <div className={styles.editActions}><button ref={cancelRef} disabled={busy} onClick={() => setConfirm(null)} className={styles.outlineBtn}>Cancel</button><button disabled={busy} onClick={confirm === 'delete' ? handleDelete : handleReset} className={styles.deleteBtn}>{busy ? 'Working…' : confirm === 'delete' ? 'Delete subject' : 'Reset attendance'}</button></div>
        </div>
      </div>}
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
