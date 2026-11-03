import { useState } from 'react';
import { History as HistoryIcon, RotateCcw } from 'lucide-react';
import { quantity, reversed, undoDose, type Data } from './domain.ts';
import type { Change } from './App.tsx';

const labels = {
  initial: '初始入库',
  restock: '补货入库',
  adjust: '库存盘点',
  dose: '用药记录',
  undo: '撤销恢复',
};
export default function History({ data, change }: { data: Data; change: Change }) {
  const [filter, setFilter] = useState('dose');
  const [search, setSearch] = useState('');
  const [date, setDate] = useState('');
  const [undo, setUndo] = useState<string>();
  const list = data.movements
    .filter(
      (m) =>
        (filter === 'all' || m.kind === 'dose') &&
        m.medicineName.includes(search) &&
        (!date || new Date(m.at).toLocaleDateString('sv-SE') === date),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">EVERY LITTLE MOMENT</p>
          <h2>用药与库存记录</h2>
          <p>实际发生的时间和用量，都在这里。</p>
        </div>
      </div>
      <div className="history-filters">
        <div className="segmented">
          <button className={filter === 'dose' ? 'active' : ''} onClick={() => setFilter('dose')}>
            用药记录
          </button>
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
            全部流水
          </button>
        </div>
        <input
          aria-label="搜索药品"
          placeholder="搜索药品名称"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <input
          type="date"
          aria-label="筛选记录日期"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      {!list.length && (
        <div className="empty">
          <HistoryIcon />
          <h4>这里会记得每一次</h4>
          <p>吃药、打针、补货与盘点后，都能在这里查到。</p>
        </div>
      )}
      <div className="history-list">
        {list.map((m) => {
          const undone = reversed(data, m.id);
          return (
            <article className={`history-card ${undone ? 'undone' : ''}`} key={m.id}>
              <span className={`history-dot ${m.kind === 'dose' ? 'green' : ''}`} />
              <div>
                <h4>
                  {m.medicineName}
                  <span className="badge">{undone ? '已撤销' : labels[m.kind]}</span>
                </h4>
                <p>
                  {new Date(m.at).toLocaleString('zh-CN', {
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  · {m.note}
                </p>
              </div>
              <strong>
                {m.amount > 0 ? '+' : ''}
                {quantity(m.amount)} <small>{m.unit}</small>
              </strong>
              {m.kind === 'dose' && !undone && (
                <button
                  className="icon-button"
                  aria-label={`撤销${m.medicineName}记录`}
                  title={m.scheduleKey ? '撤销本次方案内全部药品并恢复库存' : '撤销并恢复库存'}
                  onClick={() => setUndo(m.id)}
                >
                  <RotateCcw size={17} />
                </button>
              )}
            </article>
          );
        })}
      </div>
      {undo && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label="撤销记录">
            <h2>撤销这次用药？</h2>
            <p className="muted">
              本次方案内的用药记录将一起撤销，库存也会恢复。原记录仍保留在历史里。
            </p>
            <div className="form-actions">
              <button className="button outline" onClick={() => setUndo(undefined)}>
                保留记录
              </button>
              <button
                className="button dark"
                onClick={() => {
                  if (change((d) => undoDose(d, undo), '已撤销，库存已恢复')) setUndo(undefined);
                }}
              >
                撤销并恢复库存
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
