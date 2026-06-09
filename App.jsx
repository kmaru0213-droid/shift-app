import React, { useState, useMemo } from "react";

// ========== 定数 ==========
const RANKS = ["A", "B", "C"];
const SHIFT_TYPES = { DAY: "日勤", NIGHT: "夜勤", OFF: "休み" };
const DAYS_OF_WEEK = ["日", "月", "火", "水", "木", "金", "土"];

const COLORS = {
  DAY: { bg: "#E8F4FD", text: "#1A6FA8", border: "#90CAF9" },
  NIGHT: { bg: "#EDE7F6", text: "#512DA8", border: "#B39DDB" },
  OFF: { bg: "#F5F5F5", text: "#9E9E9E", border: "#E0E0E0" },
  RANK_A: "#EF5350",
  RANK_B: "#FB8C00",
  RANK_C: "#43A047",
};

// ========== ユーティリティ ==========
function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}
function getDayOfWeek(year, month, day) {
  return new Date(year, month, day).getDay();
}

// ========== 自動生成ロジック ==========
function autoGenerate(staffList, rules, year, month) {
  const daysInMonth = getDaysInMonth(year, month);
  const schedule = {};
  staffList.forEach((s) => { schedule[s.id] = {}; });

  for (let day = 1; day <= daysInMonth; day++) {
    const dayRule = rules.daily[day] || { dayMin: 0, nightMin: 0, transferMin: 0 };
    const eligibleStaff = staffList.filter((s) => s.rank === "A" || s.rank === "B");
    const allStaff = staffList;

    // 各スタッフの連続夜勤チェック用
    const prevNight = (s) => day > 1 && schedule[s.id][day - 1] === "NIGHT";
    const weekShifts = (s) => {
      let count = 0;
      for (let d = Math.max(1, day - 6); d < day; d++) {
        if (schedule[s.id][d] && schedule[s.id][d] !== "OFF") count++;
      }
      return count;
    };

    // 希望休はOFFで固定
    allStaff.forEach((s) => {
      if (s.requestedOff && s.requestedOff.includes(day)) {
        schedule[s.id][day] = "OFF";
      }
    });

    // 夜勤担当の選定（Bランク以上、連続夜勤なし、週5日以内）
    const nightCandidates = eligibleStaff.filter(
      (s) =>
        !schedule[s.id][day] &&
        !prevNight(s) &&
        weekShifts(s) < (rules.maxDaysPerWeek || 5)
    );
    let nightAssigned = [];
    for (let i = 0; i < Math.min(dayRule.nightMin, nightCandidates.length); i++) {
      nightAssigned.push(nightCandidates[i].id);
      schedule[nightCandidates[i].id][day] = "NIGHT";
    }

    // 日勤担当の選定（Bランク以上）
    const dayCandidates = eligibleStaff.filter(
      (s) =>
        !schedule[s.id][day] &&
        weekShifts(s) < (rules.maxDaysPerWeek || 5)
    );
    let dayAssigned = [];
    for (let i = 0; i < Math.min(dayRule.dayMin, dayCandidates.length); i++) {
      dayAssigned.push(dayCandidates[i].id);
      schedule[dayCandidates[i].id][day] = "DAY";
    }

    // 残りはOFF
    allStaff.forEach((s) => {
      if (!schedule[s.id][day]) schedule[s.id][day] = "OFF";
    });
  }
  return schedule;
}

