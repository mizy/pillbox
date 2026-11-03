import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activeOn,
  balance,
  completed,
  emptyData,
  occurrences,
  stockMovement,
  takeDose,
  undoDose,
  type Data,
  type Medicine,
  type Plan,
} from './domain.ts';
import { parseData, saveData } from './storage.ts';
import { calendar } from './reminders.ts';

function fixture(): Data {
  const data = emptyData();
  const pill: Medicine = {
    id: 'pill',
    name: '示例药片',
    kind: 'oral',
    specification: '',
    unit: '片',
    packSize: 0,
    expiresOn: '',
    lowStock: 5,
    archived: false,
  };
  const pen: Medicine = {
    ...pill,
    id: 'pen',
    name: '示例注射笔',
    kind: 'injection',
    unit: 'U',
    packSize: 60,
  };
  data.medicines = [pill, pen];
  data.movements = [stockMovement(pill, 'initial', 30, ''), stockMovement(pen, 'initial', 180, '')];
  data.plans = [
    {
      id: 'plan',
      name: '示例组合方案',
      items: [
        { medicineId: 'pill', amount: 0.5 },
        { medicineId: 'pen', amount: 2 },
      ],
      times: ['08:00', '20:00'],
      frequency: 'daily',
      weekdays: [1],
      intervalDays: 2,
      startOn: '2026-11-01',
      endOn: '',
      paused: false,
    },
  ];
  return data;
}

test('a scheduled combination deducts both stocks once and undo restores the whole group', () => {
  const data = fixture();
  const at = new Date(Date.now() - 60000).toISOString();
  const key = 'plan:2026-11-03:08:00';
  const taken = takeDose(data, data.plans[0].items, at, '组合记录', key);
  assert.equal(balance(taken, 'pill'), 29.5);
  assert.equal(balance(taken, 'pen'), 178);
  assert.equal(completed(taken, key), true);
  assert.throws(() => takeDose(taken, data.plans[0].items, at, '', key), /已经记录/);
  const movement = taken.movements.find((m) => m.scheduleKey === key)!;
  const undone = undoDose(taken, movement.id);
  assert.equal(balance(undone, 'pill'), 30);
  assert.equal(balance(undone, 'pen'), 180);
  assert.equal(completed(undone, key), false);
  assert.throws(() => undoDose(undone, movement.id), /已经撤销/);
  const retaken = takeDose(undone, data.plans[0].items, at, '', key);
  assert.equal(balance(retaken, 'pill'), 29.5);
  assert.equal(balance(undoDose(retaken, retaken.movements.at(-1)!.id), 'pen'), 180);
});

test('insufficient combination stock is atomic; invalid quantities and future dates cannot be recorded', () => {
  const data = fixture();
  const before = JSON.stringify(data);
  const at = new Date().toISOString();
  assert.throws(
    () =>
      takeDose(
        data,
        [
          { medicineId: 'pill', amount: 1 },
          { medicineId: 'pen', amount: 181 },
        ],
        at,
        '',
      ),
    /库存不足/,
  );
  assert.equal(JSON.stringify(data), before);
  for (const amount of [0, -1, NaN, Infinity])
    assert.throws(() => takeDose(data, [{ medicineId: 'pill', amount }], at, ''));
  assert.throws(() => takeDose(data, [], at, ''));
  assert.throws(() => takeDose(data, data.plans[0].items, 'invalid', ''));
  assert.throws(
    () => takeDose(data, data.plans[0].items, new Date(Date.now() + 120000).toISOString(), ''),
    /已经发生/,
  );
});

test('restock, inventory adjustment and historical snapshots survive renamed medications', () => {
  let data = fixture();
  data.movements.push(stockMovement(data.medicines[0], 'restock', 10, '补货'));
  data.movements.push(stockMovement(data.medicines[0], 'adjust', -5, '盘点'));
  data = takeDose(data, [{ medicineId: 'pill', amount: 0.5 }], new Date().toISOString(), '半片');
  data.medicines[0].name = '新名称';
  assert.equal(balance(data, 'pill'), 34.5);
  assert.equal(data.movements.at(-1)!.medicineName, '示例药片');
});

test('weekly, interval, paused, start/end dates and as-needed plans follow their own schedules', () => {
  const plan = fixture().plans[0];
  const weekly: Plan = {
    ...plan,
    frequency: 'weekly',
    weekdays: [2],
    startOn: '2026-11-03',
    endOn: '2026-11-10',
  };
  assert.equal(activeOn(weekly, '2026-11-03'), true);
  assert.equal(activeOn(weekly, '2026-11-04'), false);
  assert.equal(activeOn(weekly, '2026-11-17'), false);
  assert.equal(activeOn({ ...plan, frequency: 'interval' }, '2026-11-03'), true);
  assert.equal(activeOn({ ...plan, frequency: 'interval' }, '2026-11-04'), false);
  assert.equal(activeOn({ ...plan, paused: true }, '2026-11-03'), false);
  assert.equal(activeOn({ ...plan, frequency: 'asNeeded' }, '2026-11-03'), false);
  assert.equal(activeOn(plan, '2026-10-31'), false);
  assert.equal(occurrences(fixture(), '2026-11-03').length, 2);
});

test('backup roundtrip preserves the ledger and rejects corrupt, unknown and inconsistent data', () => {
  const data = fixture();
  assert.deepEqual(parseData(JSON.stringify(data)), data);
  assert.throws(() => parseData('not json'));
  assert.throws(() => parseData('{"version":2}'));
  const bad = structuredClone(data);
  bad.movements.push({ ...bad.movements[0], id: 'bad', amount: -999, kind: 'dose' });
  assert.throws(() => parseData(JSON.stringify(bad)), /负库存/);
  const unknown = structuredClone(data);
  unknown.plans[0].items[0].medicineId = 'unknown';
  assert.throws(() => parseData(JSON.stringify(unknown)));
  const duplicate = structuredClone(data);
  duplicate.medicines.push(duplicate.medicines[0]);
  assert.throws(() => parseData(JSON.stringify(duplicate)), /重复/);
});

test('failed localStorage writes surface an error instead of reporting success', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      setItem() {
        throw new Error('QuotaExceededError');
      },
    },
  });
  try {
    assert.throws(() => saveData(fixture()), /保存失败/);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('calendar includes alarms, stable UIDs, UTC times, CRLF and valid UTF-8 line folding', () => {
  const data = fixture();
  data.plans[0].name = '长名称与标点，分号;换行\n' + '示例方案'.repeat(20);
  const result = calendar(data, '2099-11-03', 7);
  assert.equal(result.count, 14);
  assert.equal((result.contents.match(/BEGIN:VALARM/g) ?? []).length, 14);
  assert.match(result.contents, /TRIGGER:PT0M/);
  assert.match(result.contents, /DTSTART:\d{8}T\d{6}Z/);
  assert.match(result.contents, /UID:plan:2099-11-03:08:00@pillbox/);
  for (const line of result.contents.split('\r\n'))
    assert.ok(new TextEncoder().encode(line).length <= 75);
  const unfolded = result.contents.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('分号\\;换行\\n'));
  assert.equal(calendar(data, '2020-01-01', 1).count, 0);
});
