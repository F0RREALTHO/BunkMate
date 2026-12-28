import { useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { AttendanceRecordResponse } from '../types';
import styles from './Calendar.module.css';

interface CalendarProps {
  history: AttendanceRecordResponse[];
}

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dateKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function countRecords(records: AttendanceRecordResponse[]) {
  const present = records.filter(record => record.status === 'PRESENT').length;
  return { present, absent: records.length - present };
}

export default function Calendar({ history }: CalendarProps) {
  const [view, setView] = useState(() => new Date());
  const [selected, setSelected] = useState(() => new Date());
  const year = view.getFullYear();
  const month = view.getMonth();
  const today = new Date();
  const todayKey = dateKey(today);
  const selectedKey = dateKey(selected);
  const monthLabel = view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const recordsByDay = useMemo(() => {
    const map = new Map<string, AttendanceRecordResponse[]>();
    for (const record of history) {
      const date = new Date(record.occurredAt);
      if (Number.isNaN(date.getTime())) continue;
      const key = dateKey(date);
      const records = map.get(key) ?? [];
      records.push(record);
      map.set(key, records);
    }
    return map;
  }, [history]);

  const monthRecords = useMemo(() => {
    const prefix = dateKey(new Date(year, month, 1)).slice(0, 7);
    return [...recordsByDay.entries()].filter(([key]) => key.startsWith(prefix)).flatMap(([, records]) => records);
  }, [recordsByDay, year, month]);
  const { present, absent } = countRecords(monthRecords);
  const rate = monthRecords.length ? Math.round(present * 1000 / monthRecords.length) / 10 + '%' : '—';
  const selectedRecords = [...(recordsByDay.get(selectedKey) ?? [])]
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const selectedCounts = countRecords(selectedRecords);

  function moveMonth(offset: number) {
    const next = new Date(year, month + offset, 1);
    setView(next);
    const prefix = dateKey(next).slice(0, 7);
    const latest = [...recordsByDay.keys()].filter(key => key.startsWith(prefix)).sort().at(-1);
    if (next.getMonth() === today.getMonth() && next.getFullYear() === today.getFullYear()) {
      setSelected(today);
    } else {
      setSelected(latest ? new Date(next.getFullYear(), next.getMonth(), Number(latest.slice(-2))) : next);
    }
  }

  function goToday() {
    setView(today);
    setSelected(today);
  }

  const firstOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cellCount = Math.ceil((firstOffset + daysInMonth) / 7) * 7;
  const days = Array.from({ length: cellCount }, (_, index) => new Date(year, month, index - firstOffset + 1));

  return (
    <div className={styles.calendarContainer}>
      <div className={styles.header}>
        <h3 className={styles.monthTitle} aria-live="polite">{monthLabel}</h3>
        <div className={styles.navGroup}>
          <button type="button" onClick={() => moveMonth(-1)} className={styles.navBtn} aria-label="Previous month"><ChevronLeft size={18} /></button>
          <button type="button" onClick={goToday} className={styles.todayBtn}>Today</button>
          <button type="button" onClick={() => moveMonth(1)} className={styles.navBtn} aria-label="Next month"><ChevronRight size={18} /></button>
        </div>
      </div>

      <div className={styles.stats} aria-label="Monthly logged attendance">
        <div className={styles.stat}><span className={styles.statLabel}>Attended</span><strong className={styles.statPresent}>{present}</strong></div>
        <div className={styles.stat}><span className={styles.statLabel}>Missed</span><strong className={styles.statAbsent}>{absent}</strong></div>
        <div className={styles.stat}><span className={styles.statLabel}>Logged attendance</span><strong>{rate}</strong></div>
      </div>

      <div className={styles.layout}>
        <div className={styles.month}>
          <div className={styles.grid} aria-label={monthLabel + ' attendance calendar'}>
            {weekdays.map(day => <span key={day} className={styles.dayName}>{day}</span>)}
            {days.map(date => {
              const key = dateKey(date);
              if (date.getMonth() !== month) return <div key={key} className={styles.outside} aria-hidden="true">{date.getDate()}</div>;
              const counts = countRecords(recordsByDay.get(key) ?? []);
              const status = counts.present && counts.absent ? styles.mixed : counts.present ? styles.present : counts.absent ? styles.absent : '';
              const label = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
                + ', ' + counts.present + ' attended, ' + counts.absent + ' missed';
              return (
                <button key={key} type="button" className={[styles.cell, status, key === selectedKey ? styles.selected : '', key === todayKey ? styles.today : ''].join(' ')}
                  aria-label={label} aria-pressed={key === selectedKey} aria-current={key === todayKey ? 'date' : undefined} onClick={() => setSelected(date)}>
                  <span className={styles.dayNumber}>{date.getDate()}</span>
                  <span className={styles.markCounts} aria-hidden="true">
                    {counts.present > 0 && <span className={styles.presentCount}><Check size={11} strokeWidth={3} />{counts.present}</span>}
                    {counts.absent > 0 && <span className={styles.absentCount}><X size={11} strokeWidth={3} />{counts.absent}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <div className={styles.legend} aria-label="Calendar legend">
            <span><i className={styles.presentDot} />Attended</span><span><i className={styles.absentDot} />Missed</span>
            <span><i className={styles.mixedDot} />Mixed</span><span><i className={styles.emptyDot} />No logs</span>
          </div>
        </div>

        <aside className={styles.details} aria-label="Selected day's attendance">
          <div className={styles.detailHeader}>
            <CalendarDays size={19} aria-hidden="true" />
            <div>
              <h4 aria-live="polite">{selected.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h4>
              <p>{selectedRecords.length ? selectedRecords.length + (selectedRecords.length === 1 ? ' class logged' : ' classes logged') : 'No classes logged'}</p>
            </div>
          </div>
          {selectedRecords.length ? (
            <>
              <div className={styles.daySummary}>
                <span className={styles.presentCount}><Check size={15} /> {selectedCounts.present} attended</span>
                <span className={styles.absentCount}><X size={15} /> {selectedCounts.absent} missed</span>
              </div>
              <ul className={styles.recordList}>
                {selectedRecords.map(record => {
                  const attended = record.status === 'PRESENT';
                  return <li key={record.id} className={styles.record}>
                    <span className={attended ? styles.recordPresent : styles.recordAbsent}>{attended ? <Check size={16} /> : <X size={16} />}</span>
                    <div className={styles.recordInfo}>
                      <strong>{record.subjectName || 'Subject #' + record.subjectId}</strong>
                      <time dateTime={record.occurredAt}>{new Date(record.occurredAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</time>
                    </div>
                    <span className={attended ? styles.recordStatusPresent : styles.recordStatusAbsent}>{attended ? 'Attended' : 'Missed'}</span>
                  </li>;
                })}
              </ul>
            </>
          ) : <p className={styles.empty}>Attendance you record for this date will appear here.</p>}
        </aside>
      </div>
    </div>
  );
}
