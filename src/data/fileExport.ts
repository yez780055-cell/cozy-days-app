import { Capacitor, registerPlugin } from '@capacitor/core';

const backupFile = registerPlugin<{ save(options: { filename: string; json: string }): Promise<{ saved: boolean }> }>('BackupFile');

export type FileExportResult = { saved: boolean; message: string };

export async function saveJsonFile(filename: string, json: string, labels = {
  saved: '已保存文件。',
  cancelled: '已取消保存。',
  requested: '已请求下载文件，请在设备中确认已保存。',
}): Promise<FileExportResult> {
  if (Capacitor.getPlatform() === 'android') {
    const { saved } = await backupFile.save({ filename, json });
    return { saved, message: saved ? labels.saved : labels.cancelled };
  }
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  return { saved: true, message: labels.requested };
}
