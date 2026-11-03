import { ArrowRight, Check, Clock3, Heart, Package, Pill, Plus, Syringe } from 'lucide-react';
import {
  balance,
  completed,
  dayKey,
  lastDose,
  occurrences,
  quantity,
  type Data,
  type Occurrence,
} from './domain.ts';

export default function Today({
  data,
  now,
  onTake,
  onAdd,
  onInventory,
}: {
  data: Data;
  now: Date;
  onTake: (occurrence?: Occurrence) => void;
  onAdd: () => void;
  onInventory: () => void;
}) {
  const today = dayKey(now);
  const list = occurrences(data, today);
  const done = list.filter((o) => completed(data, o.key)).length;
  const active = data.medicines.filter((m) => !m.archived);
  const low = active.filter((m) => balance(data, m.id) <= m.lowStock);
  const due = list.filter((o) => !completed(data, o.key) && new Date(o.at) <= now).length;
  const progress = list.length ? done / list.length : 0;
  return (
    <>
      <div className="today-heading">
        <p>{now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}</p>
        <h1>今日用药</h1>
      </div>
      <section className="hero">
        <div>
          <p className="hero-label">
            <Heart size={16} fill="currentColor" /> 用药进度
          </p>
          <h2>
            {done}
            <span> / {list.length} 次</span>
          </h2>
          <p className="hero-copy">
            {list.length
              ? done === list.length
                ? '今天的计划已全部记录，照顾得很好。'
                : `今天还有 ${list.length - done} 次用药等待记录。`
              : '从记录第一次吃药或打针开始。'}
          </p>
          <button className="button dark" onClick={() => onTake()}>
            <Plus size={18} /> 记录用药
          </button>
        </div>
        <div className="progress-ring" aria-label={`今日完成 ${Math.round(progress * 100)}%`}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="49" className="ring-track" />
            <circle
              cx="60"
              cy="60"
              r="49"
              className="ring-value"
              strokeDasharray={`${progress * 308} 308`}
            />
          </svg>
          <span>
            <Check size={27} />
            <small>{done === list.length && list.length ? '已完成' : '每天一点安心'}</small>
          </span>
        </div>
      </section>
      <div className="stats-grid">
        <div>
          <span>待确认</span>
          <strong className={due ? 'amber-text' : ''}>
            {due}
            <small> 次</small>
          </strong>
        </div>
        <div>
          <span>药品种类</span>
          <strong>
            {active.length}
            <small> 种</small>
          </strong>
        </div>
        <button onClick={onInventory}>
          <span>库存提醒</span>
          <strong className={low.length ? 'amber-text' : ''}>
            {low.length}
            <small>
              {' '}
              种 <ArrowRight size={15} />
            </small>
          </strong>
        </button>
      </div>
      <section className="section">
        <div className="section-heading">
          <div>
            <h3>今天的安排</h3>
          </div>
          <span className="muted">按用药时间排序</span>
        </div>
        {!list.length && (
          <div className="empty">
            <Clock3 />
            <h4>今天还没有固定安排</h4>
            <p>
              设置用药方案后，这里会按时间列出。
              <br />
              临时吃药或打针，也可以随时记录。
            </p>
            <button className="text-button" onClick={() => onTake()}>
              先记录一次 <ArrowRight size={15} />
            </button>
          </div>
        )}
        <div className="routine-list">
          {list.map((o) => {
            const isDone = completed(data, o.key);
            const isDue = !isDone && new Date(o.at) <= now;
            return (
              <article className={`routine-card ${isDone ? 'is-done' : ''}`} key={o.key}>
                <div className="routine-time">
                  <strong>{o.at.slice(11)}</strong>
                  <span>{isDone ? '已完成' : isDue ? '待确认' : '待用药'}</span>
                </div>
                <div className="routine-body">
                  <div className="card-title">
                    <h4>{o.plan.name}</h4>
                    <span className={`badge ${isDone ? 'green' : isDue ? 'amber' : ''}`}>
                      {isDone ? '已记录' : isDue ? '到时间了' : '计划中'}
                    </span>
                  </div>
                  <div className="dose-items">
                    {o.plan.items.map((i) => {
                      const med = data.medicines.find((m) => m.id === i.medicineId);
                      return (
                        med && (
                          <div className="dose-item" key={i.medicineId}>
                            {med.kind === 'injection' ? <Syringe size={16} /> : <Pill size={16} />}
                            <span>
                              {med.name}{' '}
                              <b>
                                {quantity(i.amount)} {med.unit}
                              </b>
                            </span>
                            <span className="remaining">
                              余 {quantity(balance(data, med.id))} {med.unit}
                            </span>
                          </div>
                        )
                      );
                    })}
                  </div>
                </div>
                <button
                  className={`button small ${isDone ? 'soft' : 'dark'}`}
                  disabled={isDone}
                  onClick={() => onTake(o)}
                >
                  {isDone ? (
                    <>
                      <Check size={16} /> 已完成
                    </>
                  ) : (
                    '记录完成'
                  )}
                </button>
              </article>
            );
          })}
        </div>
      </section>
      <section className="section">
        <div className="section-heading">
          <div>
            <h3>药仓余量</h3>
          </div>
          <button className="text-button" onClick={onInventory}>
            全部 <ArrowRight size={15} />
          </button>
        </div>
        {!active.length ? (
          <div className="empty compact">
            <Package />
            <h4>从第一份库存开始</h4>
            <p>录入手头的药品，之后每次记录都会自动扣减。</p>
            <button className="button outline" onClick={onAdd}>
              <Plus size={16} /> 添加药品
            </button>
          </div>
        ) : (
          <div className="stock-grid">
            {active.slice(0, 4).map((med) => {
              const stock = balance(data, med.id);
              const last = lastDose(data, med.id);
              return (
                <button className="stock-card" onClick={onInventory} key={med.id}>
                  <span className={`med-icon ${med.kind}`}>
                    {med.kind === 'injection' ? <Syringe size={23} /> : <Pill size={23} />}
                  </span>
                  <span className="stock-name">
                    {med.name}
                    <small>{med.kind === 'injection' ? '注射用药' : '口服用药'}</small>
                  </span>
                  <strong>
                    {quantity(stock)}
                    <small> {med.unit}</small>
                  </strong>
                  <span className="stock-footer">
                    {last
                      ? `上次：${new Date(last.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                      : '还没有用药记录'}
                    {stock <= med.lowStock && <b>需补货</b>}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
