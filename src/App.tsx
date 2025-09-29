import React, { useEffect, useRef, useState } from "react";

// === ЛИНЕЙНЫЙ ТАЙМЕР (фикс замыкания индекса):
// Разминка → (Интервал → Отдых) × N → Готово
// Исправлено: таймер теперь использует refs для индекса и расписания,
// чтобы избежать «залипания» на одном шаге из‑за устаревшего замыкания.

const fmt = (s: number) => {
  const m = Math.floor(s / 60).toString().padStart(2, "0");
  const ss = Math.floor(s % 60).toString().padStart(2, "0");
  return `${m}:${ss}`;
};

type Step = { label: string; secs: number };

export default function App() {
  // Пользовательские настройки
  const [warmup, setWarmup] = useState(60);   // сек
  const [interval, setIntervalDur] = useState(40); // сек
  const [rest, setRest] = useState(80);       // сек
  const [cycles, setCycles] = useState(5);    // шт

  // Воспроизведение
  const [schedule, setSchedule] = useState<Step[]>([]);
  const [idx, setIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);

  // --- Refs для устранения замыканий ---
  const idxRef = useRef(0);
  const scheduleRef = useRef<Step[]>([]);
  const runningRef = useRef(false);
  const intervalRef = useRef<number | null>(null);

  // Построение расписания
  const buildSchedule = (wu: number, it: number, re: number, c: number): Step[] => {
    const steps: Step[] = [];
    if (wu > 0) steps.push({ label: "Разминка", secs: wu });
    for (let i = 1; i <= Math.max(1, c); i++) {
      if (it > 0) steps.push({ label: `Интервал ${i}/${Math.max(1, c)}`, secs: it });
      if (re > 0) steps.push({ label: `Отдых ${i}/${Math.max(1, c)}`, secs: re });
    }
    return steps.length ? steps : [{ label: "Разминка", secs: 1 }];
  };

  // Инициализация/обновление плана, пока не запущено
  useEffect(() => {
    if (!runningRef.current) {
      const s = buildSchedule(warmup, interval, rest, cycles);
      setSchedule(s);
      scheduleRef.current = s;
      setIdx(0);
      idxRef.current = 0;
      setTimeLeft(s[0]?.secs ?? 0);
      setDone(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warmup, interval, rest, cycles]);

  // Озвучка шага при смене индекса
  useEffect(() => {
    if (!schedule[idx]) return;
    speak(schedule[idx].label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  // Держим ref индекса в актуальном состоянии
  useEffect(() => { idxRef.current = idx; }, [idx]);
  // Держим ref расписания в актуальном состоянии
  useEffect(() => { scheduleRef.current = schedule; }, [schedule]);
  // Держим ref флага запуска
  useEffect(() => { runningRef.current = running; }, [running]);

  const speak = (text: string) => {
    if (!voiceOn) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      const ru = window.speechSynthesis.getVoices().find(v => /ru/i.test(v.lang));
      if (ru) u.voice = ru;
      window.speechSynthesis.speak(u);
    } catch {}
  };

  const tick = () => {
    setTimeLeft(prev => {
      if (!runningRef.current) return prev;
      if (prev > 1) return prev - 1;
      // Время шага истекло → двигаемся к следующему, используя ТЕКУЩИЕ refs
      const nextIndex = idxRef.current + 1;
      const sched = scheduleRef.current;
      if (nextIndex < sched.length) {
        setIdx(nextIndex);
        idxRef.current = nextIndex;
        return sched[nextIndex].secs; // старт времени следующего шага
      } else {
        // Финиш
        stop();
        setDone(true);
        speak("Готово. Отличная работа!");
        return 0;
      }
    });
  };

  const start = () => {
    if (runningRef.current) return;
    const s = buildSchedule(warmup, interval, rest, cycles);
    setSchedule(s); scheduleRef.current = s;
    setIdx(0); idxRef.current = 0;
    setTimeLeft(s[0]?.secs ?? 0);
    setDone(false);

    setRunning(true); runningRef.current = true;
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    intervalRef.current = window.setInterval(tick, 1000) as unknown as number;
    if (s[0]) speak(s[0].label);
  };

  const pause = () => {
    if (!runningRef.current) return;
    setRunning(false); runningRef.current = false;
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    intervalRef.current = null;
  };

  const stop = () => {
    setRunning(false); runningRef.current = false;
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    intervalRef.current = null;
  };

  const reset = () => {
    stop();
    const s = buildSchedule(warmup, interval, rest, cycles);
    setSchedule(s); scheduleRef.current = s;
    setIdx(0); idxRef.current = 0;
    setTimeLeft(s[0]?.secs ?? 0);
    setDone(false);
    try { window.speechSynthesis.cancel(); } catch {}
  };

  const total = schedule.reduce((a, st) => a + st.secs, 0);
  const past = schedule.slice(0, idx).reduce((a, st) => a + st.secs, 0);
  const passed = past + ((schedule[idx]?.secs ?? 0) - timeLeft);
  const progress = total ? Math.round((passed / total) * 100) : 0;

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 p-4 sm:p-6">
      <div className="max-w-xl mx-auto">
        <h1 className="text-2xl font-bold mb-3">Простой интервальный таймер</h1>
        <p className="text-sm opacity-70 mb-4">Разминка → (Интервал → Отдых) × Циклы</p>

        <div className="bg-white rounded-2xl shadow p-4 mb-4 grid grid-cols-2 gap-3 text-sm">
          <label className="flex flex-col">Разминка (сек)
            <input type="number" className="mt-1 border rounded px-2 py-1" value={warmup} onChange={e => setWarmup(Math.max(0, Number(e.target.value)||0))} />
          </label>
          <label className="flex flex-col">Интервал (сек)
            <input type="number" className="mt-1 border rounded px-2 py-1" value={interval} onChange={e => setIntervalDur(Math.max(0, Number(e.target.value)||0))} />
          </label>
          <label className="flex flex-col">Отдых (сек)
            <input type="number" className="mt-1 border rounded px-2 py-1" value={rest} onChange={e => setRest(Math.max(0, Number(e.target.value)||0))} />
          </label>
          <label className="flex flex-col">Циклы (шт)
            <input type="number" className="mt-1 border rounded px-2 py-1" value={cycles} onChange={e => setCycles(Math.max(1, Number(e.target.value)||1))} />
          </label>
          <label className="flex items-center gap-2 col-span-2">
            <input type="checkbox" checked={voiceOn} onChange={e => setVoiceOn(e.target.checked)} /> Голосовые подсказки
          </label>
        </div>

        <div className="bg-white rounded-2xl shadow p-4 mb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-lg font-semibold">{done ? "Готово" : (schedule[idx]?.label || "—")}</div>
            <div className="font-mono text-xl">{fmt(timeLeft)}</div>
          </div>
          <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600" style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-2 text-xs opacity-70">Всего: {fmt(total)} · Прошло: {fmt(passed)}</div>
        </div>

        <div className="flex gap-2">
          {!running ? (
            <button className="flex-1 bg-green-600 text-white rounded-2xl py-3 shadow" onClick={start}>Старт</button>
          ) : (
            <button className="flex-1 bg-yellow-500 text-white rounded-2xl py-3 shadow" onClick={pause}>Пауза</button>
          )}
          <button className="flex-1 bg-gray-200 rounded-2xl py-3 shadow" onClick={reset}>Сброс</button>
        </div>
      </div>
    </div>
  );
}