// ========== メインコンポーネント ==========
export default function ShiftScheduler() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [tab, setTab] = useState("schedule"); // schedule | staff | rules
  const [staffList, setStaffList] = useState([
    { id: 1, name: "田中 花子", rank: "A", hasTransfer: true, requestedOff: [3, 10] },
    { id: 2, name: "鈴木 一郎", rank: "B", hasTransfer: false, requestedOff: [5] },
    { id: 3, name: "佐藤 美咲", rank: "B", hasTransfer: true, requestedOff: [] },
    { id: 4, name: "山田 太郎", rank: "C", hasTransfer: false, requestedOff: [1] },
    { id: 5, name: "中村 さくら", rank: "A", hasTransfer: true, requestedOff: [] },
  ]);
  const [rules, setRules] = useState({
    maxDaysPerWeek: 5,
    daily: {
      1: { dayMin: 2, nightMin: 1, transferMin: 1 },
    },
    defaultDay: { dayMin: 2, nightMin: 1, transferMin: 1 },
  });
  const [schedule, setSchedule] = useState({});
  const [generated, setGenerated] = useState(false);

  // スタッフ追加フォーム
  const [newStaff, setNewStaff] = useState({ name: "", rank: "B", hasTransfer: false });

  // ルール編集
  const [editDay, setEditDay] = useState(1);
  const [editRule, setEditRule] = useState({ dayMin: 2, nightMin: 1, transferMin: 1 });

  const daysInMonth = getDaysInMonth(year, month);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const handleGenerate = () => {
    const merged = { ...rules };
    for (let d = 1; d <= daysInMonth; d++) {
      if (!merged.daily[d]) merged.daily[d] = { ...rules.defaultDay };
    }
    const s = autoGenerate(staffList, merged, year, month);
    setSchedule(s);
    setGenerated(true);
  };

  const toggleShift = (staffId, day) => {
    const cur = schedule[staffId]?.[day] || "OFF";
    const next = cur === "OFF" ? "DAY" : cur === "DAY" ? "NIGHT" : "OFF";
    setSchedule((prev) => ({
      ...prev,
      [staffId]: { ...(prev[staffId] || {}), [day]: next },
    }));
  };

  const addStaff = () => {
    if (!newStaff.name.trim()) return;
    setStaffList((prev) => [...prev, { ...newStaff, id: Date.now(), requestedOff: [] }]);
    setNewStaff({ name: "", rank: "B", hasTransfer: false });
  };

  const removeStaff = (id) => setStaffList((prev) => prev.filter((s) => s.id !== id));

  const updateStaffField = (id, field, value) => {
    setStaffList((prev) => prev.map((s) => s.id === id ? { ...s, [field]: value } : s));
  };

  const toggleRequestedOff = (staffId, day) => {
    setStaffList((prev) => prev.map((s) => {
      if (s.id !== staffId) return s;
      const off = s.requestedOff || [];
      return { ...s, requestedOff: off.includes(day) ? off.filter((d) => d !== day) : [...off, day] };
    }));
  };

  // 集計
  const summary = useMemo(() => {
    if (!generated) return {};
    const result = {};
    days.forEach((day) => {
      const dayRule = rules.daily[day] || rules.defaultDay;
      let dayCount = 0, nightCount = 0, transferCount = 0;
      staffList.forEach((s) => {
        const sh = schedule[s.id]?.[day];
        if (sh === "DAY") { dayCount++; if (s.hasTransfer) transferCount++; }
        if (sh === "NIGHT") { nightCount++; if (s.hasTransfer) transferCount++; }
      });
      result[day] = {
        dayCount, nightCount, transferCount,
        dayOk: dayCount >= dayRule.dayMin,
        nightOk: nightCount >= dayRule.nightMin,
        transferOk: transferCount >= dayRule.transferMin,
      };
    });
    return result;
  }, [schedule, staffList, days, rules, generated]);

  const prevMonth = () => { if (month === 0) { setYear(y => y - 1); setMonth(11); } else setMonth(m => m - 1); setGenerated(false); setSchedule({}); };
  const nextMonth = () => { if (month === 11) { setYear(y => y + 1); setMonth(0); } else setMonth(m => m + 1); setGenerated(false); setSchedule({}); };

  return (
    <div style={{ fontFamily: "'Noto Sans JP', sans-serif", minHeight: "100vh", background: "#F0F4F8", color: "#1A202C" }}>
      {/* ヘッダー */}
      <div style={{ background: "linear-gradient(135deg, #1A237E 0%, #283593 60%, #3949AB 100%)", color: "#fff", padding: "20px 28px 0", boxShadow: "0 4px 20px rgba(26,35,126,0.3)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: 3, opacity: 0.7, textTransform: "uppercase", marginBottom: 4 }}>Shift Management</div>
            <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: 1 }}>勤務表自動作成</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button onClick={prevMonth} style={navBtn}>‹</button>
            <span style={{ fontSize: 18, fontWeight: 700, minWidth: 120, textAlign: "center" }}>{year}年{month + 1}月</span>
            <button onClick={nextMonth} style={navBtn}>›</button>
          </div>
        </div>
        <div style={{ display: "flex", gap: 2 }}>
          {[["schedule", "📅 勤務表"], ["staff", "👥 スタッフ"], ["rules", "⚙️ ルール設定"]].map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)} style={{
              ...tabBtn,
              background: tab === key ? "#fff" : "transparent",
              color: tab === key ? "#1A237E" : "rgba(255,255,255,0.75)",
              fontWeight: tab === key ? 800 : 500,
              borderBottom: tab === key ? "3px solid #fff" : "3px solid transparent",
            }}>{label}</button>
          ))}
        </div>
      </div>

      <div style={{ padding: "24px 16px", maxWidth: 1200, margin: "0 auto" }}>

        {/* ===== 勤務表タブ ===== */}
        {tab === "schedule" && (
          <div>
            <div style={{ display: "flex", gap: 12, marginBottom: 20, alignItems: "center", flexWrap: "wrap" }}>
              <button onClick={handleGenerate} style={primaryBtn}>
                ✨ シフト自動生成
              </button>
              {generated && <span style={{ fontSize: 13, color: "#43A047", fontWeight: 600 }}>✓ 生成完了 — セルをクリックで手動変更できます</span>}
              <div style={{ marginLeft: "auto", display: "flex", gap: 12 }}>
                {[["DAY", "日勤"], ["NIGHT", "夜勤"], ["OFF", "休み"]].map(([k, label]) => (
                  <span key={k} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12 }}>
                    <span style={{ width: 14, height: 14, borderRadius: 3, background: COLORS[k].bg, border: `2px solid ${COLORS[k].border}`, display: "inline-block" }} />
                    {label}
                  </span>
                ))}
              </div>
            </div>

            {/* カレンダーテーブル */}
            <div style={{ overflowX: "auto", borderRadius: 12, boxShadow: "0 2px 20px rgba(0,0,0,0.08)", background: "#fff" }}>
              <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 900 }}>
                <thead>
                  <tr style={{ background: "#1A237E" }}>
                    <th style={{ ...thStyle, minWidth: 130, textAlign: "left", paddingLeft: 16 }}>スタッフ</th>
                    {days.map((d) => {
                      const dow = getDayOfWeek(year, month, d);
                      const isSun = dow === 0, isSat = dow === 6;
                      return (
                        <th key={d} style={{ ...thStyle, minWidth: 44, color: isSun ? "#FF8A80" : isSat ? "#80D8FF" : "#fff", fontSize: 11 }}>
                          <div style={{ fontWeight: 800 }}>{d}</div>
                          <div style={{ fontWeight: 400, opacity: 0.8 }}>{DAYS_OF_WEEK[dow]}</div>
                        </th>
                      );
                    })}
                    <th style={{ ...thStyle, minWidth: 60, fontSize: 11 }}>日勤<br/>合計</th>
                    <th style={{ ...thStyle, minWidth: 60, fontSize: 11 }}>夜勤<br/>合計</th>
                  </tr>
                </thead>
                <tbody>
                  {staffList.map((s, si) => {
                    const dayTotal = days.filter((d) => schedule[s.id]?.[d] === "DAY").length;
                    const nightTotal = days.filter((d) => schedule[s.id]?.[d] === "NIGHT").length;
                    return (
                      <tr key={s.id} style={{ background: si % 2 === 0 ? "#FAFAFA" : "#fff" }}>
                        <td style={{ padding: "8px 16px", borderBottom: "1px solid #EEE", whiteSpace: "nowrap" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ background: COLORS[`RANK_${s.rank}`], color: "#fff", borderRadius: "50%", width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{s.rank}</span>
                            <span style={{ fontSize: 13, fontWeight: 600 }}>{s.name}</span>
                            {s.hasTransfer && <span style={{ fontSize: 10, background: "#E3F2FD", color: "#1565C0", borderRadius: 4, padding: "1px 5px", fontWeight: 700 }}>送迎</span>}
                          </div>
                        </td>
                        {days.map((d) => {
                          const sh = schedule[s.id]?.[d] || "OFF";
                          const isReqOff = (s.requestedOff || []).includes(d);
                          const c = COLORS[sh];
                          return (
                            <td key={d} onClick={() => generated && toggleShift(s.id, d)} style={{
                              padding: "4px 2px", borderBottom: "1px solid #EEE", textAlign: "center",
                              cursor: generated ? "pointer" : "default",
                            }}>
                              <div style={{
                                background: c.bg, color: c.text, borderRadius: 5,
                                border: `1px solid ${c.border}`, fontSize: 10, fontWeight: 700,
                                padding: "3px 0", minWidth: 36,
                                outline: isReqOff ? "2px solid #FF7043" : "none",
                                transition: "all 0.15s",
                              }}>
                                {sh === "DAY" ? "日" : sh === "NIGHT" ? "夜" : "－"}
                              </div>
                            </td>
                          );
                        })}
                        <td style={{ textAlign: "center", fontSize: 13, fontWeight: 700, color: "#1A6FA8", borderBottom: "1px solid #EEE" }}>{dayTotal}</td>
                        <td style={{ textAlign: "center", fontSize: 13, fontWeight: 700, color: "#512DA8", borderBottom: "1px solid #EEE" }}>{nightTotal}</td>
                      </tr>
                    );
                  })}
                  {/* 集計行 */}
                  {generated && (
                    <>
                      <tr style={{ background: "#E8EAF6", fontWeight: 700 }}>
                        <td style={{ padding: "6px 16px", fontSize: 12, color: "#1A237E" }}>日勤人数</td>
                        {days.map((d) => (
                          <td key={d} style={{ textAlign: "center", fontSize: 11, color: summary[d]?.dayOk ? "#2E7D32" : "#C62828" }}>
                            {summary[d]?.dayCount ?? 0}
                          </td>
                        ))}
                        <td /><td />
                      </tr>
                      <tr style={{ background: "#EDE7F6", fontWeight: 700 }}>
                        <td style={{ padding: "6px 16px", fontSize: 12, color: "#512DA8" }}>夜勤人数</td>
                        {days.map((d) => (
                          <td key={d} style={{ textAlign: "center", fontSize: 11, color: summary[d]?.nightOk ? "#2E7D32" : "#C62828" }}>
                            {summary[d]?.nightCount ?? 0}
                          </td>
                        ))}
                        <td /><td />
                      </tr>
                      <tr style={{ background: "#E3F2FD", fontWeight: 700 }}>
                        <td style={{ padding: "6px 16px", fontSize: 12, color: "#1565C0" }}>送迎人数</td>
                        {days.map((d) => (
                          <td key={d} style={{ textAlign: "center", fontSize: 11, color: summary[d]?.transferOk ? "#2E7D32" : "#C62828" }}>
                            {summary[d]?.transferCount ?? 0}
                          </td>
                        ))}
                        <td /><td />
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
            {generated && (
              <div style={{ marginTop: 12, fontSize: 12, color: "#757575" }}>
                🔴 赤枠 = 希望休　｜　赤数字 = 最低人数未達　｜　緑数字 = 充足
              </div>
            )}
          </div>
        )}

        {/* ===== スタッフタブ ===== */}
        {tab === "staff" && (
          <div>
            <div style={card}>
              <div style={cardTitle}>スタッフ登録</div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
                <div>
                  <label style={labelStyle}>氏名</label>
                  <input value={newStaff.name} onChange={(e) => setNewStaff((p) => ({ ...p, name: e.target.value }))}
                    placeholder="例：山田 太郎" style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>ランク</label>
                  <select value={newStaff.rank} onChange={(e) => setNewStaff((p) => ({ ...p, rank: e.target.value }))} style={inputStyle}>
                    {RANKS.map((r) => <option key={r} value={r}>{r}ランク</option>)}
                  </select>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input type="checkbox" id="newTransfer" checked={newStaff.hasTransfer} onChange={(e) => setNewStaff((p) => ({ ...p, hasTransfer: e.target.checked }))} />
                  <label htmlFor="newTransfer" style={{ fontSize: 13, fontWeight: 600 }}>送迎能力あり</label>
                </div>
                <button onClick={addStaff} style={primaryBtn}>＋ 追加</button>
              </div>
            </div>

            <div style={card}>
              <div style={cardTitle}>スタッフ一覧</div>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#F5F7FF" }}>
                    {["ランク", "氏名", "送迎", `希望休（${month + 1}月）`, "操作"].map((h) => (
                      <th key={h} style={{ padding: "10px 12px", textAlign: "left", fontSize: 12, fontWeight: 700, color: "#1A237E", borderBottom: "2px solid #C5CAE9" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {staffList.map((s, i) => (
                    <tr key={s.id} style={{ background: i % 2 === 0 ? "#fff" : "#F8F9FF" }}>
                      <td style={tdStyle}>
                        <select value={s.rank} onChange={(e) => updateStaffField(s.id, "rank", e.target.value)} style={{ ...inputStyle, padding: "4px 8px", width: 80 }}>
                          {RANKS.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                      </td>
                      <td style={tdStyle}>
                        <input value={s.name} onChange={(e) => updateStaffField(s.id, "name", e.target.value)} style={{ ...inputStyle, padding: "4px 8px", width: 140 }} />
                      </td>
                      <td style={tdStyle}>
                        <input type="checkbox" checked={s.hasTransfer} onChange={(e) => updateStaffField(s.id, "hasTransfer", e.target.checked)} />
                      </td>
                      <td style={tdStyle}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          {days.map((d) => (
                            <button key={d} onClick={() => toggleRequestedOff(s.id, d)} style={{
                              width: 26, height: 26, borderRadius: 4, border: "1px solid",
                              fontSize: 10, fontWeight: 700, cursor: "pointer",
                              background: (s.requestedOff || []).includes(d) ? "#FF7043" : "#F5F5F5",
                              color: (s.requestedOff || []).includes(d) ? "#fff" : "#9E9E9E",
                              borderColor: (s.requestedOff || []).includes(d) ? "#FF7043" : "#E0E0E0",
                            }}>{d}</button>
                          ))}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        <button onClick={() => removeStaff(s.id)} style={{ ...dangerBtn }}>削除</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===== ルール設定タブ ===== */}
        {tab === "rules" && (
          <div style={{ display: "grid", gap: 20 }}>
            <div style={card}>
              <div style={cardTitle}>週の最大勤務日数</div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <input type="number" min={1} max={7} value={rules.maxDaysPerWeek}
                  onChange={(e) => setRules((p) => ({ ...p, maxDaysPerWeek: Number(e.target.value) }))}
                  style={{ ...inputStyle, width: 80 }} />
                <span style={{ fontSize: 14 }}>日 / 週（スタッフ1人あたり）</span>
              </div>
            </div>

            <div style={card}>
              <div style={cardTitle}>デフォルト必要人数（全日共通）</div>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                {[["dayMin", "日勤最低人数（Bランク以上）"], ["nightMin", "夜勤最低人数（Bランク以上）"], ["transferMin", "送迎スタッフ最低人数"]].map(([key, label]) => (
                  <div key={key}>
                    <label style={labelStyle}>{label}</label>
                    <input type="number" min={0} max={20} value={rules.defaultDay[key]}
                      onChange={(e) => setRules((p) => ({ ...p, defaultDay: { ...p.defaultDay, [key]: Number(e.target.value) } }))}
                      style={{ ...inputStyle, width: 80 }} />
                  </div>
                ))}
              </div>
            </div>

            <div style={card}>
              <div style={cardTitle}>日別必要人数のカスタマイズ</div>
              <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 16 }}>
                <div>
                  <label style={labelStyle}>{month + 1}月の日付</label>
                  <select value={editDay} onChange={(e) => {
                    const d = Number(e.target.value);
                    setEditDay(d);
                    setEditRule(rules.daily[d] || { ...rules.defaultDay });
                  }} style={{ ...inputStyle, width: 80 }}>
                    {days.map((d) => <option key={d} value={d}>{d}日</option>)}
                  </select>
                </div>
                {[["dayMin", "日勤"], ["nightMin", "夜勤"], ["transferMin", "送迎"]].map(([key, label]) => (
                  <div key={key}>
                    <label style={labelStyle}>{label}最低人数</label>
                    <input type="number" min={0} max={20} value={editRule[key] ?? 0}
                      onChange={(e) => setEditRule((p) => ({ ...p, [key]: Number(e.target.value) }))}
                      style={{ ...inputStyle, width: 70 }} />
                  </div>
                ))}
                <button onClick={() => setRules((p) => ({ ...p, daily: { ...p.daily, [editDay]: { ...editRule } } }))} style={primaryBtn}>
                  保存
                </button>
              </div>

              {/* カスタム設定一覧 */}
              {Object.keys(rules.daily).length > 0 && (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#1A237E", marginBottom: 8 }}>カスタム設定済みの日</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {Object.entries(rules.daily).sort((a, b) => a[0] - b[0]).map(([d, r]) => (
                      <div key={d} style={{ background: "#E8EAF6", borderRadius: 8, padding: "6px 12px", fontSize: 12 }}>
                        <strong>{d}日</strong> 日勤:{r.dayMin} 夜勤:{r.nightMin} 送迎:{r.transferMin}
                        <button onClick={() => setRules((p) => { const nd = { ...p.daily }; delete nd[d]; return { ...p, daily: nd }; })}
                          style={{ marginLeft: 8, background: "none", border: "none", color: "#C62828", cursor: "pointer", fontWeight: 700 }}>✕</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ===== スタイル定数 =====
const navBtn = { background: "rgba(255,255,255,0.15)", border: "none", color: "#fff", width: 32, height: 32, borderRadius: 8, cursor: "pointer", fontSize: 20, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" };
const tabBtn = { padding: "10px 20px", border: "none", cursor: "pointer", fontSize: 13, borderRadius: "8px 8px 0 0", transition: "all 0.2s" };
const primaryBtn = { background: "linear-gradient(135deg, #1A237E, #3949AB)", color: "#fff", border: "none", borderRadius: 8, padding: "10px 20px", fontSize: 13, fontWeight: 700, cursor: "pointer", boxShadow: "0 2px 8px rgba(26,35,126,0.25)" };
const dangerBtn = { background: "#FFEBEE", color: "#C62828", border: "1px solid #FFCDD2", borderRadius: 6, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" };
const thStyle = { padding: "10px 6px", color: "#fff", fontSize: 12, fontWeight: 700, textAlign: "center", borderRight: "1px solid rgba(255,255,255,0.1)" };
const tdStyle = { padding: "8px 12px", borderBottom: "1px solid #EEE", fontSize: 13, verticalAlign: "middle" };
const card = { background: "#fff", borderRadius: 12, padding: 20, boxShadow: "0 2px 12px rgba(0,0,0,0.07)" };
const cardTitle = { fontSize: 15, fontWeight: 800, color: "#1A237E", marginBottom: 16, paddingBottom: 10, borderBottom: "2px solid #E8EAF6" };
const labelStyle = { display: "block", fontSize: 11, fontWeight: 700, color: "#555", marginBottom: 4 };
const inputStyle = { border: "1.5px solid #C5CAE9", borderRadius: 6, padding: "7px 10px", fontSize: 13, outline: "none", background: "#FAFBFF" };
