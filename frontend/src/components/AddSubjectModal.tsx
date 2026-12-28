import { useState, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { BookOpen, X, Plus, Target, Check, ChevronDown } from 'lucide-react';
import { api } from '../lib/api';
import styles from './AddSubjectModal.module.css';

interface Props {
  onClose: () => void;
  onCreated: () => void;
}

export default function AddSubjectModal({ onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [requiredPercentage, setRequiredPercentage] = useState('75');
  const [attended, setAttended] = useState('0');
  const [missed, setMissed] = useState('0');
  const [existing, setExisting] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const target = Number(requiredPercentage);
  const a = Number(attended), m = Number(missed);
  const total = a + m;
  const countsValid = Number.isSafeInteger(a) && Number.isSafeInteger(m) && a >= 0 && m >= 0 && total <= 2147483647;
  const valid = !!name.trim() && requiredPercentage !== '' && Number.isFinite(target) && target >= 0 && target <= 100 && countsValid;
  const percentage = countsValid && total > 0 ? a / total * 100 : null;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    nameRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || loading) return;
    setError('');
    setLoading(true);
    try {
      await api.createSubject({
        name: name.trim(),
        code: code.trim() || undefined,
        requiredPercentage: target,
        attendedClasses: a,
        totalClasses: total,
      });
      onCreated();
    } catch (err: any) {
      setError(err.message || 'Failed to create subject');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div className={styles.overlay}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={e => { if (!loading && e.target === e.currentTarget) onClose(); }}>
      <motion.div ref={modalRef} className={styles.modal} role="dialog" aria-modal="true" aria-label="Add subject"
        initial={{ y: reducedMotion ? 0 : 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        exit={{ y: reducedMotion ? 0 : 24, opacity: 0 }} transition={{ duration: 0.2 }}
        onKeyDown={e => {
          if (e.key === 'Escape' && !loading) { e.stopPropagation(); onClose(); }
          if (e.key !== 'Tab') return;
          const elements = Array.from(modalRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex="0"]') ?? []);
          const first = elements[0], last = elements[elements.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
        }}>
        <header className={styles.header}>
          <div className={styles.headingIcon}><BookOpen size={23} /></div>
          <div className={styles.headingText}><h2>Add a subject</h2><p>Set your attendance goal and start tracking.</p></div>
          <button type="button" onClick={onClose} disabled={loading} className={styles.closeBtn} aria-label="Close"><X size={20} /></button>
        </header>
        <form onSubmit={handleSubmit} className={styles.form}>
          {error && <div className={styles.error} role="alert">{error}</div>}
          <div className={styles.details}>
            <div className={styles.field}>
              <label htmlFor="subject-name">Subject name</label>
              <input ref={nameRef} id="subject-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Data Structures" required maxLength={150} disabled={loading} />
            </div>
            <div className={styles.field}>
              <label htmlFor="subject-code">Code <span>(optional)</span></label>
              <input id="subject-code" value={code} onChange={e => setCode(e.target.value)} placeholder="CS201" maxLength={30} disabled={loading} />
            </div>
          </div>
          <section className={styles.targetBox}>
            <div className={styles.targetTop}>
              <div><label htmlFor="subject-pct"><Target size={17} /> Required attendance</label><p>Minimum percentage you need to maintain.</p></div>
              <div className={styles.percentInput}><input id="subject-pct" type="number" min="0" max="100" step="any" required value={requiredPercentage} onChange={e => setRequiredPercentage(e.target.value)} disabled={loading} /><span>%</span></div>
            </div>
            <div className={styles.presets} aria-label="Attendance target presets">
              {[75, 80, 85, 90].map(pct => <button key={pct} type="button" aria-pressed={requiredPercentage !== '' && target === pct} onClick={() => setRequiredPercentage(String(pct))} disabled={loading}>{target === pct && <Check size={13} />}{pct}%</button>)}
            </div>
          </section>
          <section className={styles.existing}>
            <button type="button" className={styles.existingToggle} aria-expanded={existing} aria-controls="existing-counts" disabled={loading} onClick={() => setExisting(!existing)}>
              <span><strong>Already attended classes?</strong><small>{total > 0 && countsValid ? total + ' classes added' : 'Optional · Start with your existing attendance'}</small></span>
              <ChevronDown size={19} className={existing ? styles.expanded : ''} />
            </button>
            {existing && <div id="existing-counts" className={styles.existingBody}>
              <div className={styles.counts}>
                <div className={styles.field}><label htmlFor="subject-attended">Classes attended</label><input id="subject-attended" type="number" min="0" step="1" value={attended} onChange={e => setAttended(e.target.value)} disabled={loading} /></div>
                <div className={styles.field}><label htmlFor="subject-missed">Classes missed</label><input id="subject-missed" type="number" min="0" step="1" value={missed} onChange={e => setMissed(e.target.value)} disabled={loading} /></div>
              </div>
              {!countsValid && <p className={styles.error} role="alert">Enter valid whole numbers of classes.</p>}
              <div className={styles.preview} aria-live="polite"><span>Starting attendance <small>{countsValid ? total + ' total classes' : 'Invalid counts'}</small></span><strong>{percentage === null ? '—' : percentage.toFixed(1) + '%'}</strong></div>
            </div>}
          </section>
          <footer className={styles.actions}>
            <button type="button" className={styles.cancel} onClick={onClose} disabled={loading}>Cancel</button>
            <button type="submit" className={styles.submit} disabled={loading || !valid}><Plus size={19} />{loading ? 'Adding…' : 'Add Subject'}</button>
          </footer>
        </form>
      </motion.div>
    </motion.div>
  );
}
