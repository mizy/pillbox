import { useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Download,
  HardDrive,
  Share,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import { dayKey, type Data } from './domain.ts';
import { calendar, notify } from './reminders.ts';
import { download, parseData, STORAGE_KEY } from './storage.ts';
import type { Change } from './App.tsx';

export default function Settings({
  data,
  change,
  restore,
  message,
}: {
  data: Data;
  change: Change;
  restore: (data: Data) => boolean;
  message: (text: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [days, setDays] = useState(30);
  const [calendarFile, setCalendarFile] = useState<File>();
  const [pendingImport, setPendingImport] = useState<Data>();
  async function enableSystemNotifications() {
    if (!('Notification' in window)) {
      message('应用内提醒已开启。系统通知需添加到主屏幕并授权，锁屏提醒请使用下方日历。');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        message('应用内提醒已开启。系统通知未授权，锁屏提醒可使用下方日历。');
        return;
      }
      await notify('小药仓提醒已开启', '应用打开时，到点会提醒你记录用药。');
    } catch {
      message('应用内提醒已开启，系统通知未能发送。锁屏提醒请使用系统日历。');
    }
  }
  function exportCalendar() {
    const result = calendar(data, dayKey(), days);
    if (!result.count) {
      message('这段时间没有未来的固定用药安排，请先设置方案。');
      return;
    }
    const file = new File([result.contents], '小药仓提醒.ics', {
      type: 'text/calendar;charset=utf-8',
    });
    setCalendarFile(file);
    download(result.contents, file.name, file.type);
    message(`已导出 ${result.count} 次提醒，请导入系统日历并检查提醒时间。`);
  }
  async function shareCalendar() {
    if (!calendarFile) return;
    try {
      if (navigator.canShare?.({ files: [calendarFile] }))
        await navigator.share({ files: [calendarFile], title: '小药仓日历提醒' });
      else message('此浏览器不支持分享文件。可下载后作为邮件附件，用 Apple 邮件打开导入。');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError'))
        message('分享未完成，可使用已下载的日历文件。');
    }
  }
  async function importFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw new Error('备份文件超过 5 MB，请检查文件。');
      const next = parseData(await file.text());
      setPendingImport(next);
    } catch (error) {
      message(error instanceof Error ? error.message : '无法读取这个文件。');
    }
    if (fileInput.current) fileInput.current.value = '';
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">A LITTLE PEACE OF MIND</p>
          <h2>提醒与设置</h2>
          <p>把提醒安排好，把自己的记录保管好。</p>
        </div>
      </div>
      <section className="settings-card">
        <div className="settings-title">
          <span className="med-icon">
            <Bell />
          </span>
          <div>
            <h3>应用内到点提醒</h3>
            <p>应用在前台时检查用药安排，返回应用也会显示待确认事项。</p>
          </div>
          <span className={`badge ${data.settings.reminders ? 'green' : ''}`}>
            {data.settings.reminders ? '已开启' : '未开启'}
          </span>
        </div>
        <div className="calendar-actions">
          <button
            className="button outline"
            onClick={() =>
              change(
                (d) => ({ ...d, settings: { reminders: !d.settings.reminders } }),
                data.settings.reminders ? '已关闭到点提醒' : '应用内到点提醒已开启',
              )
            }
          >
            {data.settings.reminders ? '关闭到点提醒' : '开启到点提醒'}
          </button>
          {data.settings.reminders && (
            <button className="text-button" onClick={enableSystemNotifications}>
              允许系统通知
            </button>
          )}
        </div>
        <p className="field-help">
          关闭应用或锁屏后，纯本地 PWA 无法保证定时唤醒。需要后台提醒时，请使用下面的系统日历方案。
        </p>
      </section>
      <section className="settings-card">
        <div className="settings-title">
          <span className="med-icon injection">
            <CalendarDays />
          </span>
          <div>
            <h3>iPhone 系统日历提醒</h3>
            <p>把用药时间交给日历，在锁屏时也能收到系统提醒。</p>
          </div>
        </div>
        <div className="calendar-actions">
          <select
            aria-label="导出提醒天数"
            value={days}
            onChange={(e) => {
              setDays(Number(e.target.value));
              setCalendarFile(undefined);
            }}
          >
            <option value={30}>未来 30 天</option>
            <option value={90}>未来 90 天</option>
          </select>
          <button className="button dark" onClick={exportCalendar}>
            <Download size={16} /> 导出提醒日历
          </button>
          {calendarFile && (
            <button className="button outline" onClick={shareCalendar}>
              <Share size={16} /> 分享日历文件
            </button>
          )}
        </div>
        <ol className="instruction-list">
          <li>先在“用药与配药”里设置时间，再导出日历文件。</li>
          <li>
            iPhone 若只显示文件预览，可把文件作为附件发给自己，用 Apple 邮件打开，选择添加到日历。
          </li>
          <li>导入后在日历里检查时间与提醒，并确认系统允许日历通知。</li>
        </ol>
        <p className="field-help">
          导出的是未来 {days}{' '}
          天的日历副本。修改方案后需自行更新日历，避免重复导入；应用内打卡不会取消已导入的日历提醒。日历数据按你的系统日历账户设置保存或同步。
        </p>
      </section>
      <section className="settings-card">
        <div className="settings-title">
          <span className="med-icon">
            <Smartphone />
          </span>
          <div>
            <h3>装到 iPhone 主屏幕</h3>
            <p>用 Safari 打开本站 → 分享 → 添加到主屏幕。首次在线打开后可离线记录。</p>
          </div>
        </div>
        <p className="field-help">
          请在主屏幕应用内检查药仓数据。若与浏览器里的数据不同，可通过下方导出、导入备份迁移。
        </p>
      </section>
      <section className="settings-card">
        <div className="settings-title">
          <span className="med-icon">
            <HardDrive />
          </span>
          <div>
            <h3>本机数据与备份</h3>
            <p>
              {data.medicines.length} 种药品 · {data.plans.length} 个方案 · {data.movements.length}{' '}
              条流水
            </p>
          </div>
        </div>
        <div className="calendar-actions">
          <button
            className="button outline"
            onClick={() =>
              download(
                JSON.stringify(data, null, 2),
                `小药仓备份-${dayKey()}.json`,
                'application/json',
              )
            }
          >
            <Download size={16} /> 导出备份
          </button>
          <button className="button outline" onClick={() => fileInput.current?.click()}>
            <Upload size={16} /> 导入备份
          </button>
          <button
            className="text-button"
            onClick={() =>
              download(
                localStorage.getItem(STORAGE_KEY) ?? '{}',
                `小药仓原始数据-${dayKey()}.json`,
                'application/json',
              )
            }
          >
            导出原始数据
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => void importFile(e.target.files?.[0])}
          />
        </div>
        <p className="field-help">
          清除网站数据、换设备或更换浏览器可能让本机记录不可用。请定期导出备份。读取或保存失败时，应用会明确提示。
        </p>
      </section>
      <div className="privacy-note">
        <ShieldCheck size={20} />
        <p>
          药品和用药记录保存在本机
          localStorage。应用没有登录、云端数据库或统计追踪；只有你主动导出的文件会离开应用。
        </p>
      </div>
      <p className="version-label">小药仓 · v1.0.0 · 每一份，都记得</p>
      {pendingImport && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label="恢复备份">
            <h2>恢复这份备份？</h2>
            <p className="muted">
              包含 {pendingImport.medicines.length} 种药品、{pendingImport.movements.length}{' '}
              条流水，将替换本机数据。建议先导出当前备份。
            </p>
            <div className="form-actions">
              <button className="button outline" onClick={() => setPendingImport(undefined)}>
                取消
              </button>
              <button
                className="button dark"
                onClick={() => {
                  if (restore(pendingImport)) setPendingImport(undefined);
                }}
              >
                确认恢复
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
