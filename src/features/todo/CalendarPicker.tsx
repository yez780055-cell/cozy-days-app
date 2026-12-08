import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { parseDate, toDateKey, todayKey } from './dates';

export function CalendarPicker({
  value,
  onSelect,
  onClose,
}: {
  value: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal title="选择日期" onClose={onClose} className="calendar-modal">
      <CalendarPanel value={value} onSelect={onSelect} />
    </Modal>
  );
}

export function CalendarPanel({
  value,
  onSelect,
}: {
  value: string;
  onSelect: (date: string) => void;
}) {
  const [month, setMonth] = useState(() => {
    const date = parseDate(value);
    date.setDate(1);
    return date;
  });
  const [monthDir, setMonthDir] = useState<'' | 'forward' | 'backward'>('');
  const offset = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const changeMonth = (amount: number) => {
    setMonthDir(amount > 0 ? 'forward' : 'backward');
    setMonth(new Date(month.getFullYear(), month.getMonth() + amount, 1, 12));
  };
  const monthKey = `${month.getFullYear()}-${month.getMonth()}`;
  const today = todayKey();

  return (
    <div className="calendar-panel">
      <div className="calendar-month">
        <div className="calendar-month-nav">
          <button type="button" className="icon-button" aria-label="上个月" onClick={() => changeMonth(-1)}>
            <ChevronLeft size={18} />
          </button>
          <strong>
            {month.getFullYear()}年{month.getMonth() + 1}月
          </strong>
          <button type="button" className="icon-button" aria-label="下个月" onClick={() => changeMonth(1)}>
            <ChevronRight size={18} />
          </button>
        </div>
        <button type="button" className="calendar-today-link" onClick={() => onSelect(today)}>
          回到今天
        </button>
      </div>
      <div
        key={monthKey}
        className={`calendar-grid${monthDir ? ` view-stage--${monthDir === 'forward' ? 'tab-right' : 'tab-left'}` : ''}`}
      >
        {['一', '二', '三', '四', '五', '六', '日'].map(day => (
          <span className="calendar-weekday" key={day}>
            {day}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`blank${i}`} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const key = toDateKey(new Date(month.getFullYear(), month.getMonth(), i + 1, 12));
          return (
            <button
              type="button"
              key={key}
              className={`calendar-day ${key === value ? 'is-selected' : ''} ${key === today ? 'is-today' : ''}`}
              aria-label={key}
              aria-pressed={key === value}
              aria-current={key === today ? 'date' : undefined}
              onClick={() => onSelect(key)}
            >
              <span>{i + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
