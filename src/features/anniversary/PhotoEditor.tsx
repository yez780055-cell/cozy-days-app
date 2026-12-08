import { useState, type ChangeEvent } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import type { Anniversary } from './model';
import { AnniversaryArt } from './AnniversaryArt';

async function prepareImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) throw new Error('请选择不超过 20 MB 的图片。');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('图片处理失败，请重试。');
    const maxSides = [1200, 960, 720, 540];
    for (let i = 0; i < maxSides.length; i++) {
      const scale = Math.min(1, maxSides[i] / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = '#fff8ef';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const minQuality = i === maxSides.length - 1 ? 0.32 : 0.52;
      for (let quality = 0.82; quality >= minQuality - 0.001; quality -= 0.1) {
        const output = canvas.toDataURL('image/jpeg', Math.max(0.32, quality));
        if (output.length <= 600000) return output;
      }
    }
    throw new Error('图片压缩后仍超出体积限制，请选择另一张图片。');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoEditor({
  value,
  busy,
  error: saveError,
  onClose,
  onSave,
}: {
  value: Anniversary;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (value: Anniversary) => Promise<void>;
}) {
  const [image, setImage] = useState(value.backgroundImage);
  const [x, setX] = useState(value.backgroundX ?? 50);
  const [y, setY] = useState(value.backgroundY ?? 50);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      setImage(await prepareImage(file));
      setX(50);
      setY(50);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法读取图片，请重试。');
    } finally {
      setLoading(false);
    }
  }

  const dirty =
    image !== value.backgroundImage ||
    (!!image && (x !== (value.backgroundX ?? 50) || y !== (value.backgroundY ?? 50)));

  return (
    <Modal
      title="照片"
      onClose={onClose}
      className="ann-modal ann-photo-modal"
      dirty={dirty}
      canClose={() => !busy && !loading}
    >
      {image ? (
        <>
          <AnniversaryArt
            image={image}
            x={x}
            y={y}
            onPan={busy || loading ? undefined : focus => {
              setX(focus.x);
              setY(focus.y);
            }}
          />
          <div className="ann-photo-inline-actions">
            <label className="ann-photo-inline-btn">
              <Upload size={15} aria-hidden="true" />
              <span>更换照片</span>
              <input type="file" accept="image/*" disabled={busy || loading} onChange={select} />
            </label>
            <button
              type="button"
              className="ann-photo-inline-btn ann-photo-inline-btn--danger"
              disabled={busy || loading}
              onClick={() => setImage(undefined)}
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>移除照片</span>
            </button>
          </div>
          <div className="ann-photo-controls">
            <label>
              <span>水平</span>
              <input
                type="range"
                className="ann-range-slider"
                min="0"
                max="100"
                value={x}
                disabled={busy || loading}
                onChange={e => setX(Number(e.target.value))}
              />
            </label>
            <label>
              <span>垂直</span>
              <input
                type="range"
                className="ann-range-slider"
                min="0"
                max="100"
                value={y}
                disabled={busy || loading}
                onChange={e => setY(Number(e.target.value))}
              />
            </label>
          </div>
        </>
      ) : (
        <label className="ann-art ann-art--empty-picker">
          <span className="ann-art-empty">
            <ImageIcon size={30} strokeWidth={1.55} />
            <span>点击选择照片</span>
          </span>
          <input type="file" accept="image/*" disabled={busy || loading} onChange={select} />
        </label>
      )}

      {loading && <p role="status" className="ann-hint">处理中…</p>}
      {(error || saveError) && <p className="error-message" role="alert">{error || saveError}</p>}

      <footer className="modal-actions">
        <Button
          disabled={busy || loading || !dirty}
          onClick={() =>
            void onSave({
              ...value,
              backgroundImage: image,
              backgroundX: image ? x : undefined,
              backgroundY: image ? y : undefined,
            })
          }
        >
          {busy ? '保存中…' : '保存'}
        </Button>
      </footer>
    </Modal>
  );
}
