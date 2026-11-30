import { useState } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { Download } from 'lucide-react';
import { saveJsonFile } from '../../data/fileExport';
import { validPeriodData } from './repository';

export function PeriodRecovery({entries,notice,onClose,onRestore}:{entries:unknown[];notice:string;onClose:()=>void;onRestore:(value:unknown)=>void}) {
  const [exportStatus, setExportStatus] = useState('');
  async function download(value:unknown) {
    setExportStatus('');
    try {
      const result = await saveJsonFile('cozy-days-period-recovery.json', JSON.stringify(value,null,2), {
        saved: '已保存恢复备份。',
        cancelled: '已取消保存。',
        requested: '已请求下载恢复备份，请在设备中确认文件已保存。',
      });
      setExportStatus(result.message);
    } catch {
      setExportStatus('暂时无法导出恢复备份，请重试。');
    }
  }
  return <Modal title="生理期恢复备份" onClose={onClose} className="period-dialog">
    <p className="period-fine">{notice}</p>
    {exportStatus && <p className="period-fine" role="status">{exportStatus}</p>}
    {entries.map((value,index) => {
      const item = value as {database?: unknown; draft?: unknown};
      return <section className="period-recovery-copy" key={index}>
        <h3>恢复副本 {index + 1}</h3>
        <Button variant="soft" onClick={()=>void download(value)}><Download size={16}/>导出备份</Button>
        <details><summary>查看完整内容</summary><pre>{JSON.stringify(value,null,2)}</pre></details>
        <div className="period-recovery-actions">
          {validPeriodData(item?.database) && <Button variant="soft" onClick={()=>onRestore(item.database)}>恢复此副本的记录库版本</Button>}
          {validPeriodData(item?.draft) && <Button variant="soft" onClick={()=>onRestore(item.draft)}>恢复此副本的草稿版本</Button>}
        </div>
      </section>;
    })}
  </Modal>;
}
