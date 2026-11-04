import { useState, type FormEvent } from 'react';
import { Archive, PackagePlus, Pill, Plus, Syringe } from 'lucide-react';
import {
  balance,
  dailyUsage,
  dayKey,
  id,
  lastDose,
  quantity,
  stockMovement,
  type Data,
  type Medicine,
} from './domain.ts';
import type { Change } from './App.tsx';

export function Inventory({
  data,
  change,
  onEdit,
  onAdd,
}: {
  data: Data;
  change: Change;
  onEdit: (med: Medicine) => void;
  onAdd: () => void;
}) {
  const [filter, setFilter] = useState('all');
  const [stock, setStock] = useState<Medicine>();
  const active = data.medicines.filter(
    (m) => !m.archived && (filter === 'all' || m.kind === filter),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR LITTLE PHARMACY</p>
          <h2>我的药仓</h2>
          <p>每一种药，还剩多少，一目了然。</p>
        </div>
        <button className="button dark" onClick={onAdd}>
          <Plus size={17} /> 添加药品
        </button>
      </div>
      <div className="segmented" aria-label="药品类型">
        {[
          ['all', '全部药品'],
          ['oral', '口服'],
          ['injection', '针剂'],
        ].map(([value, label]) => (
          <button
            className={filter === value ? 'active' : ''}
            key={value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {!active.length && (
        <div className="empty">
          <PackagePlus />
          <h4>药仓等你来填满</h4>
          <p>添加药品和现有数量，开始记录每一次用药。</p>
          <button className="button outline" onClick={onAdd}>
            添加第一种药品
          </button>
        </div>
      )}
      <div className="inventory-grid">
        {active.map((med) => {
          const amount = balance(data, med.id);
          const usage = dailyUsage(data, med.id);
          const last = lastDose(data, med.id);
          return (
            <article className="inventory-card" key={med.id}>
              <div className="inventory-head">
                <span className={`med-icon ${med.kind}`}>
                  {med.kind === 'injection' ? <Syringe /> : <Pill />}
                </span>
                <div className="inventory-name">
                  <h3>{med.name}</h3>
                  <p>{med.specification || (med.kind === 'injection' ? '注射用药' : '口服用药')}</p>
                </div>
                <strong
                  className="inventory-count"
                  aria-label={`当前剩余 ${quantity(amount)} ${med.unit}`}
                >
                  {quantity(amount)}
                  <small> {med.unit}</small>
                </strong>
              </div>
              <div className="inventory-details">
                <p>
                  <b title="按当前方案预计">
                    {usage > 0 ? `约可用 ${Math.floor(amount / usage)} 天` : '按需使用'}
                  </b>
                  {med.packSize > 0 && (
                    <span title="按逐支使用估算">
                      折合 {Math.floor(amount / med.packSize)} 整支
                      {amount % med.packSize > 0
                        ? ` ＋ ${quantity(amount % med.packSize)} ${med.unit}`
                        : ''}
                    </span>
                  )}
                  {med.packSize === 0 && med.expiresOn && (
                    <span className={med.expiresOn < dayKey() ? 'amber-text' : ''}>
                      有效期至 {med.expiresOn}
                      {med.expiresOn < dayKey() ? ' · 已过期' : ''}
                    </span>
                  )}
                </p>
                <p className="inventory-recent">
                  <span>
                    最近{' '}
                    {last
                      ? new Date(last.at).toLocaleString('zh-CN', {
                          month: 'numeric',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '尚未记录'}
                  </span>
                  {med.packSize > 0 && med.expiresOn && (
                    <span className={med.expiresOn < dayKey() ? 'amber-text' : ''}>
                      有效期至 {med.expiresOn}
                      {med.expiresOn < dayKey() ? ' · 已过期' : ''}
                    </span>
                  )}
                </p>
              </div>
              <div className="inventory-actions">
                <span className={`badge ${amount <= med.lowStock ? 'amber' : 'green'}`}>
                  {amount <= med.lowStock ? '库存偏低' : '库存充足'}
                </span>
                <div>
                  <button
                    className="text-button inventory-edit"
                    aria-label={`编辑${med.name}`}
                    onClick={() => onEdit(med)}
                  >
                    编辑
                  </button>
                  <button className="text-button" onClick={() => setStock(med)}>
                    <Plus size={14} /> 补货 / 盘点
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {!!data.medicines.filter((m) => m.archived).length && (
        <details className="archived">
          <summary>已归档药品</summary>
          {data.medicines
            .filter((m) => m.archived)
            .map((med) => (
              <div key={med.id}>
                {med.name}
                <button
                  className="text-button"
                  onClick={() =>
                    change(
                      (d) => ({
                        ...d,
                        medicines: d.medicines.map((m) =>
                          m.id === med.id ? { ...m, archived: false } : m,
                        ),
                      }),
                      '已恢复药品',
                    )
                  }
                >
                  恢复
                </button>
              </div>
            ))}
        </details>
      )}
      {stock && (
        <StockForm med={stock} data={data} change={change} close={() => setStock(undefined)} />
      )}
    </>
  );
}

function StockForm({
  med,
  data,
  change,
  close,
}: {
  med: Medicine;
  data: Data;
  change: Change;
  close: () => void;
}) {
  const [mode, setMode] = useState('restock');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault();
    if (
      change((d) => {
        const delta = mode === 'restock' ? Number(amount) : Number(amount) - balance(d, med.id);
        return {
          ...d,
          movements: [
            ...d.movements,
            stockMovement(
              med,
              mode === 'restock' ? 'restock' : 'adjust',
              delta,
              note || (mode === 'restock' ? '补货入库' : '手动盘点'),
            ),
          ],
        };
      }, '库存已更新')
    )
      close();
  }
  return (
    <div className="modal-backdrop">
      <section className="modal" role="dialog" aria-modal="true" aria-label="补货或盘点">
        <form onSubmit={submit}>
          <h2>{med.name}</h2>
          <p className="muted">
            当前剩余 {quantity(balance(data, med.id))} {med.unit}
          </p>
          <div className="segmented">
            <button
              type="button"
              className={mode === 'restock' ? 'active' : ''}
              onClick={() => setMode('restock')}
            >
              补货入库
            </button>
            <button
              type="button"
              className={mode === 'adjust' ? 'active' : ''}
              onClick={() => setMode('adjust')}
            >
              盘点 / 丢弃
            </button>
          </div>
          <label>
            {mode === 'restock' ? '本次增加数量' : '盘点后实际剩余'}（{med.unit}）
            <input
              autoFocus
              required
              type="number"
              min={mode === 'restock' ? '0.0001' : '0'}
              step="0.0001"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            备注
            <input
              maxLength={160}
              placeholder="例如：新买一盒、过期丢弃"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className="form-actions">
            <button type="button" className="button outline" onClick={close}>
              取消
            </button>
            <button className="button dark">保存库存</button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function MedicineForm({
  med,
  change,
  close,
}: {
  med?: Medicine;
  change: Change;
  close: () => void;
}) {
  const [kind, setKind] = useState(med?.kind ?? 'oral');
  const [unit, setUnit] = useState(med?.unit ?? '片');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const medicine: Medicine = {
      id: med?.id ?? id(),
      name: String(form.get('name')).trim(),
      kind,
      specification: String(form.get('specification')).trim(),
      unit: unit.trim(),
      packSize: Number(form.get('packSize') ?? 0),
      expiresOn: String(form.get('expiresOn')),
      lowStock: Number(form.get('lowStock')),
      archived: false,
    };
    if (!medicine.name || !medicine.unit) return;
    if (
      change(
        (d) => ({
          ...d,
          medicines: med
            ? d.medicines.map((m) => (m.id === med.id ? medicine : m))
            : [...d.medicines, medicine],
          movements: med
            ? d.movements
            : [
                ...d.movements,
                stockMovement(medicine, 'initial', Number(form.get('stock')), '初始库存'),
              ],
        }),
        med ? '药品信息已保存' : '药品已加入药仓',
      )
    )
      close();
  }
  function archive() {
    if (
      change((d) => {
        if (d.plans.some((p) => !p.paused && p.items.some((i) => i.medicineId === med?.id)))
          throw new Error('请先暂停包含此药品的方案，再归档。');
        return {
          ...d,
          medicines: d.medicines.map((m) => (m.id === med?.id ? { ...m, archived: true } : m)),
        };
      }, '药品已归档，历史记录保留')
    )
      close();
  }
  return (
    <div className="modal-backdrop">
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={med ? '编辑药品' : '添加药品'}
      >
        <form onSubmit={submit}>
          <p className="eyebrow">YOUR LITTLE PHARMACY</p>
          <h2>{med ? '编辑药品' : '添加一份安心'}</h2>
          <div className="segmented">
            <button
              type="button"
              className={kind === 'oral' ? 'active' : ''}
              onClick={() => {
                setKind('oral');
                if (!med) setUnit('片');
              }}
            >
              <Pill size={16} /> 口服药品
            </button>
            <button
              type="button"
              className={kind === 'injection' ? 'active' : ''}
              onClick={() => {
                setKind('injection');
                if (!med) setUnit('支');
              }}
            >
              <Syringe size={16} /> 注射用药
            </button>
          </div>
          <label>
            药品名称
            <input
              name="name"
              autoFocus
              required
              maxLength={60}
              placeholder="按包装填写名称"
              defaultValue={med?.name}
            />
          </label>
          <label>
            规格 / 备注
            <input
              name="specification"
              maxLength={100}
              placeholder="例如：每片 10 mg"
              defaultValue={med?.specification}
            />
          </label>
          <div className="form-row">
            {!med && (
              <label>
                现有总量
                <input name="stock" required type="number" min="0" step="0.0001" placeholder="0" />
              </label>
            )}
            <label>
              计量单位
              <input
                list="units"
                aria-label="计量单位"
                required
                maxLength={12}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                readOnly={!!med}
              />
              <datalist id="units">
                {['片', '粒', '支', '剂', 'mL', 'mg', 'U', '袋', '滴'].map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </datalist>
            </label>
          </div>
          {med && <p className="field-help">计量单位与历史一致；库存通过“补货 / 盘点”调整。</p>}
          {kind === 'injection' && (
            <label>
              每支总用量（{unit}，一次性针剂填 0）
              <input
                name="packSize"
                type="number"
                min="0"
                step="0.0001"
                defaultValue={med?.packSize ?? 0}
              />
              <span className="field-help">
                多次使用的笔 / 瓶，按同一单位填写总量；余量会折算为整支和零头。
              </span>
            </label>
          )}
          <div className="form-row">
            <label>
              低库存提示线（{unit}）
              <input
                name="lowStock"
                required
                type="number"
                min="0"
                step="0.0001"
                defaultValue={med?.lowStock ?? 5}
              />
            </label>
            <label>
              有效期至（选填）
              <input name="expiresOn" type="date" defaultValue={med?.expiresOn} />
            </label>
          </div>
          <div className="form-actions">
            {med && (
              <button
                type="button"
                className="icon-button danger"
                aria-label="归档药品"
                onClick={archive}
              >
                <Archive size={18} />
              </button>
            )}
            <button className="button outline" type="button" onClick={close}>
              取消
            </button>
            <button className="button dark">{med ? '保存修改' : '加入药仓'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
