import { useState, type FormEvent } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { usePeriodDraft, recoveryNotice } from './recovery';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { cycleStats, shortDate, sortedPeriods, validatePeriod, type CycleSettings, type PeriodData, type PeriodEntry } from './model';

export function PeriodEditor({ entry, data, today, onSave, onClose, onAndroidBack }: {entry:PeriodEntry;data:PeriodData;today:string;onSave:(entry:PeriodEntry)=>Promise<boolean>;onClose:()=>void;onAndroidBack?:()=>boolean}) {
  const [draft,setDraft]=usePeriodDraft('editor-'+entry.id,()=>({id:entry.id,start:entry.start,end:entry.end??''}));
  const {start,end}=draft;
  const maxDate = [today, entry.start, entry.end ?? today].sort()[2];
  const setStart=(start:string)=>setDraft({...draft,start});
  const setEnd=(end:string)=>setDraft({...draft,end});
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const dirty = start !== entry.start || end !== (entry.end ?? '');
  const notice = recoveryNotice();
  async function submit(event:FormEvent) {
    event.preventDefault(); const value={...entry,start,end:end||undefined};
    const message=validatePeriod(value,data.periods,maxDate);
    if(message) {setError(message);return;}
    setSaving(true); const ok=await onSave(value); setSaving(false); if(!ok) setError('保存失败，表单草稿已保留，请重试。');
  }
  return <Modal title="修改经期记录" onClose={onClose} onAndroidBack={onAndroidBack} dirty={dirty} canClose={()=>!saving} className="period-dialog"><form onSubmit={submit}>
    <label>开始日期<input type="date" disabled={saving} required value={start} max={maxDate} onChange={e=>setStart(e.target.value)}/></label>
    <label>结束日期（修改进行中记录时可留空）<input type="date" disabled={saving} value={end} min={start} max={maxDate} onChange={e=>setEnd(e.target.value)}/></label>
    <p className="period-fine">只填写真实发生的日期。流量、症状与心情在对应日期单独记录。</p>
    {error&&<p role="alert" className="error-message">{error}</p>}{notice&&<p role="status">{notice}</p>}<footer className="modal-actions"><Button type="submit" disabled={saving}>保存经期记录</Button></footer>
  </form></Modal>;
}
export function PeriodHistory({ data, error, saving, onRetry, onEdit, onRemove, onClose }: {data:PeriodData;error:string;saving:boolean;onRetry:()=>void;onEdit:(entry:PeriodEntry)=>void;onRemove:(id:string)=>void;onClose:()=>void}) {
  const [removing,setRemoving]=useState<string>();
  return <Modal title="历史经期记录" onClose={onClose} className="period-dialog"
    onAndroidBack={() => { if (!removing) return false; setRemoving(undefined); return true; }}>
    {error && <div role="alert" className="period-error">
      <p>{error}</p><p>{recoveryNotice()}</p>
      <Button variant="soft" disabled={saving} onClick={onRetry}>重试保存</Button>
    </div>}
    {saving && <p role="status">正在保存…</p>}
    <ul className="period-history-list">
      {sortedPeriods(data.periods).reverse().map(entry => <li key={entry.id}>
        <div className="period-history-row">
          <span>{entry.start} — {entry.end ? shortDate(entry.end) : '进行中'}</span>
          <div>
            <button type="button" className="icon-button" aria-label={`修改 ${entry.start}`} onClick={()=>onEdit(entry)}><Pencil size={18}/></button>
            <button type="button" className="icon-button" aria-label={`删除 ${entry.start}`} onClick={()=>setRemoving(entry.id)}><Trash2 size={18}/></button>
          </div>
        </div>
        {removing === entry.id && <div className="period-delete-confirm">
          <p>删除这次经期？日期日记会保留，预测将重新计算。</p>
          <div className="period-recovery-actions">
            <Button variant="soft" onClick={()=>setRemoving(undefined)}>取消</Button>
            <Button variant="danger" onClick={()=>{onRemove(entry.id);setRemoving(undefined);}}>确认删除</Button>
          </div>
        </div>}
      </li>)}
    </ul>
    {!data.periods.length && <p className="period-fine">还没有经期记录。</p>}
  </Modal>;
}
export function PeriodSettings({ data, today, onSave, onClose }: {data:PeriodData;today:string;onSave:(value:CycleSettings)=>Promise<boolean>;onClose:()=>void}) {
  const [draft,setDraft]=usePeriodDraft('settings',()=>({cycle:String(data.settings.cycleLength),period:String(data.settings.periodLength)}));
  const {cycle,period}=draft;
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  const stats=cycleStats(data,today);
  const dirty = cycle !== String(data.settings.cycleLength) || period !== String(data.settings.periodLength);
  const notice = recoveryNotice();
  return <Modal title="周期设置与预测规则" onClose={onClose} dirty={dirty} canClose={()=>!saving} className="period-dialog"><form onSubmit={async e=>{e.preventDefault();setSaving(true);const ok=await onSave({cycleLength:Number(cycle),periodLength:Number(period)});setSaving(false);if(!ok) setError('保存失败，设置草稿已保留，请重试。');}}>
    <label>默认周期长度（天）<input type="number" disabled={saving} required min={15} max={90} value={cycle} onChange={e=>setDraft({...draft,cycle:e.target.value})}/></label>
    <label>默认经期长度（天）<input type="number" disabled={saving} required min={1} max={Math.min(15,Number(cycle))} value={period} onChange={e=>setDraft({...draft,period:e.target.value})}/></label>
    <p className="period-fine">仅在历史记录不足时使用；预测仅供记录参考，不用于避孕或医疗诊断。</p>
    <details className="period-rules-details">
      <summary>预测是如何计算的</summary>
      <p>初始 28 / 5 天是可修改的默认设置，不是你的统计数据。</p>
      <p>平均周期：最近最多 6 个相邻经期开始日期的间隔，四舍五入（当前 {stats.cycleSamples} 个间隔）。平均经期：最近最多 6 次已结束经期的天数（当前 {stats.periodSamples} 次）。</p>
      <p>下次经期 = 最近开始日期 + 平均周期；排卵日暂估为下次开始前 14 天；易孕期暂估为排卵前 5 天至后 1 天。只预测下一次，不自动生成真实记录；周期不规律或激素用药可能影响估算。</p>
    </details>
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="error-message">{error}</p>}
    <footer className="modal-actions"><Button type="submit" disabled={saving}>保存周期设置</Button></footer>
  </form></Modal>;
}
