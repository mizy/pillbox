export type Medicine = {
  id: string;
  name: string;
  kind: 'oral' | 'injection';
  specification: string;
  unit: string;
  packSize: number;
  expiresOn: string;
  lowStock: number;
  archived: boolean;
};

export type PlanItem = { medicineId: string; amount: number };
export type Plan = {
  id: string;
  name: string;
  items: PlanItem[];
  times: string[];
  frequency: 'daily' | 'weekly' | 'interval' | 'asNeeded';
  weekdays: number[];
  intervalDays: number;
  startOn: string;
  endOn: string;
  paused: boolean;
};

export type Movement = {
  id: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  kind: 'initial' | 'restock' | 'adjust' | 'dose' | 'undo';
  amount: number;
  at: string;
  note: string;
  scheduleKey?: string;
  undoOf?: string;
};

export type Data = {
  version: 1;
  medicines: Medicine[];
  plans: Plan[];
  movements: Movement[];
  settings: { reminders: boolean };
};

export type Occurrence = { key: string; plan: Plan; at: string };
export const emptyData = (): Data => ({
  version: 1,
  medicines: [],
  plans: [],
  movements: [],
  settings: { reminders: false },
});
export const id = () => crypto.randomUUID();
export const round = (n: number) => Math.round(n * 10000) / 10000;
export const quantity = (n: number) =>
  new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 4 }).format(n);
export const dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const localInput = (date = new Date()) =>
  `${dayKey(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
export function addDays(day: string, count: number) {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + count);
  return dayKey(date);
}

export function balance(data: Data, medicineId: string) {
  return round(
    data.movements.filter((m) => m.medicineId === medicineId).reduce((sum, m) => sum + m.amount, 0),
  );
}
export function reversed(data: Data, movementId: string) {
  return data.movements.some((m) => m.undoOf === movementId);
}
export function completed(data: Data, key: string) {
  return data.movements.some(
    (m) => m.scheduleKey === key && m.kind === 'dose' && !reversed(data, m.id),
  );
}
export function activeOn(plan: Plan, day: string) {
  if (plan.paused || day < plan.startOn || (plan.endOn && day > plan.endOn)) return false;
  if (plan.frequency === 'asNeeded') return false;
  if (plan.frequency === 'weekly')
    return plan.weekdays.includes(new Date(`${day}T12:00:00`).getDay());
  if (plan.frequency === 'interval') {
    const diff = Math.round(
      (Date.parse(`${day}T12:00:00Z`) - Date.parse(`${plan.startOn}T12:00:00Z`)) / 86400000,
    );
    return diff % plan.intervalDays === 0;
  }
  return true;
}
export function occurrences(data: Data, day: string): Occurrence[] {
  return data.plans
    .filter((p) => activeOn(p, day))
    .flatMap((plan) =>
      plan.times.map((time) => ({ key: `${plan.id}:${day}:${time}`, plan, at: `${day}T${time}` })),
    )
    .sort((a, b) => a.at.localeCompare(b.at));
}

// @entry: A confirmed dose and its inventory deduction are the same durable movement.
export function takeDose(
  data: Data,
  items: PlanItem[],
  at: string,
  note: string,
  scheduleKey?: string,
): Data {
  if (scheduleKey && completed(data, scheduleKey))
    throw new Error('这次已经记录过了，请先查看历史。');
  const when = new Date(at);
  if (!Number.isFinite(when.getTime()) || when.getTime() > Date.now() + 60000)
    throw new Error('请选择已经发生的服用时间。');
  const totals = new Map<string, number>();
  for (const item of items) {
    if (!(item.amount > 0) || !Number.isFinite(item.amount)) throw new Error('用量必须大于 0。');
    totals.set(item.medicineId, round((totals.get(item.medicineId) ?? 0) + item.amount));
  }
  if (!totals.size) throw new Error('请先选择药品。');
  const movements = [...totals].map(([medicineId, amount]): Movement => {
    const med = data.medicines.find((m) => m.id === medicineId && !m.archived);
    if (!med) throw new Error('药品已归档，请检查方案。');
    if (balance(data, medicineId) < amount)
      throw new Error(`${med.name} 库存不足，请先补货或盘点。`);
    return {
      id: id(),
      medicineId,
      medicineName: med.name,
      unit: med.unit,
      kind: 'dose',
      amount: -amount,
      at: when.toISOString(),
      note,
      scheduleKey,
    };
  });
  return { ...data, movements: [...data.movements, ...movements] };
}

export function undoDose(data: Data, movementId: string): Data {
  const movement = data.movements.find((m) => m.id === movementId);
  if (!movement || movement.kind !== 'dose' || reversed(data, movementId))
    throw new Error('这条记录已经撤销。');
  const group = movement.scheduleKey
    ? data.movements.filter(
        (m) => m.kind === 'dose' && m.scheduleKey === movement.scheduleKey && !reversed(data, m.id),
      )
    : [movement];
  return {
    ...data,
    movements: [
      ...data.movements,
      ...group.map((m): Movement => ({
        id: id(),
        medicineId: m.medicineId,
        medicineName: m.medicineName,
        unit: m.unit,
        kind: 'undo',
        amount: -m.amount,
        at: new Date().toISOString(),
        note: '撤销服用，恢复库存',
        undoOf: m.id,
      })),
    ],
  };
}

export function stockMovement(
  med: Medicine,
  kind: 'initial' | 'restock' | 'adjust',
  amount: number,
  note: string,
): Movement {
  return {
    id: id(),
    medicineId: med.id,
    medicineName: med.name,
    unit: med.unit,
    kind,
    amount: round(amount),
    at: new Date().toISOString(),
    note,
  };
}

export function dailyUsage(data: Data, medicineId: string) {
  const today = dayKey();
  const total = Array.from({ length: 28 }, (_, i) => occurrences(data, addDays(today, i)))
    .flat()
    .flatMap((o) => o.plan.items)
    .filter((i) => i.medicineId === medicineId)
    .reduce((sum, i) => sum + i.amount, 0);
  return total / 28;
}
export function lastDose(data: Data, medicineId: string) {
  return data.movements
    .filter((m) => m.medicineId === medicineId && m.kind === 'dose' && !reversed(data, m.id))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
}
