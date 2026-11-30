import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../components/Button';
import { shiftDate } from '../todo/dates';
import { dateStatus, monthGrid, shiftMonth, shortDate, type PeriodData } from './model';

export const stateLabels: Record<string, string> = {
  actual: '经期',
  predicted: '预测经期',
  fertile: '预测易孕期',
  ovulation: '预测排卵日',
};

function pillGroup(status: string): 'actual' | 'fertile' | '' {
  if (status === 'actual') return 'actual';
  if (status === 'fertile' || status === 'ovulation') return 'fertile';
  return '';
}

export function PeriodCalendar({ month, selected, today, data, onMonth, onSelect, minDate, maxDate }: {
  minDate?: string; maxDate?: string; month: string; selected: string; today: string;
  data: PeriodData; onMonth: (value: string) => void; onSelect: (value: string) => void;
}) {
  const [monthDir, setMonthDir] = useState<'' | 'tab-left' | 'tab-right'>('');
  const unavailable = (date: string) => (!!minDate && date < minDate) || (!!maxDate && date > maxDate);
  const stepMonth = (delta: number) => {
    setMonthDir(delta > 0 ? 'tab-right' : 'tab-left');
    onMonth(shiftMonth(month, delta));
  };
  return <section className="period-calendar" aria-label="生理期日历">
    <header className="period-section-heading">
      <h2>{Number(month.slice(0, 4))} 年 {Number(month.slice(5))} 月</h2>
      <div>
        <button type="button" className="icon-button" aria-label="上个月" onClick={() => stepMonth(-1)}><ChevronLeft size={20} /></button>
        <button type="button" className="icon-button" aria-label="下个月" onClick={() => stepMonth(1)}><ChevronRight size={20} /></button>
        <Button variant="ghost" className="period-today" disabled={unavailable(today)} onClick={() => { setMonthDir(''); onSelect(today); }}>今天</Button>
      </div>
    </header>
    <div className="period-weekdays" aria-hidden="true">{'日一二三四五六'.split('').map(d => <span key={d}>{d}</span>)}</div>
    <div key={month} className={`period-grid${monthDir ? ` view-stage--${monthDir}` : ''}`}>{monthGrid(month).map(date => {
      const status = dateStatus(date, data, today);
      const daily = data.days[date];
      const hasLog = Boolean(daily && (daily.flow || daily.mood || daily.symptoms.length > 0));
      const group = pillGroup(status);
      let pillClass = '';
      if (group) {
        const prevSame = pillGroup(dateStatus(shiftDate(date, -1), data, today)) === group;
        const nextSame = pillGroup(dateStatus(shiftDate(date, 1), data, today)) === group;
        pillClass = !prevSame && !nextSame ? 'pill-single' : !prevSame ? 'pill-start' : !nextSame ? 'pill-end' : 'pill-mid';
      }
      return <button key={date} type="button"
        className={`period-date ${date.startsWith(month) ? '' : 'outside'} ${status} ${pillClass} ${date === today ? 'today' : ''} ${date === selected ? 'chosen' : ''}`}
        data-diary={hasLog ? 'true' : undefined}
        aria-label={`${date}${date === today ? ' 今天' : ''}${status ? ' ' + stateLabels[status] : ''}${hasLog ? ' 有日记' : ''}`}
        aria-pressed={date === selected} aria-current={date === today ? 'date' : undefined}
        disabled={unavailable(date)} onClick={() => onSelect(date)}>
        <span>{Number(date.slice(8))}</span>
      </button>;
    })}</div>
    <div className="period-legend">
      {Object.entries(stateLabels).map(([key, label]) => <span key={key}><i className={key} aria-hidden="true" />{key === 'actual' ? '已记录' : label}</span>)}
      <span><i className="today" aria-hidden="true" />今天</span>
      <span><i className="diary" aria-hidden="true" />有日记</span>
    </div>
    {selected && <p className="period-selected">已选 {shortDate(selected)}{stateLabels[dateStatus(selected, data, today)] && ' · ' + stateLabels[dateStatus(selected, data, today)]}</p>}
  </section>;
}
