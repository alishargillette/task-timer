"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

type TaskEntry = {
  id: string;
  name: string;
  startedAtISO: string;
  endedAtISO: string;
  durationSec: number;
};

type DayRecord = {
  dateISO: string; // YYYY-MM-DD
  entries: TaskEntry[];
};

const STORAGE_KEY = "taskTimer.days.v1";

function pad2(n: number) {
  return n.toString().padStart(2, "0");
}

function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatDuration(totalSec: number) {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${pad2(m)}:${pad2(sec)}`;
  return `${m}:${pad2(sec)}`;
}

function loadAllDays(): Record<string, DayRecord> {
  if (typeof window === "undefined") return {};
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, DayRecord>;
    return parsed ?? {};
  } catch {
    return {};
  }
}

function saveAllDays(days: Record<string, DayRecord>) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(days));
}

function ensureDay(days: Record<string, DayRecord>, dateISO: string): DayRecord {
  if (!days[dateISO]) {
    days[dateISO] = { dateISO, entries: [] };
  }
  return days[dateISO];
}

function uid() {
  // good enough for a local-only app
  return Math.random().toString(16).slice(2) + "-" + Date.now().toString(16);
}

export default function Page() {
  // UI state
  const [activeTaskName, setActiveTaskName] = useState("");
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  // data state
  const [selectedDate, setSelectedDate] = useState<string>(todayISO());
  const [days, setDays] = useState<Record<string, DayRecord>>({});

  const tickRef = useRef<number | null>(null);

  // load stored data once
  useEffect(() => {
    setDays(loadAllDays());
  }, []);

  // persist when days changes
  useEffect(() => {
    if (typeof window === "undefined") return;
    saveAllDays(days);
  }, [days]);

  // timer ticking
  useEffect(() => {
    if (!running || !startedAt) return;

    const update = () => {
      const now = new Date();
      const diff = (now.getTime() - startedAt.getTime()) / 1000;
      setElapsedSec(Math.floor(diff));
    };

    update();
    tickRef.current = window.setInterval(update, 250);

    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      tickRef.current = null;
    };
  }, [running, startedAt]);

  const dayRecord = useMemo(() => {
    return days[selectedDate] ?? { dateISO: selectedDate, entries: [] };
  }, [days, selectedDate]);

  const totalTodaySec = useMemo(() => {
    return dayRecord.entries.reduce((sum, e) => sum + e.durationSec, 0);
  }, [dayRecord.entries]);

  function start() {
    const name = activeTaskName.trim();
    if (!name) return;

    setRunning(true);
    setStartedAt(new Date());
    setElapsedSec(0);
  }

 function stopAndSave() {
  if (!running || !startedAt) return;

  const ended = new Date();
  const duration = Math.max(0, Math.floor((ended.getTime() - startedAt.getTime()) / 1000));
  const name = activeTaskName.trim();
  const finalName = name || "(unnamed task)";

  const entry: TaskEntry = {
    id: uid(),
    name: finalName,
    startedAtISO: startedAt.toISOString(),
    endedAtISO: ended.toISOString(),
    durationSec: duration,
  };

  setDays((prev) => {
    const existing = prev[selectedDate]?.entries ?? [];
    return {
      ...prev,
      [selectedDate]: {
        dateISO: selectedDate,
        entries: [entry, ...existing],
      },
    };
  });

  setRunning(false);
  setStartedAt(null);
  setElapsedSec(0);
  setActiveTaskName("");
}

function deleteEntry(id: string) {
  setDays((prev) => {
    const existing = prev[selectedDate]?.entries ?? [];
    const nextEntries = existing.filter((e) => e.id !== id);
    // If no entries left, remove the day key
    if (nextEntries.length === 0) {
      const { [selectedDate]: _removed, ...rest } = prev;
      return rest;
    }
    return {
      ...prev,
      [selectedDate]: {
        dateISO: selectedDate,
        entries: nextEntries,
      },
    };
  });
}


  function clearSelectedDay() {
    setDays((prev) => {
      const next = { ...prev };
      delete next[selectedDate];
      return next;
    });
  }

  function exportJSON() {
    const blob = new Blob([JSON.stringify(days, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "task-timer-export.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJSON(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}")) as Record<string, DayRecord>;
        if (!parsed || typeof parsed !== "object") return;
        setDays(parsed);
      } catch {
        // ignore invalid file
      }
    };
    reader.readAsText(file);
  }

  return (
    <main style={{ maxWidth: 840, margin: "40px auto", padding: "0 16px", fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif" }}>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>Task Timer</h1>
      <p style={{ color: "#555", marginTop: 0 }}>
        Local-only. No logins. Data stays in this browser.
      </p>

      <section style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", padding: 16, border: "1px solid #ddd", borderRadius: 12 }}>
        <div style={{ flex: "1 1 320px" }}>
          <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 6 }}>Task name</label>
          <input
            value={activeTaskName}
            onChange={(e) => setActiveTaskName(e.target.value)}
            placeholder="e.g., Client follow-ups"
            disabled={running}
            style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: "1px solid #ccc", fontSize: 14 }}
          />
        </div>

        <div>
          <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 6 }}>Date</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            disabled={running}
            style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #ccc", fontSize: 14 }}
          />
        </div>

        <div style={{ minWidth: 140 }}>
          <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 6 }}>Stopwatch</label>
          <div style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #ccc", fontSize: 18, fontVariantNumeric: "tabular-nums", textAlign: "center" }}>
            {formatDuration(elapsedSec)}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          {!running ? (
            <button
              onClick={start}
              disabled={!activeTaskName.trim()}
              style={{ padding: "10px 14px", borderRadius: 10, border: "1px solid #111", background: "#111", color: "#fff", cursor: "pointer" }}
              title={!activeTaskName.trim() ? "Enter a task name first" : "Start timer"}
            >
              Start
            </button>
          ) : (
            <button
              onClick={stopAndSave}
              style={{ padding: "10px 14px", borderRadius: 10, border: "1px solid #b00020", background: "#b00020", color: "#fff", cursor: "pointer" }}
            >
              Stop + Save
            </button>
          )}

          <button
            onClick={exportJSON}
            style={{ padding: "10px 14px", borderRadius: 10, border: "1px solid #ccc", background: "#fff", cursor: "pointer" }}
          >
            Export
          </button>

          <label
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid #ccc",
              background: "#fff",
              cursor: "pointer",
              display: "inline-block",
            }}
          >
            Import
            <input
              type="file"
              accept="application/json"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importJSON(f);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      </section>

      <section style={{ marginTop: 18, padding: 16, border: "1px solid #ddd", borderRadius: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>
            {selectedDate === todayISO() ? "Today" : selectedDate} — Total: {formatDuration(totalTodaySec)}
          </h2>

          <button
            onClick={clearSelectedDay}
            disabled={dayRecord.entries.length === 0 || running}
            style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid #ccc", background: "#fff", cursor: "pointer" }}
            title={running ? "Stop timer before clearing" : "Clear this day"}
          >
            Clear day
          </button>
        </div>

        {dayRecord.entries.length === 0 ? (
          <p style={{ color: "#666" }}>No tasks saved for this day.</p>
        ) : (
          <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
            {dayRecord.entries.map((e) => (
              <div key={e.id} style={{ padding: 12, borderRadius: 12, border: "1px solid #e2e2e2", display: "flex", gap: 12, alignItems: "center" }}>
                <div style={{ flex: "1 1 auto" }}>
                  <div style={{ fontWeight: 600 }}>{e.name}</div>
                  <div style={{ color: "#666", fontSize: 12 }}>
                    {new Date(e.startedAtISO).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}{" "}
                    →{" "}
                    {new Date(e.endedAtISO).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>

                <div style={{ fontVariantNumeric: "tabular-nums", minWidth: 90, textAlign: "right" }}>
                  {formatDuration(e.durationSec)}
                </div>

                <button
                  onClick={() => deleteEntry(e.id)}
                  disabled={running}
                  style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid #ccc", background: "#fff", cursor: "pointer" }}
                  title={running ? "Stop timer before deleting" : "Delete"}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section style={{ marginTop: 18, padding: 16, border: "1px solid #ddd", borderRadius: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>History</h2>
        <p style={{ color: "#666", marginTop: 8, marginBottom: 0 }}>
          Days stored: {Object.keys(days).length}. (All local to this browser.)
        </p>
        <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {Object.keys(days)
            .sort((a, b) => (a < b ? 1 : -1))
            .slice(0, 14)
            .map((d) => (
              <button
                key={d}
                onClick={() => setSelectedDate(d)}
                disabled={running}
                style={{
                  padding: "8px 10px",
                  borderRadius: 999,
                  border: "1px solid #ccc",
                  background: d === selectedDate ? "#111" : "#fff",
                  color: d === selectedDate ? "#fff" : "#111",
                  cursor: "pointer",
                }}
              >
                {d}
              </button>
            ))}
        </div>
      </section>
    </main>
  );
}
