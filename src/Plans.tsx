import { useState, type FormEvent } from 'react';
import { Bell, CalendarDays, Edit3, Pause, Play, Plus, Trash2 } from 'lucide-react';
import {
  addDays,
  balance,
  completed,
  dayKey,
  id,
  occurrences,
  quantity,
  type Data,
  type Plan,
  type PlanItem,
} from './domain.ts';
import type { Change } from './App.tsx';

const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
export function planFrequency(plan: Plan) {
  if (plan.frequency === 'weekly') return `每周${plan.weekdays.map((d) => weekdays[d]).join('、')}`;
  if (plan.frequency === 'interval') return `每 ${plan.intervalDays} 天`;
  return plan.frequency === 'asNeeded' ? '按需用药' : '每天';
}

export default function Plans({ data, change }: { data: Data; change: Change }) {
  const [edit, setEdit] = useState<Plan | 'new'>();
  const [days, setDays] = useState(7);
  const needs = new Map<string, number>();
  for (let i = 0; i < days; i++) {
    for (const o of occurrences(data, addDays(dayKey(), i))) {
      if (!completed(data, o.key))
        for (const item of o.plan.items)
          needs.set(item.medicineId, (needs.get(item.medicineId) ?? 0) + item.amount);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">A ROUTINE THAT FITS YOU</p>
          <h2>用药与配药</h2>
          <p>把你的安排放在一起，每天照着记录。</p>
        </div>
        <button
          className="button dark"
          onClick={() => setEdit('new')}
          disabled={!data.medicines.some((m) => !m.archived)}
        >
          <Plus size={17} /> 新建方案
        </button>
      </div>
      {!data.plans.length && (
        <div className="empty">
          <CalendarDays />
          <h4>建立你的用药节奏</h4>
          <p>
            {data.medicines.some((m) => !m.archived)
              ? '一个方案可以包含多种药品，分别填写每次用量。'
              : '先到药仓添加药品，再设置服用或注射时间。'}
          </p>
        </div>
      )}
      <div className="plan-list">
        {data.plans.map((plan) => (
          <article className={`plan-card ${plan.paused ? 'paused' : ''}`} key={plan.id}>
            <div className="plan-card-heading">
              <span className="med-icon">
                <CalendarDays />
              </span>
              <div>
                <h3>{plan.name}</h3>
                <p>
                  {planFrequency(plan)} ·{' '}
                  {plan.frequency === 'asNeeded' ? '手动记录' : plan.times.join(' / ')}
                </p>
              </div>
              <span className={`badge ${plan.paused ? '' : 'green'}`}>
                {plan.paused ? '已暂停' : '进行中'}
              </span>
            </div>
            <div className="plan-items">
              {plan.items.map((item) => {
                const med = data.medicines.find((m) => m.id === item.medicineId);
                return (
                  <span key={item.medicineId}>
                    {med?.name}{' '}
                    <b>
                      {quantity(item.amount)} {med?.unit}
                    </b>
                  </span>
                );
              })}
            </div>
            <div className="plan-footer">
              <span>
                {plan.startOn} 起{plan.endOn ? ` · 至 ${plan.endOn}` : ''}
              </span>
              <div>
                <button
                  className="icon-button"
                  aria-label={`编辑${plan.name}`}
                  onClick={() => setEdit(plan)}
                >
                  <Edit3 size={17} />
                </button>
                <button
                  className="icon-button"
                  aria-label={`${plan.paused ? '启用' : '暂停'}${plan.name}`}
                  onClick={() =>
                    change(
                      (d) => {
                        if (
                          plan.paused &&
                          plan.items.some(
                            (i) => d.medicines.find((m) => m.id === i.medicineId)?.archived,
                          )
                        )
                          throw new Error('请先恢复方案内已归档的药品。');
                        return {
                          ...d,
                          plans: d.plans.map((p) =>
                            p.id === plan.id ? { ...p, paused: !p.paused } : p,
                          ),
                        };
                      },
                      plan.paused ? '方案已启用' : '方案已暂停',
                    )
                  }
                >
                  {plan.paused ? <Play size={17} /> : <Pause size={17} />}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <section className="section prep-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PREPARE A LITTLE AHEAD</p>
            <h3>提前配好，心里有数</h3>
          </div>
          <select
            aria-label="配药天数"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            <option value={7}>未来 7 天</option>
            <option value={14}>未来 14 天</option>
            <option value={30}>未来 30 天</option>
          </select>
        </div>
        <p className="muted">
          从今天起，统计尚未确认的计划用量。分装进药盒后，仍在实际服用时记录扣减。
        </p>
        {!needs.size ? (
          <p className="quiet-note">设置固定方案后，这里会生成配药清单。</p>
        ) : (
          <div className="prep-table">
            {[...needs].map(([medicineId, amount]) => {
              const med = data.medicines.find((m) => m.id === medicineId)!;
              const stock = balance(data, medicineId);
              return (
                <div key={medicineId}>
                  <span>{med.name}</span>
                  <span>
                    需{' '}
                    <b>
                      {quantity(amount)} {med.unit}
                    </b>
                  </span>
                  <span className={stock < amount ? 'amber-text' : 'green-text'}>
                    {stock < amount
                      ? `缺 ${quantity(amount - stock)} ${med.unit}`
                      : `库存够用 · 余 ${quantity(stock)} ${med.unit}`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <p className="note">
        <Bell size={16} /> 方案保存后，可到“提醒与设置”导出日历提醒。
      </p>
      {edit && (
        <PlanForm
          plan={edit === 'new' ? undefined : edit}
          data={data}
          change={change}
          close={() => setEdit(undefined)}
        />
      )}
    </>
  );
}

function PlanForm({
  plan,
  data,
  change,
  close,
}: {
  plan?: Plan;
  data: Data;
  change: Change;
  close: () => void;
}) {
  const medicines = data.medicines.filter(
    (m) => !m.archived || plan?.items.some((i) => i.medicineId === m.id),
  );
  const [items, setItems] = useState<PlanItem[]>(
    plan?.items ?? [{ medicineId: medicines[0].id, amount: 1 }],
  );
  const [times, setTimes] = useState(plan?.times ?? ['08:00']);
  const [frequency, setFrequency] = useState<Plan['frequency']>(plan?.frequency ?? 'daily');
  const [selectedDays, setSelectedDays] = useState(plan?.weekdays ?? [1]);
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const startOn = String(form.get('startOn'));
    const endOn = String(form.get('endOn'));
    if (endOn && endOn < startOn) {
      setError('结束日期需要晚于或等于开始日期。');
      return;
    }
    if (frequency === 'weekly' && !selectedDays.length) {
      setError('请至少选择一周中的一天。');
      return;
    }
    if (new Set(items.map((i) => i.medicineId)).size !== items.length) {
      setError('同一种药请合并到一行填写。');
      return;
    }
    if (new Set(times).size !== times.length) {
      setError('提醒时间不能重复。');
      return;
    }
    const next: Plan = {
      id: plan?.id ?? id(),
      name: String(form.get('name')).trim(),
      items,
      times: [...times].sort(),
      frequency,
      weekdays: selectedDays,
      intervalDays: Number(form.get('intervalDays') ?? 1),
      startOn,
      endOn,
      paused: plan?.paused ?? false,
    };
    if (!next.name) {
      setError('请填写方案名称。');
      return;
    }
    if (
      change(
        (d) => ({
          ...d,
          plans: plan ? d.plans.map((p) => (p.id === plan.id ? next : p)) : [...d.plans, next],
        }),
        '方案已保存',
      )
    )
      close();
  }
  return (
    <div className="modal-backdrop">
      <section
        className="modal wide"
        role="dialog"
        aria-modal="true"
        aria-label={plan ? '编辑用药方案' : '新建用药方案'}
      >
        <form onSubmit={submit}>
          <p className="eyebrow">MAKE IT YOUR ROUTINE</p>
          <h2>{plan ? '编辑用药方案' : '新建用药方案'}</h2>
          <label>
            方案名称
            <input
              autoFocus
              name="name"
              required
              maxLength={60}
              placeholder="例如：早餐后用药、每周打针"
              defaultValue={plan?.name}
            />
          </label>
          <fieldset>
            <legend>每次使用哪些药品</legend>
            {items.map((item, index) => (
              <div className="item-form-row" key={index}>
                <select
                  aria-label={`第${index + 1}种药品`}
                  value={item.medicineId}
                  onChange={(e) =>
                    setItems(
                      items.map((v, i) => (i === index ? { ...v, medicineId: e.target.value } : v)),
                    )
                  }
                >
                  {medicines.map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                      {m.archived ? '（已归档）' : ''}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={`第${index + 1}种药品每次用量`}
                  required
                  type="number"
                  min="0.0001"
                  step="0.0001"
                  value={item.amount}
                  onChange={(e) =>
                    setItems(
                      items.map((v, i) =>
                        i === index ? { ...v, amount: Number(e.target.value) } : v,
                      ),
                    )
                  }
                />
                <span>{medicines.find((m) => m.id === item.medicineId)?.unit}</span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`移除第${index + 1}种药品`}
                  disabled={items.length === 1}
                  onClick={() => setItems(items.filter((_, i) => i !== index))}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="text-button"
              onClick={() =>
                setItems([
                  ...items,
                  {
                    medicineId:
                      medicines.find((m) => !items.some((i) => i.medicineId === m.id))?.id ??
                      medicines[0].id,
                    amount: 1,
                  },
                ])
              }
            >
              <Plus size={15} /> 添加药品
            </button>
          </fieldset>
          <label>
            用药频率
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as Plan['frequency'])}
            >
              <option value="daily">每天</option>
              <option value="weekly">每周指定日期</option>
              <option value="interval">每隔几天</option>
              <option value="asNeeded">按需使用</option>
            </select>
          </label>
          {frequency === 'weekly' && (
            <div className="weekday-row">
              {weekdays.map((label, day) => (
                <button
                  type="button"
                  aria-pressed={selectedDays.includes(day)}
                  className={selectedDays.includes(day) ? 'selected' : ''}
                  key={day}
                  onClick={() =>
                    setSelectedDays(
                      selectedDays.includes(day)
                        ? selectedDays.filter((v) => v !== day)
                        : [...selectedDays, day].sort(),
                    )
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {frequency === 'interval' && (
            <label>
              每隔多少天（从开始日期计算）
              <input
                name="intervalDays"
                required
                type="number"
                min="1"
                max="365"
                step="1"
                defaultValue={plan?.intervalDays ?? 2}
              />
            </label>
          )}
          {frequency !== 'asNeeded' && (
            <fieldset>
              <legend>用药 / 注射时间</legend>
              <div className="time-fields">
                {times.map((time, index) => (
                  <div key={index}>
                    <input
                      aria-label={`第${index + 1}个用药时间`}
                      required
                      type="time"
                      value={time}
                      onChange={(e) =>
                        setTimes(times.map((v, i) => (i === index ? e.target.value : v)))
                      }
                    />
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`移除第${index + 1}个用药时间`}
                      disabled={times.length === 1}
                      onClick={() => setTimes(times.filter((_, i) => i !== index))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="text-button"
                onClick={() => setTimes([...times, '20:00'])}
              >
                <Plus size={15} /> 添加时间
              </button>
            </fieldset>
          )}
          <div className="form-row">
            <label>
              开始日期
              <input name="startOn" required type="date" defaultValue={plan?.startOn ?? dayKey()} />
            </label>
            <label>
              结束日期（选填）
              <input name="endOn" type="date" defaultValue={plan?.endOn} />
            </label>
          </div>
          {plan && (
            <p className="field-help">
              调整方案会更新计划列表，已记录的实际时间和用量保留在历史中。
            </p>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="form-actions">
            <button className="button outline" type="button" onClick={close}>
              取消
            </button>
            <button className="button dark">保存方案</button>
          </div>
        </form>
      </section>
    </div>
  );
}
