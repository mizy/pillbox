import { emptyData, type Data } from './domain.ts';

export const STORAGE_KEY = 'pillbox:data:v1';
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string';
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

// @entry: Validate the exact persisted schema before replacing local data.
export function parseData(raw: string): Data {
  const value: unknown = JSON.parse(raw);
  if (
    !isObject(value) ||
    value.version !== 1 ||
    !Array.isArray(value.medicines) ||
    !Array.isArray(value.plans) ||
    !Array.isArray(value.movements) ||
    !isObject(value.settings) ||
    typeof value.settings.reminders !== 'boolean'
  )
    throw new Error('文件不是支持的小药仓备份。');
  for (const m of value.medicines) {
    if (
      !isObject(m) ||
      !text(m.id) ||
      !text(m.name) ||
      !m.name.trim() ||
      !['oral', 'injection'].includes(String(m.kind)) ||
      !text(m.unit) ||
      !m.unit.trim() ||
      !text(m.specification) ||
      !finite(m.packSize) ||
      m.packSize < 0 ||
      !finite(m.lowStock) ||
      m.lowStock < 0 ||
      !text(m.expiresOn) ||
      (m.expiresOn && !datePattern.test(m.expiresOn)) ||
      typeof m.archived !== 'boolean'
    )
      throw new Error('备份中的药品格式不正确。');
  }
  const medIds = new Set(value.medicines.map((m) => m.id));
  for (const p of value.plans) {
    if (
      !isObject(p) ||
      !text(p.id) ||
      !text(p.name) ||
      !['daily', 'weekly', 'interval', 'asNeeded'].includes(String(p.frequency)) ||
      typeof p.paused !== 'boolean' ||
      !text(p.startOn) ||
      !datePattern.test(p.startOn) ||
      !text(p.endOn) ||
      (p.endOn && (!datePattern.test(p.endOn) || p.endOn < p.startOn)) ||
      !finite(p.intervalDays) ||
      !Number.isInteger(p.intervalDays) ||
      p.intervalDays < 1 ||
      !Array.isArray(p.weekdays) ||
      !p.weekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) ||
      (p.frequency === 'weekly' && !p.weekdays.length) ||
      !Array.isArray(p.times) ||
      !p.times.length ||
      !p.times.every((t) => text(t) && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ||
      !Array.isArray(p.items) ||
      !p.items.length ||
      !p.items.every(
        (i) => isObject(i) && medIds.has(i.medicineId) && finite(i.amount) && i.amount > 0,
      )
    )
      throw new Error('备份中的用药方案格式不正确。');
    if (
      new Set(p.items.map((i) => i.medicineId)).size !== p.items.length ||
      new Set(p.times).size !== p.times.length
    )
      throw new Error('方案中有重复药品或时间。');
  }
  for (const m of value.movements) {
    if (
      !isObject(m) ||
      !text(m.id) ||
      !medIds.has(m.medicineId) ||
      !text(m.medicineName) ||
      !text(m.unit) ||
      !['initial', 'restock', 'adjust', 'dose', 'undo'].includes(String(m.kind)) ||
      !finite(m.amount) ||
      !text(m.at) ||
      !Number.isFinite(Date.parse(m.at)) ||
      !text(m.note) ||
      (m.scheduleKey !== undefined && !text(m.scheduleKey)) ||
      (m.undoOf !== undefined && !text(m.undoOf))
    )
      throw new Error('备份中的库存记录格式不正确。');
    if (
      (m.kind === 'dose' && m.amount >= 0) ||
      (['initial', 'restock', 'undo'].includes(String(m.kind)) && m.amount < 0)
    )
      throw new Error('备份中的数量方向不正确。');
  }
  for (const list of [value.medicines, value.plans, value.movements]) {
    if (new Set(list.map((v) => v.id)).size !== list.length)
      throw new Error('备份中存在重复记录。');
  }
  for (const m of value.movements.filter((m) => m.kind === 'undo')) {
    const original = value.movements.find((o) => o.id === m.undoOf && o.kind === 'dose');
    if (
      !original ||
      original.medicineId !== m.medicineId ||
      original.amount !== -m.amount ||
      value.movements.filter((o) => o.undoOf === m.undoOf).length !== 1
    )
      throw new Error('备份中的撤销记录不匹配。');
  }
  const result = value as Data;
  if (
    result.medicines.some(
      (med) =>
        result.movements.filter((m) => m.medicineId === med.id).reduce((n, m) => n + m.amount, 0) <
        -0.00001,
    )
  )
    throw new Error('备份中存在负库存。');
  return result;
}

export function loadData(): { data: Data; error: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return { data: raw ? parseData(raw) : emptyData(), error: '' };
  } catch {
    return {
      data: emptyData(),
      error: '本机数据无法读取。原数据已保留，请先导出原始数据或导入有效备份，暂不写入。',
    };
  }
}

export function saveData(data: Data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    throw new Error('保存失败：设备空间不足或浏览器禁止存储，本次操作未保存。');
  }
}

export function download(contents: string, filename: string, type: string) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
