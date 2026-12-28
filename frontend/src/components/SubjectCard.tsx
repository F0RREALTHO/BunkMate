import { Minus, Plus } from 'lucide-react';
import type { SubjectResponse } from '../types';
import { formatPercentage } from '../lib/utils';
import styles from './SubjectCard.module.css';

type Mark = 'PRESENT' | 'ABSENT';
interface Props {
  subject: SubjectResponse;
  saving: boolean;
  onChange: (mark: Mark, step: 1 | -1) => void;
  onClick: () => void;
}

export default function SubjectCard({ subject: s, saving, onChange, onClick }: Props) {
  const { totalClasses: total, attendedClasses: attended, requiredPercentage: target } = s;
  const below = attended * 100 < target * total;
  const advice = !total ? 'Mark your first class'
    : below ? (target === 100 ? 'Below target' : 'Attend next ' + s.classesNeeded)
    : s.classesCanSkip > 0 ? 'Can miss ' + s.classesCanSkip : 'Attend next class';
  const tone = below ? 'var(--color-danger-text)' : s.classesCanSkip > 0 ? 'var(--color-safe-text)' : 'var(--color-warning-text)';

  function controls(mark: Mark, label: string, count: number) {
    return (
      <div className={styles.group} data-mark={mark}>
        <button disabled={saving || count === 0} onClick={() => onChange(mark, -1)} aria-label={'Undo ' + label + ' for ' + s.name}>
          <Minus size={16} />
        </button>
        <button disabled={saving} onClick={() => onChange(mark, 1)} aria-label={'Mark ' + label + ' for ' + s.name}>
          <Plus size={16} /> {label} {count}
        </button>
      </div>
    );
  }

  return (
    <article className={styles.card} aria-label={s.name}>
      <button className={styles.summary} onClick={onClick} disabled={saving}>
        <span className={styles.row}>
          <span className={styles.name}>{s.name}</span>
          <strong>{formatPercentage(s.attendancePercentage)}</strong>
        </span>
        <span className={styles.meta}>{s.code && s.code + ' · '}{attended} of {total} classes</span>
        <span className={styles.track} aria-hidden="true">
          <span style={{width: (s.attendancePercentage ?? 0) + '%', background: tone}} />
          <i style={{left: target + '%'}} />
        </span>
        <span className={styles.row}>
          <span style={{color: tone}}>{advice}</span>
          <span className={styles.meta} role="status">{saving ? 'Saving…' : 'Target ' + target + '%'}</span>
        </span>
      </button>
      <div className={styles.actions}>
        {controls('PRESENT', 'Present', attended)}
        {controls('ABSENT', 'Absent', total - attended)}
      </div>
    </article>
  );
}
