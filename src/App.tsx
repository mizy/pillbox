import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Bell,
  Check,
  ClipboardList,
  Heart,
  History as HistoryIcon,
  Home,
  Package,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  balance,
  completed,
  dayKey,
  localInput,
  occurrences,
  quantity,
  takeDose,
  type Data,
  type Medicine,
  type Occurrence,
} from './domain.ts';
import { loadData, parseData, saveData, STORAGE_KEY } from './storage.ts';
import { notify } from './reminders.ts';
import Today from './Today.tsx';
import { Inventory, MedicineForm } from './Inventory.tsx';
import Plans from './Plans.tsx';
import History from './History.tsx';
import Settings from './Settings.tsx';

export type Change = (update: (data: Data) => Data, message?: string) => boolean;
const navigation = [
  { id: 'today', title: '今日', icon: Home },
  { id: 'inventory', title: '我的药仓', icon: Package },
  { id: 'plans', title: '用药与配药', icon: ClipboardList },
  { id: 'history', title: '历史记录', icon: HistoryIcon },
  { id: 'settings', title: '提醒与设置', icon: Bell },
];

// @entry: UI changes are published only after the owning storage boundary saves them.
export default function App() {
  const [loaded] = useState(loadData);
  const [data, setData] = useState(loaded.data);
  const dataRef = useRef(data);
  const [storageError, setStorageError] = useState(loaded.error);
  const [page, setPage] = useState('today');
  const [toast, setToast] = useState('');
  const [now, setNow] = useState(new Date());
  const [medicine, setMedicine] = useState<Medicine | 'new'>();
  const [dose, setDose] = useState<Occurrence | 'manual'>();
  const notified = useRef(new Set<string>());
  function change(update: (data: Data) => Data, message = '已保存') {
    try {
      if (storageError) throw new Error(storageError);
      const next = update(dataRef.current);
      saveData(next);
      dataRef.current = next;
      setData(next);
      setToast(message);
      return true;
    } catch (error) {
      setToast(error instanceof Error ? error.message : '保存失败，请重试。');
      return false;
    }
  }
  function restore(next: Data) {
    try {
      saveData(next);
      dataRef.current = next;
      setData(next);
      setStorageError('');
      setToast('备份已恢复');
      return true;
    } catch (error) {
      setToast(error instanceof Error ? error.message : '恢复失败');
      return false;
    }
  }
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    const visible = () => setNow(new Date());
    const storage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      try {
        const next = event.newValue ? parseData(event.newValue) : loadData().data;
        dataRef.current = next;
        setData(next);
        setStorageError('');
      } catch {
        setStorageError('其他页面写入的数据无法读取，请先备份，暂不写入。');
      }
    };
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', storage);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 6500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!data.settings.reminders || document.visibilityState !== 'visible') return;
    for (const occurrence of occurrences(data, dayKey(now))) {
      const since = now.getTime() - new Date(occurrence.at).getTime();
      if (since < 0 || completed(data, occurrence.key) || notified.current.has(occurrence.key))
        continue;
      notified.current.add(occurrence.key);
      setToast(`${occurrence.plan.name} 到时间了，完成后记得记录。`);
      void notify('小药仓 · 用药时间到了', occurrence.plan.name).catch(() =>
        setToast('系统通知未发送，请查看今日待确认用药。'),
      );
    }
  }, [data, now]);
  function navigate(next: string) {
    setPage(next);
    window.scrollTo({ top: 0 });
  }
  const due = occurrences(data, dayKey(now)).filter(
    (o) => new Date(o.at) <= now && !completed(data, o.key),
  ).length;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            navigate('today');
          }}
        >
          <span className="brand-mark">
            <Plus size={25} strokeWidth={3} />
          </span>
          <span>
            小药仓<small>YOUR DAILY DOSE OF CARE</small>
          </span>
        </a>
        <p className="sidebar-label">我的日常</p>
        <nav>
          {navigation.map(({ id, title, icon: Icon }) => (
            <button key={id} className={page === id ? 'active' : ''} onClick={() => navigate(id)}>
              <Icon size={20} />
              <span>{title}</span>
              {id === 'today' && due > 0 && <b className="nav-count">{due}</b>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-care">
            <Heart size={24} />
            <p>
              照顾自己，
              <br />
              从记得每一次开始。
            </p>
            <span>ONE LITTLE STEP AT A TIME</span>
          </div>
          <p>
            <ShieldCheck size={14} /> 数据只保存在本机
          </p>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <span className="mobile-brand">
            <span className="brand-mark">
              <Plus size={18} strokeWidth={3} />
            </span>
            小药仓
          </span>
          <span className="desktop-breadcrumb">
            我的日常 <span>/</span> {navigation.find((n) => n.id === page)?.title}
          </span>
          <div>
            <span className="date-label">
              {now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}
            </span>
            <button
              className="icon-button notification-button"
              aria-label="查看提醒设置"
              onClick={() => navigate('settings')}
            >
              <Bell size={19} />
              {due > 0 && <i />}
            </button>
            <span className="avatar">我</span>
          </div>
        </header>
        <div className="main-content">
          {storageError && (
            <div className="error-banner" role="alert">
              {storageError}
              <button onClick={() => navigate('settings')}>
                前往备份与恢复 <ArrowUpRight size={15} />
              </button>
            </div>
          )}
          {page === 'today' && (
            <Today
              data={data}
              now={now}
              onTake={(o) => setDose(o ?? 'manual')}
              onAdd={() => setMedicine('new')}
              onInventory={() => navigate('inventory')}
            />
          )}
          {page === 'inventory' && (
            <Inventory
              data={data}
              change={change}
              onEdit={setMedicine}
              onAdd={() => setMedicine('new')}
            />
          )}
          {page === 'plans' && <Plans data={data} change={change} />}
          {page === 'history' && <History data={data} change={change} />}
          {page === 'settings' && (
            <Settings data={data} change={change} restore={restore} message={setToast} />
          )}
          <footer className="page-footer">
            <span>小药仓 · 每一份，都记得</span>
            <ShieldCheck size={13} />
            <span>你的记录，留在你的设备</span>
          </footer>
        </div>
      </main>
      <nav className="bottom-nav" aria-label="手机导航">
        {navigation.map(({ id, title, icon: Icon }) => (
          <button key={id} className={page === id ? 'active' : ''} onClick={() => navigate(id)}>
            <Icon size={21} />
            <span>
              {title
                .replace('用药与配药', '方案')
                .replace('提醒与设置', '提醒')
                .replace('我的药仓', '药仓')
                .replace('历史记录', '历史')}
            </span>
          </button>
        ))}
      </nav>
      {medicine && (
        <MedicineForm
          med={medicine === 'new' ? undefined : medicine}
          change={change}
          close={() => setMedicine(undefined)}
        />
      )}
      {dose && (
        <DoseForm
          occurrence={dose === 'manual' ? undefined : dose}
          data={data}
          change={change}
          close={() => setDose(undefined)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={19} />
          <span>{toast}</span>
          <button aria-label="关闭提示" onClick={() => setToast('')}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function DoseForm({
  occurrence,
  data,
  change,
  close,
}: {
  occurrence?: Occurrence;
  data: Data;
  change: Change;
  close: () => void;
}) {
  const meds = data.medicines.filter((m) => !m.archived);
  const [medicineId, setMedicineId] = useState(meds[0]?.id ?? '');
  const [planId, setPlanId] = useState('');
  const selectedPlan = data.plans.find((p) => p.id === planId);
  const selectedMed = meds.find((m) => m.id === medicineId);
  const items = occurrence?.plan.items ?? selectedPlan?.items;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const note = String(form.get('note')).trim();
    if (
      change(
        (d) =>
          takeDose(
            d,
            items ?? [{ medicineId, amount: Number(form.get('amount')) }],
            String(form.get('at')),
            note || occurrence?.plan.name || selectedPlan?.name || '手动用药记录',
            occurrence?.key,
          ),
        '已记录用药，库存已扣减',
      )
    )
      close();
  }
  return (
    <div className="modal-backdrop">
      <section className="modal" role="dialog" aria-modal="true" aria-label="记录用药">
        <form onSubmit={submit}>
          <p className="eyebrow">ONE LITTLE MOMENT</p>
          <h2>{occurrence ? occurrence.plan.name : '记录吃药 / 打针'}</h2>
          <p className="muted">确认实际用量和时间，保存后扣减库存。</p>
          {!meds.length ? (
            <p className="quiet-note">请先到“我的药仓”添加药品和现有数量。</p>
          ) : (
            <>
              {!occurrence && (
                <>
                  <label>
                    按需方案（选填）
                    <select value={planId} onChange={(e) => setPlanId(e.target.value)}>
                      <option value="">单独选择药品</option>
                      {data.plans
                        .filter((p) => !p.paused && p.frequency === 'asNeeded')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {!selectedPlan && (
                    <>
                      <label>
                        药品
                        <select value={medicineId} onChange={(e) => setMedicineId(e.target.value)}>
                          {meds.map((m) => (
                            <option value={m.id} key={m.id}>
                              {m.kind === 'injection' ? '打针' : '吃药'} · {m.name}（余{' '}
                              {quantity(balance(data, m.id))} {m.unit}）
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        本次用量（{selectedMed?.unit}）
                        <input
                          name="amount"
                          autoFocus
                          required
                          type="number"
                          min="0.0001"
                          step="0.0001"
                          defaultValue="1"
                        />
                      </label>
                    </>
                  )}
                </>
              )}
              {items && (
                <div className="dose-summary">
                  {items.map((i) => {
                    const med = meds.find((m) => m.id === i.medicineId);
                    return (
                      <div key={i.medicineId}>
                        <span>{med?.name ?? '已归档药品'}</span>
                        <b>
                          {quantity(i.amount)} {med?.unit}
                        </b>
                      </div>
                    );
                  })}
                </div>
              )}
              <label>
                实际服用 / 注射时间
                <input
                  name="at"
                  required
                  type="datetime-local"
                  max={localInput()}
                  defaultValue={localInput()}
                />
              </label>
              <label>
                备注（选填）
                <input name="note" maxLength={160} placeholder="例如：饭后、补记昨天的用药" />
              </label>
            </>
          )}
          <div className="form-actions">
            <button type="button" className="button outline" onClick={close}>
              取消
            </button>
            <button className="button dark" disabled={!meds.length}>
              <Check size={16} /> 确认并记录
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
