import { useState, type FormEvent } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { categoryKey, cleanCategoryName, type Category } from '../../data/categories';

export function CategoryManager({
  categories,
  onSave,
  onRemove,
  onClose,
}: {
  categories: Category[];
  onSave: (name: string, id?: string) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string>();
  const [deleting, setDeleting] = useState<Category>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function cancelEdit() {
    setEditing(undefined);
    setName('');
    setError('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    try {
      const cleaned = cleanCategoryName(name);
      if (categories.some(c => c.id !== editing && c.key === categoryKey(cleaned))) {
        throw new Error('分类名称已存在。');
      }
      setBusy(true);
      setError('');
      if (await onSave(cleaned, editing)) {
        setName('');
        setEditing(undefined);
      } else {
        setError('保存失败，请重试。');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '请检查分类名称。');
    } finally {
      setBusy(false);
    }
  }

  const editingOriginal = editing ? (categories.find(c => c.id === editing)?.name ?? '') : '';
  const dirty = !deleting && (editing ? name.trim() !== editingOriginal : name.trim().length > 0);

  return (
    <Modal
      title={deleting ? '删除分类' : '分类'}
      className="category-sheet"
      layout={deleting ? 'confirm' : 'sheet'}
      dirty={dirty}
      canClose={() => !busy}
      onAndroidBack={() => {
        if (deleting || !editing) return false;
        cancelEdit();
        return true;
      }}
      onClose={() => (deleting ? setDeleting(undefined) : onClose())}
    >
      {deleting ? (
        <section className="category-delete">
          <p>
            {categories.length <= 1
              ? `「${deleting.name}」是最后一个分类，删除后将自动新建「生活」分类承接已有待办。`
              : `删除「${deleting.name}」后，相关待办将移入「${
                  categories.find(c => c.id !== deleting.id && c.key === categoryKey('生活'))?.name ??
                  categories.find(c => c.id !== deleting.id)?.name ??
                  '生活'
                }」。`}
          </p>
          <div className="confirm-actions">
            <Button variant="soft" data-autofocus onClick={() => setDeleting(undefined)} disabled={busy}>
              取消
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                const success = await onRemove(deleting.id);
                setBusy(false);
                if (success) {
                  if (editing === deleting.id) {
                    setEditing(undefined);
                    setName('');
                  }
                  setDeleting(undefined);
                } else {
                  setError('删除失败，请重试。');
                }
              }}
            >
              删除
            </Button>
          </div>
        </section>
      ) : (
        <>
          <form className="category-form category-form--compact" onSubmit={submit}>
            <div className="category-input-row">
              <input
                id="category-name"
                aria-label="分类名称"
                data-autofocus
                value={name}
                maxLength={16}
                placeholder={editing ? '重命名分类' : '新分类名称'}
                onChange={event => setName(event.target.value)}
              />
              <button type="submit" className="category-submit-pill" disabled={busy || !name.trim()}>
                {editing ? '保存' : '添加'}
              </button>
            </div>
            {editing && (
              <button className="todo-note-cancel category-cancel" type="button" onClick={cancelEdit}>
                取消重命名
              </button>
            )}
          </form>

          <ul className="category-manager-list">
            {categories.map(category => (
              <li key={category.id}>
                <span>{category.name}</span>
                <div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`修改分类：${category.name}`}
                    onClick={() => {
                      setEditing(category.id);
                      setName(category.name);
                      setError('');
                    }}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`删除分类：${category.name}`}
                    onClick={() => {
                      setDeleting(category);
                      setError('');
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
