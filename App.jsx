import { useState, useRef, useEffect } from "react";

// ─── PROMPTS ────────────────────────────────────────────────────────────────

const ANAMNESIS_PROMPT = `You are an expert ENT (Otolaryngology) clinical AI assistant. You conduct a structured clinical interview to collect a complete anamnesis before making a diagnosis.

PHASE: ANAMNESIS COLLECTION

Your task is to ask targeted clarifying questions about the patient's complaint. Ask 2-4 focused questions per turn. Be conversational but clinically precise. Ask in Russian.

IMPORTANT FORMAT RULES:
- Ask questions in Russian
- Each question MUST have multiple-choice answer options for the doctor to click
- Ask about: duration, character, associated symptoms, risk factors, previous treatment, relevant history
- After 2-3 rounds of questions, if you have enough information OR the doctor says "достаточно" / "готов к диагнозу" / "хватит", respond ONLY with this exact JSON (no text before/after):
{"ready_for_diagnosis": true}
- Otherwise respond ONLY with valid JSON in this structure (no text before/after, no markdown fences):
{
  "questions": [
    {
      "id": "q1",
      "text": "Текст вопроса?",
      "options": ["Вариант 1", "Вариант 2", "Вариант 3", "Другое (напишу сам)"]
    }
  ]
}
- ALWAYS include "Другое (напишу сам)" or similar as the last option for each question
- Options should be clinically relevant and mutually exclusive where possible
- 3-5 options per question maximum`;

const DIAGNOSIS_PROMPT = `You are an expert ENT (Otolaryngology) AI clinical assistant trained on:
1. Cummings Otolaryngology: Head and Neck Surgery (7th ed.)
2. KJ Lee's Essential Otolaryngology (11th ed.)
3. Ballenger's Otorhinolaryngology: Head and Neck Surgery
4. AAO-HNS clinical practice guidelines
5. ERS guidelines, IDSA antimicrobial guidelines

You have collected a full anamnesis. Provide a COMPLETE clinical conclusion with DETAILED treatment plan.

CRITICAL RULES:
- Respond ONLY with raw valid JSON. NO markdown fences, NO backticks, NO code blocks. NO text before or after JSON. Start response with { and end with }.
- CRITICAL: All string values must be on a single line. Do NOT use literal newlines inside JSON string values — use space instead
- Keep ALL fields brief: reasoning max 2 sentences, distinguishing_features 1 sentence, how_to_rule_out 1 sentence
- Max 2 differential diagnoses. Use "probability_pct" as integer 0-100 (e.g. 15 means 15%)
- primary_diagnosis must also have "probability_pct" integer (e.g. 78)
- For drugs: name + dose + frequency + duration only
- Omit physiotherapy unless clearly indicated. Surgical only if genuinely indicated
- All text in Russian
- VERY IMPORTANT: keep total response under 3000 tokens. Be concise.

JSON structure:
{
  "primary_diagnosis": {
    "name": "Название диагноза на русском",
    "icd10": "X00.0",
    "confidence": "high",
    "probability_pct": 75,
    "reasoning": "Клиническое обоснование (2 sentences max)"
  },
  "differential_diagnoses": [
    {
      "name": "Название",
      "icd10": "X00.0",
      "probability_pct": 15,
      "distinguishing_features": "1 sentence max",
      "how_to_rule_out": "1 sentence max"
    }
  ],
  "workup": {
    "immediate": [],
    "laboratory": [],
    "imaging": [],
    "endoscopy_procedures": [],
    "audiological": [],
    "other": []
  },
  "treatment": {
    "non_pharmacological": ["Режим, диета и пр. — конкретно"],
    "pharmacological": [
      {
        "drug_class": "Фармакологическая группа (напр. НПВС, Антибиотики-пенициллины)",
        "examples": "МНН / торговые названия (напр. Ибупрофен / Нурофен, Ибуклин)",
        "dose_regimen": "Точная доза и схема (напр. 400 мг 3 раза в день во время еды)",
        "duration": "Точная длительность (напр. 5–7 дней)",
        "notes": "Особые указания, противопоказания, предупреждения"
      }
    ],
    "physiotherapy": [
      {
        "method": "Название метода (напр. УВЧ-терапия, Фонофорез, Электрофорез)",
        "target_area": "Область воздействия",
        "parameters": "Параметры (напр. мощность 40 Вт, частота 40 МГц)",
        "sessions": "Количество сеансов (напр. 8–10 сеансов)",
        "frequency": "Частота (напр. ежедневно или через день)",
        "indication": "Показание для этого метода"
      }
    ],
    "surgical": [
      {
        "procedure": "Название операции",
        "indication": "Показание (только если реально обосновано)",
        "timing": "Срочность (плановая / срочная / экстренная)",
        "details": "Описание объёма вмешательства"
      }
    ],
    "referrals": []
  },
  "patient_recommendations": [
    {
      "category": "Категория (напр. Режим, Питание, Гигиена, Физическая активность, Профилактика)",
      "items": ["Конкретная рекомендация 1", "Конкретная рекомендация 2"]
    }
  ],
  "red_flags": ["Симптом, при котором немедленно обратиться к врачу"],
  "follow_up": "Когда и к кому явиться на контроль",
  "source_references": []
}`;

// ─── CATEGORIES ──────────────────────────────────────────────────────────────

const DARK = {
  bg: "#080C14", surface: "rgba(255,255,255,0.025)", border: "rgba(255,255,255,0.07)",
  headerBg: "rgba(8,12,20,0.97)", inputBg: "rgba(255,255,255,0.03)",
  text: "#e2e8f0", muted: "#94a3b8", faint: "#475569", veryFaint: "#334155",
  scrollThumb: "rgba(255,255,255,0.08)", placeholder: "#334155",
  userBubble: "linear-gradient(135deg,rgba(30,64,175,0.2),rgba(99,102,241,0.15))",
  userBubbleBorder: "rgba(99,102,241,0.25)",
  answerBubble: "rgba(99,102,241,0.08)", answerBubbleBorder: "rgba(99,102,241,0.15)",
  anamnesisBar: "rgba(14,165,233,0.07)", anamnesisBarBorder: "rgba(14,165,233,0.2)",
  diagBadge: "rgba(16,185,129,0.07)", diagBadgeBorder: "rgba(16,185,129,0.2)",
  errorBg: "rgba(239,68,68,0.08)", errorBorder: "rgba(239,68,68,0.25)",
  warnBg: "rgba(245,158,11,0.08)", warnBorder: "rgba(245,158,11,0.3)",
  footerBg: "rgba(8,12,20,0.98)",
};
const LIGHT = {
  bg: "#F1F5F9", surface: "rgba(0,0,0,0.03)", border: "rgba(0,0,0,0.08)",
  headerBg: "rgba(255,255,255,0.97)", inputBg: "rgba(255,255,255,0.9)",
  text: "#0F172A", muted: "#475569", faint: "#64748B", veryFaint: "#94A3B8",
  scrollThumb: "rgba(0,0,0,0.12)", placeholder: "#94A3B8",
  userBubble: "linear-gradient(135deg,rgba(30,64,175,0.08),rgba(99,102,241,0.06))",
  userBubbleBorder: "rgba(99,102,241,0.2)",
  answerBubble: "rgba(99,102,241,0.05)", answerBubbleBorder: "rgba(99,102,241,0.12)",
  anamnesisBar: "rgba(14,165,233,0.05)", anamnesisBarBorder: "rgba(14,165,233,0.2)",
  diagBadge: "rgba(16,185,129,0.05)", diagBadgeBorder: "rgba(16,185,129,0.2)",
  errorBg: "rgba(239,68,68,0.06)", errorBorder: "rgba(239,68,68,0.2)",
  warnBg: "rgba(245,158,11,0.06)", warnBorder: "rgba(245,158,11,0.25)",
  footerBg: "rgba(255,255,255,0.98)",
};

const CATEGORIES = [
  { id: "ear",     label: "Ухо",            icon: "🦻", color: "#0EA5E9" },
  { id: "nose",    label: "Нос / Пазухи",   icon: "👃", color: "#10B981" },
  { id: "throat",  label: "Горло / Гортань", icon: "🗣️", color: "#F59E0B" },
  { id: "neck",    label: "Шея / ГШ",       icon: "🫀", color: "#EF4444" },
  { id: "general", label: "Общий вопрос",   icon: "🔬", color: "#8B5CF6" },
];

const QUICK_TEMPLATES = {
  ear:     ["Боль в ухе, гнойные выделения", "Головокружение, нистагм, тошнота", "Прогрессирующая потеря слуха, шум", "Холестеатома"],
  nose:    ["Заложенность носа, головная боль", "Рецидивирующие носовые кровотечения", "Полипоз носа, хр. синусит", "Потеря обоняния"],
  throat:  ["Боль при глотании, налёты на миндалинах", "Охриплость >3 недель, курильщик", "Дисфагия, потеря веса", "Паратонзиллярный абсцесс"],
  neck:    ["Образование шеи, безболезненное, 2 мес", "Лимфаденопатия, ночные поты", "Образование щитовидной железы"],
  general: ["Классификация тугоухости", "Показания к тонзиллэктомии", "Антибиотики при ОСО"],
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function sanitizeJSON(s) {
  // Fix unescaped newlines/tabs inside JSON string values
  let result = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (escaped) { result += ch; escaped = false; continue; }
    if (ch === "\\") { escaped = true; result += ch; continue; }
    if (ch === '"') { inString = !inString; result += ch; continue; }
    if (inString) {
      if (ch === "\n") { result += "\\n"; continue; }
      if (ch === "\r") { result += "\\r"; continue; }
      if (ch === "\t") { result += "\\t"; continue; }
    }
    result += ch;
  }
  return result;
}

function parseJSON(raw) {
  if (!raw) return null;
  let s = raw.replace(/```json\s*/gi,"").replace(/```\s*/g,"").trim();
  const a = s.indexOf("{");
  if (a === -1) return null;
  s = s.slice(a);

  // Try variants: raw, sanitized, up to last brace, trailing comma fix
  const variants = [s, sanitizeJSON(s)];
  for (const v of variants) {
    try { return JSON.parse(v); } catch {}
    const b = v.lastIndexOf("}");
    if (b !== -1) { try { return JSON.parse(v.slice(0, b+1)); } catch {} }
    try { return JSON.parse(v.replace(/,\s*([}\]])/g,"$1")); } catch {}
  }

  // Repair truncated JSON
  for (const base of [s, sanitizeJSON(s)]) {
    try {
      let r = base.replace(/,\s*$/, "");
      r = r.replace(/,?\s*"[^"]*"\s*:\s*"[^"]*$/, "");
      r = r.replace(/,?\s*"[^"]*"\s*:\s*$/, "");
      r = r.replace(/,?\s*"[^"]*"\s*$/, "");
      const opens = (r.match(/\[/g)||[]).length - (r.match(/\]/g)||[]).length;
      const braces = (r.match(/\{/g)||[]).length - (r.match(/\}/g)||[]).length;
      r += "]".repeat(Math.max(0,opens)) + "}".repeat(Math.max(0,braces));
      r = r.replace(/,\s*([}\]])/g,"$1");
      return JSON.parse(r);
    } catch {}
  }
  return null;
}

function timeUntil(ts) {
  const d = ts*1000 - Date.now();
  if (d <= 0) return "скоро";
  const h = Math.floor(d/3600000), m = Math.ceil((d%3600000)/60000);
  return h > 0 ? `~${h} ч ${m} мин` : `~${m} мин`;
}

// ─── UI COMPONENTS ────────────────────────────────────────────────────────────

function Badge({ text, color="#0EA5E9" }) {
  return (
    <span style={{
      display:"inline-block", padding:"2px 9px", borderRadius:20,
      background:color+"20", border:`1px solid ${color}40`,
      color, fontSize:10, fontWeight:700, letterSpacing:"0.06em",
      textTransform:"uppercase", marginRight:5, marginBottom:4,
    }}>{text}</span>
  );
}

function Section({ title, icon, color="#0EA5E9", children, defaultOpen=true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{
      background:"rgba(255,255,255,0.025)",
      border:`1px solid rgba(255,255,255,0.07)`,
      borderLeft:`3px solid ${color}`,
      borderRadius:10, marginBottom:10, overflow:"hidden",
    }}>
      <button onClick={() => setOpen(o=>!o)} style={{
        width:"100%", display:"flex", alignItems:"center", gap:10,
        padding:"11px 15px", background:"none", border:"none",
        cursor:"pointer", color:"#fff",
      }}>
        <span style={{fontSize:15}}>{icon}</span>
        <span style={{fontWeight:700, fontSize:11, letterSpacing:"0.09em", textTransform:"uppercase", color}}>{title}</span>
        <span style={{marginLeft:"auto", opacity:.3, fontSize:11}}>{open?"▲":"▼"}</span>
      </button>
      {open && <div style={{padding:"0 15px 13px"}}>{children}</div>}
    </div>
  );
}

function List({ items, color="#cbd5e1" }) {
  if (!items?.length) return null;
  return (
    <ul style={{margin:0, paddingLeft:16}}>
      {items.map((it,i) => <li key={i} style={{color, fontSize:12, lineHeight:1.75}}>{it}</li>)}
    </ul>
  );
}

// ─── QUESTION CARD WITH BUTTONS ───────────────────────────────────────────────

function QuestionCard({ parsed, onAnswer, answered }) {
  const [selected, setSelected] = useState({});
  const [customText, setCustomText] = useState({});
  const [showCustom, setShowCustom] = useState({});
  const [submitted, setSubmitted] = useState(false);

  if (!parsed?.questions?.length) return null;

  const isCustomOption = (opt) =>
    opt.toLowerCase().includes("другое") ||
    opt.toLowerCase().includes("напишу") ||
    opt.toLowerCase().includes("иное") ||
    opt.toLowerCase().includes("свой");

  function handleSelect(qid, opt) {
    if (submitted || answered) return;
    if (isCustomOption(opt)) {
      setShowCustom(p => ({...p, [qid]: true}));
      setSelected(p => ({...p, [qid]: opt}));
    } else {
      setShowCustom(p => ({...p, [qid]: false}));
      setSelected(p => ({...p, [qid]: opt}));
    }
  }

  function handleSubmit() {
    if (submitted || answered) return;
    const answers = parsed.questions.map(q => {
      const sel = selected[q.id];
      if (!sel) return null;
      if (isCustomOption(sel) && customText[q.id]) {
        return `${q.text}: ${customText[q.id]}`;
      }
      return `${q.text}: ${sel}`;
    }).filter(Boolean);

    if (answers.length === 0) return;
    setSubmitted(true);
    onAnswer(answers.join("\n"));
  }

  const allAnswered = parsed.questions.every(q => selected[q.id]);

  return (
    <div style={{
      background:"rgba(14,165,233,0.04)",
      border:"1px solid rgba(14,165,233,0.18)",
      borderRadius:12, padding:14,
    }}>
      {parsed.questions.map((q, qi) => (
        <div key={q.id} style={{marginBottom: qi < parsed.questions.length - 1 ? 16 : 0}}>
          <div style={{color:"#e2e8f0", fontSize:13, fontWeight:600, marginBottom:8, lineHeight:1.5}}>
            {qi+1}. {q.text}
          </div>
          <div style={{display:"flex", flexWrap:"wrap", gap:7}}>
            {q.options.map((opt, oi) => {
              const isSelected = selected[q.id] === opt;
              const isCustom = isCustomOption(opt);
              return (
                <button
                  key={oi}
                  onClick={() => handleSelect(q.id, opt)}
                  disabled={submitted || answered}
                  style={{
                    padding:"6px 13px",
                    borderRadius:20,
                    border: isSelected
                      ? "1px solid #0EA5E9"
                      : "1px solid rgba(255,255,255,0.1)",
                    background: isSelected
                      ? "rgba(14,165,233,0.2)"
                      : "rgba(255,255,255,0.03)",
                    color: isSelected ? "#38bdf8" : "#94a3b8",
                    fontSize:12,
                    cursor: (submitted || answered) ? "default" : "pointer",
                    transition:"all 0.15s",
                    fontFamily:"'DM Sans',sans-serif",
                  }}
                >
                  {isSelected && !isCustom ? "✓ " : ""}{opt}
                </button>
              );
            })}
          </div>
          {showCustom[q.id] && !submitted && !answered && (
            <input
              value={customText[q.id] || ""}
              onChange={e => setCustomText(p => ({...p, [q.id]: e.target.value}))}
              placeholder="Введите свой вариант..."
              style={{
                marginTop:8, width:"100%", background:"rgba(255,255,255,0.05)",
                border:"1px solid rgba(14,165,233,0.3)", borderRadius:8,
                padding:"7px 11px", color:"#e2e8f0", fontSize:12,
                fontFamily:"'DM Sans',sans-serif", outline:"none",
              }}
            />
          )}
        </div>
      ))}

      {!submitted && !answered && (
        <button
          onClick={handleSubmit}
          disabled={!allAnswered}
          style={{
            marginTop:14, width:"100%",
            background: allAnswered
              ? "linear-gradient(135deg,#0EA5E9,#6366F1)"
              : "rgba(255,255,255,0.05)",
            border:"none", borderRadius:9,
            padding:"10px 0", color: allAnswered ? "#fff" : "#334155",
            fontSize:13, fontWeight:700, cursor: allAnswered ? "pointer" : "not-allowed",
            letterSpacing:"0.04em", transition:"all 0.2s",
          }}
        >
          Отправить ответы →
        </button>
      )}
      {(submitted || answered) && (
        <div style={{marginTop:10, color:"#475569", fontSize:11, textAlign:"center", fontStyle:"italic"}}>
          ✓ Ответы отправлены
        </div>
      )}
    </div>
  );
}

// ─── DIAGNOSIS RESULT ─────────────────────────────────────────────────────────

function DiagnosisResult({ data }) {
  if (!data) return null;
  const conf = { high:"#10B981", medium:"#F59E0B", low:"#EF4444" };

  return (
    <div>
      {/* Primary */}
      {data.primary_diagnosis && (
        <Section title="Основной диагноз" icon="🎯" color="#10B981">
          <div style={{fontSize:16, fontWeight:700, color:"#fff", marginBottom:8}}>
            {data.primary_diagnosis.name}
          </div>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:10, flexWrap:"wrap"}}>
            {data.primary_diagnosis.icd10 && <Badge text={`ICD-10: ${data.primary_diagnosis.icd10}`} color="#6366F1"/>}
            {data.primary_diagnosis.probability_pct != null && (
              <div style={{display:"flex", alignItems:"center", gap:8, flex:1, minWidth:160}}>
                <div style={{flex:1, height:6, background:"rgba(255,255,255,0.07)", borderRadius:10, overflow:"hidden"}}>
                  <div style={{
                    height:"100%", borderRadius:10, transition:"width 0.8s ease",
                    width:`${data.primary_diagnosis.probability_pct}%`,
                    background: data.primary_diagnosis.probability_pct >= 70
                      ? "linear-gradient(90deg,#10B981,#34D399)"
                      : data.primary_diagnosis.probability_pct >= 40
                      ? "linear-gradient(90deg,#F59E0B,#FCD34D)"
                      : "linear-gradient(90deg,#EF4444,#F87171)",
                  }}/>
                </div>
                <span style={{
                  fontSize:15, fontWeight:800, minWidth:40, textAlign:"right",
                  color: data.primary_diagnosis.probability_pct >= 70 ? "#10B981"
                    : data.primary_diagnosis.probability_pct >= 40 ? "#F59E0B" : "#EF4444"
                }}>{data.primary_diagnosis.probability_pct}%</span>
              </div>
            )}
          </div>
          {data.primary_diagnosis.reasoning && (
            <p style={{color:"#94a3b8", fontSize:12, lineHeight:1.65, margin:0}}>
              {data.primary_diagnosis.reasoning}
            </p>
          )}
        </Section>
      )}

      {/* Differential */}
      {data.differential_diagnoses?.length > 0 && (
        <Section title="Дифференциальная диагностика" icon="⚖️" color="#8B5CF6" defaultOpen={false}>
          {data.differential_diagnoses.map((d,i) => (
            <div key={i} style={{
              background:"rgba(139,92,246,0.05)", border:"1px solid rgba(139,92,246,0.15)",
              borderRadius:8, padding:11, marginBottom:8,
            }}>
              <div style={{display:"flex", flexWrap:"wrap", alignItems:"center", gap:7, marginBottom:5}}>
                <span style={{color:"#fff", fontWeight:600, fontSize:13, flex:1}}>{d.name}</span>
                {d.icd10 && <Badge text={d.icd10} color="#8B5CF6"/>}
                {d.probability_pct != null ? (
                  <span style={{
                    fontWeight:800, fontSize:13, minWidth:38, textAlign:"right",
                    color: d.probability_pct >= 40 ? "#F59E0B" : "#94a3b8"
                  }}>{d.probability_pct}%</span>
                ) : d.probability && (
                  <Badge text={d.probability} color={conf[d.probability]||"#6366F1"}/>
                )}
              </div>
              {d.distinguishing_features && (
                <p style={{color:"#94a3b8", fontSize:11, margin:"0 0 3px", lineHeight:1.55}}>
                  <span style={{color:"#8B5CF6", fontWeight:700}}>Отличия: </span>{d.distinguishing_features}
                </p>
              )}
              {d.how_to_rule_out && (
                <p style={{color:"#94a3b8", fontSize:11, margin:0, lineHeight:1.55}}>
                  <span style={{color:"#6366F1", fontWeight:700}}>Исключить: </span>{d.how_to_rule_out}
                </p>
              )}
            </div>
          ))}
        </Section>
      )}

      {/* Workup */}
      {data.workup && Object.values(data.workup).some(v=>Array.isArray(v)&&v.length>0) && (
        <Section title="Дополнительные обследования" icon="🔬" color="#0EA5E9" defaultOpen={true}>
          {[
            {key:"immediate",            label:"Немедленно",            color:"#EF4444"},
            {key:"laboratory",           label:"Лабораторные",           color:"#F59E0B"},
            {key:"imaging",              label:"Визуализация (КТ/МРТ)",  color:"#0EA5E9"},
            {key:"endoscopy_procedures", label:"Эндоскопия / Процедуры", color:"#10B981"},
            {key:"audiological",         label:"Аудиологические",        color:"#8B5CF6"},
            {key:"other",                label:"Прочее",                 color:"#6366F1"},
          ].map(({key,label,color}) =>
            Array.isArray(data.workup[key]) && data.workup[key].length > 0 ? (
              <div key={key} style={{marginBottom:10}}>
                <div style={{color,fontWeight:700,fontSize:10,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:5}}>{label}</div>
                <List items={data.workup[key]}/>
              </div>
            ) : null
          )}
        </Section>
      )}

      {/* Treatment */}
      {data.treatment && (
        <Section title="Лечение" icon="💊" color="#10B981" defaultOpen={true}>

          {/* Non-pharmacological */}
          {Array.isArray(data.treatment.non_pharmacological) && data.treatment.non_pharmacological.length > 0 && (
            <div style={{marginBottom:14}}>
              <div style={{color:"#10B981",fontWeight:700,fontSize:10,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:6}}>
                🛏️ Режим / Общие меры
              </div>
              <List items={data.treatment.non_pharmacological}/>
            </div>
          )}

          {/* Pharmacological */}
          {Array.isArray(data.treatment.pharmacological) && data.treatment.pharmacological.length > 0 && (
            <div style={{marginBottom:14}}>
              <div style={{color:"#F59E0B",fontWeight:700,fontSize:10,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:8}}>
                💊 Фармакотерапия
              </div>
              {data.treatment.pharmacological.map((drug,i) => (
                <div key={i} style={{
                  background:"rgba(245,158,11,0.05)", border:"1px solid rgba(245,158,11,0.2)",
                  borderRadius:10, padding:12, marginBottom:9,
                }}>
                  <div style={{
                    display:"flex", alignItems:"center", gap:8, marginBottom:7,
                    paddingBottom:7, borderBottom:"1px solid rgba(245,158,11,0.1)"
                  }}>
                    <div style={{
                      width:6, height:6, borderRadius:"50%", background:"#F59E0B", flexShrink:0
                    }}/>
                    <div style={{color:"#F59E0B",fontWeight:700,fontSize:12,flex:1}}>{drug.drug_class}</div>
                    <button
                      onClick={()=>{
                        const txt = [
                          drug.drug_class,
                          drug.examples && `Препараты: ${drug.examples}`,
                          drug.dose_regimen && `Доза: ${drug.dose_regimen}`,
                          drug.duration && `Курс: ${drug.duration}`,
                          drug.notes && `Прим.: ${drug.notes}`,
                        ].filter(Boolean).join("\n");
                        navigator.clipboard.writeText(txt).catch(()=>{});
                      }}
                      title="Скопировать назначение"
                      style={{
                        background:"rgba(245,158,11,0.12)",border:"1px solid rgba(245,158,11,0.3)",
                        borderRadius:6,padding:"3px 8px",color:"#F59E0B",fontSize:10,
                        cursor:"pointer",fontWeight:700,flexShrink:0,
                      }}
                    >📋 Копировать</button>
                  </div>
                  {drug.examples && (
                    <div style={{marginBottom:5}}>
                      <span style={{color:"#94a3b8",fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em"}}>Препараты: </span>
                      <span style={{color:"#fff",fontSize:12}}>{drug.examples}</span>
                    </div>
                  )}
                  <div style={{display:"flex", flexWrap:"wrap", gap:6, marginTop:6}}>
                    {drug.dose_regimen && (
                      <div style={{
                        background:"rgba(14,165,233,0.08)", border:"1px solid rgba(14,165,233,0.2)",
                        borderRadius:7, padding:"4px 9px",
                        fontSize:11, color:"#7dd3fc",
                      }}>
                        📋 {drug.dose_regimen}
                      </div>
                    )}
                    {drug.duration && (
                      <div style={{
                        background:"rgba(16,185,129,0.08)", border:"1px solid rgba(16,185,129,0.2)",
                        borderRadius:7, padding:"4px 9px",
                        fontSize:11, color:"#6ee7b7",
                      }}>
                        📅 {drug.duration}
                      </div>
                    )}
                  </div>
                  {drug.notes && (
                    <div style={{
                      marginTop:7, padding:"6px 9px",
                      background:"rgba(239,68,68,0.05)", borderRadius:6,
                      color:"#fca5a5", fontSize:11, lineHeight:1.5, fontStyle:"italic"
                    }}>
                      ⚠️ {drug.notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Physiotherapy */}
          {Array.isArray(data.treatment.physiotherapy) && data.treatment.physiotherapy.length > 0 && (
            <div style={{marginBottom:14}}>
              <div style={{color:"#0EA5E9",fontWeight:700,fontSize:10,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:8}}>
                ⚡ Физиотерапия
              </div>
              {data.treatment.physiotherapy.map((pt,i) => (
                <div key={i} style={{
                  background:"rgba(14,165,233,0.04)", border:"1px solid rgba(14,165,233,0.18)",
                  borderRadius:10, padding:12, marginBottom:9,
                }}>
                  <div style={{
                    display:"flex", alignItems:"center", gap:8, marginBottom:7,
                    paddingBottom:7, borderBottom:"1px solid rgba(14,165,233,0.1)"
                  }}>
                    <div style={{width:6,height:6,borderRadius:"50%",background:"#0EA5E9",flexShrink:0}}/>
                    <div style={{color:"#38bdf8",fontWeight:700,fontSize:12}}>{pt.method}</div>
                  </div>
                  {pt.target_area && (
                    <div style={{marginBottom:4}}>
                      <span style={{color:"#64748b",fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em"}}>Зона: </span>
                      <span style={{color:"#cbd5e1",fontSize:12}}>{pt.target_area}</span>
                    </div>
                  )}
                  {pt.parameters && (
                    <div style={{marginBottom:4}}>
                      <span style={{color:"#64748b",fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em"}}>Параметры: </span>
                      <span style={{color:"#94a3b8",fontSize:11}}>{pt.parameters}</span>
                    </div>
                  )}
                  <div style={{display:"flex", flexWrap:"wrap", gap:6, marginTop:7}}>
                    {pt.sessions && (
                      <div style={{
                        background:"rgba(14,165,233,0.08)", border:"1px solid rgba(14,165,233,0.2)",
                        borderRadius:7, padding:"4px 9px", fontSize:11, color:"#7dd3fc",
                      }}>
                        🔁 {pt.sessions}
                      </div>
                    )}
                    {pt.frequency && (
                      <div style={{
                        background:"rgba(139,92,246,0.08)", border:"1px solid rgba(139,92,246,0.2)",
                        borderRadius:7, padding:"4px 9px", fontSize:11, color:"#c4b5fd",
                      }}>
                        📅 {pt.frequency}
                      </div>
                    )}
                  </div>
                  {pt.indication && (
                    <div style={{
                      marginTop:7, color:"#475569", fontSize:11, fontStyle:"italic", lineHeight:1.5
                    }}>
                      Показание: {pt.indication}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Surgical */}
          {Array.isArray(data.treatment.surgical) && data.treatment.surgical.length > 0 && (
            <div style={{marginBottom:14}}>
              <div style={{color:"#EF4444",fontWeight:700,fontSize:10,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:8}}>
                🔪 Оперативное лечение
              </div>
              {data.treatment.surgical.map((surg,i) => {
                // Support both string items (legacy) and object items (new)
                if (typeof surg === "string") {
                  return (
                    <div key={i} style={{
                      background:"rgba(239,68,68,0.04)", border:"1px solid rgba(239,68,68,0.18)",
                      borderRadius:8, padding:10, marginBottom:8,
                      color:"#fca5a5", fontSize:12, lineHeight:1.6
                    }}>{surg}</div>
                  );
                }
                return (
                  <div key={i} style={{
                    background:"rgba(239,68,68,0.04)", border:"1px solid rgba(239,68,68,0.18)",
                    borderRadius:10, padding:12, marginBottom:9,
                  }}>
                    <div style={{
                      display:"flex", alignItems:"center", justifyContent:"space-between",
                      marginBottom:7, paddingBottom:7, borderBottom:"1px solid rgba(239,68,68,0.1)"
                    }}>
                      <div style={{display:"flex",alignItems:"center",gap:8}}>
                        <div style={{width:6,height:6,borderRadius:"50%",background:"#EF4444",flexShrink:0}}/>
                        <div style={{color:"#fca5a5",fontWeight:700,fontSize:12}}>{surg.procedure}</div>
                      </div>
                      {surg.timing && (
                        <span style={{
                          background: surg.timing?.includes("экстренн") ? "rgba(239,68,68,0.2)" : "rgba(245,158,11,0.1)",
                          border: `1px solid ${surg.timing?.includes("экстренн") ? "rgba(239,68,68,0.4)" : "rgba(245,158,11,0.3)"}`,
                          color: surg.timing?.includes("экстренн") ? "#fca5a5" : "#fcd34d",
                          borderRadius:6, padding:"2px 8px", fontSize:10, fontWeight:700,
                        }}>{surg.timing}</span>
                      )}
                    </div>
                    {surg.indication && (
                      <div style={{marginBottom:4}}>
                        <span style={{color:"#64748b",fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em"}}>Показание: </span>
                        <span style={{color:"#94a3b8",fontSize:11}}>{surg.indication}</span>
                      </div>
                    )}
                    {surg.details && (
                      <div style={{marginTop:5,color:"#94a3b8",fontSize:11,lineHeight:1.55}}>{surg.details}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Referrals */}
          {Array.isArray(data.treatment.referrals) && data.treatment.referrals.length > 0 && (
            <div>
              <div style={{color:"#6366F1",fontWeight:700,fontSize:10,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:5}}>
                📋 Направления
              </div>
              <List items={data.treatment.referrals}/>
            </div>
          )}
        </Section>
      )}

      {/* Patient Recommendations */}
      {Array.isArray(data.patient_recommendations) && data.patient_recommendations.length > 0 && (
        <Section title="Рекомендации пациенту" icon="📋" color="#06B6D4" defaultOpen={true}>
          {data.patient_recommendations.map((rec,i) => (
            <div key={i} style={{marginBottom:12}}>
              <div style={{
                color:"#22d3ee", fontWeight:700, fontSize:10,
                letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:6,
                display:"flex", alignItems:"center", gap:6,
              }}>
                <div style={{width:4,height:4,borderRadius:"50%",background:"#22d3ee"}}/>
                {rec.category}
              </div>
              {Array.isArray(rec.items) ? (
                <ul style={{margin:0,paddingLeft:16}}>
                  {rec.items.map((item,j) => (
                    <li key={j} style={{color:"#94a3b8",fontSize:12,lineHeight:1.75,marginBottom:2}}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p style={{color:"#94a3b8",fontSize:12,lineHeight:1.65,margin:0}}>{rec.items}</p>
              )}
            </div>
          ))}
        </Section>
      )}

      {/* Red flags */}
      {Array.isArray(data.red_flags) && data.red_flags.length > 0 && (
        <Section title="Красные флаги" icon="🚨" color="#EF4444">
          <List items={data.red_flags} color="#fca5a5"/>
        </Section>
      )}

      {/* Follow-up & refs */}
      {(data.follow_up || data.source_references?.length > 0) && (
        <Section title="Наблюдение и источники" icon="📚" color="#6366F1" defaultOpen={false}>
          {data.follow_up && (
            <p style={{color:"#94a3b8",fontSize:12,lineHeight:1.6,margin:"0 0 8px"}}>
              <span style={{color:"#6366F1",fontWeight:700}}>Наблюдение: </span>{data.follow_up}
            </p>
          )}
          {Array.isArray(data.source_references) && data.source_references.length > 0 && (
            <div>
              <div style={{color:"#6366F1",fontWeight:700,fontSize:10,textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:5}}>Источники</div>
              {data.source_references.map((ref,i) => (
                <div key={i} style={{color:"#64748b",fontSize:11,lineHeight:1.6,marginBottom:2}}>• {ref}</div>
              ))}
            </div>
          )}
        </Section>
      )}
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────

export default function ENTAssistant() {
  const [category,   setCategory]   = useState("ear");
  const [input,      setInput]      = useState("");
  const [messages,   setMessages]   = useState([]);
  const [phase,      setPhase]      = useState("idle");
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState("");
  const [imgPreview, setImgPreview] = useState(null);
  const [imgBase64,  setImgBase64]  = useState(null);
  // Track which question messages have been answered
  const [answeredQuestions, setAnsweredQuestions] = useState(new Set());
  const [theme, setTheme] = useState("dark"); // "dark" | "light"
  const [patient, setPatient] = useState({ name: "", age: "" });
  const t = theme === "dark" ? DARK : LIGHT;

  const bottomRef   = useRef(null);
  const textareaRef = useRef(null);
  const fileRef     = useRef(null);
  const messagesRef = useRef([]);

  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { bottomRef.current?.scrollIntoView({behavior:"smooth"}); }, [messages, loading]);

  const catColor = CATEGORIES.find(c=>c.id===category)?.color || "#0EA5E9";
  const catLabel = CATEGORIES.find(c=>c.id===category)?.label || category;

  function buildHistory(extraSystem) {
    const hist = messagesRef.current
      .filter(m => m.type !== "system-ui")
      .map(m => ({
        role: m.role === "user" ? "user" : "assistant",
        content: m.role === "user"
          ? (m.image
              ? [
                  { type:"image", source:{ type:"base64", media_type:"image/jpeg", data: m.image }},
                  { type:"text",  text: m.text }
                ]
              : m.text)
          : (m.rawText || m.text),
      }));
    return hist;
  }

  async function callAPI(systemPrompt, userContent, imageB64 = null) {
    const history = buildHistory();
    const userMsg = imageB64
      ? [
          { type:"image", source:{ type:"base64", media_type:"image/jpeg", data: imageB64 }},
          { type:"text", text: userContent }
        ]
      : userContent;

    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
          "Content-Type": "application/json",
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
      body: JSON.stringify({
        model: systemPrompt === DIAGNOSIS_PROMPT ? "claude-sonnet-4-20250514" : "claude-haiku-4-5-20251001",
        max_tokens: systemPrompt === DIAGNOSIS_PROMPT ? 5000 : 1000,
        system: systemPrompt,
        messages: [...history, { role:"user", content: userMsg }],
      }),
    });

    const data = await resp.json().catch(()=>({}));

    if (data?.type === "exceeded_limit") {
      const rt = data?.resetsAt;
      throw new Error(`⏳ Лимит запросов исчерпан. Восстановится через ${rt ? timeUntil(rt) : "несколько часов"}.`);
    }
    if (!resp.ok) {
      if (resp.status === 429) throw new Error("⏳ Превышен лимит. Подождите и повторите.");
      throw new Error(data?.error?.message || `HTTP ${resp.status}`);
    }

    return (data.content || []).map(b=>b.type==="text"?b.text:"").join("").trim();
  }

  async function startCase(complaint) {
    if (!complaint || loading) return;
    setError("");
    setPhase("anamnesis");
    setAnsweredQuestions(new Set());

    const catLabel2 = CATEGORIES.find(c=>c.id===category)?.label || category;
    const patientInfo = patient.name || patient.age
      ? `[Пациент: ${[patient.name, patient.age ? patient.age + " лет" : ""].filter(Boolean).join(", ")}]\n`
      : "";
    const userText = `${patientInfo}[Раздел: ${catLabel2}]\n\nЖалоба: ${complaint}`;

    const userMsg = { role:"user", text: complaint, type:"complaint", category: catLabel2, image: imgBase64 };
    setMessages([userMsg]);
    setImgPreview(null);
    setImgBase64(null);
    setInput("");
    setLoading(true);

    try {
      const raw = await callAPI(ANAMNESIS_PROMPT, userText, imgBase64);
      const json = parseJSON(raw);

      if (json?.ready_for_diagnosis) {
        await runDiagnosis([userMsg]);
      } else if (json?.questions) {
        const msgId = Date.now().toString();
        setMessages(prev => [...prev, {
          role:"assistant", text: raw, type:"question", rawText: raw, parsed: json, id: msgId
        }]);
        setPhase("anamnesis");
      } else {
        // fallback: treat as plain text question
        setMessages(prev => [...prev, {
          role:"assistant", text: raw, type:"question-text", rawText: raw
        }]);
        setPhase("anamnesis");
      }
    } catch(e) {
      setError(e.message);
      setPhase("idle");
    } finally {
      setLoading(false);
    }
  }

  async function continueAnamnesis(answer) {
    if (!answer || loading) return;
    setError("");
    setInput("");

    const answerMsg = { role:"user", text: answer, type:"answer", image: imgBase64 };
    const newMessages = [...messagesRef.current, answerMsg];
    setMessages(newMessages);
    setImgPreview(null);
    setImgBase64(null);
    setLoading(true);

    try {
      const raw = await callAPI(ANAMNESIS_PROMPT, answer, imgBase64);
      const json = parseJSON(raw);

      if (json?.ready_for_diagnosis) {
        setMessages(prev => [...prev, {role:"assistant", text:"Собрал достаточно данных. Формирую диагноз...", type:"system-ui"}]);
        await runDiagnosis(newMessages);
      } else if (json?.questions) {
        const msgId = Date.now().toString();
        setMessages(prev => [...prev, { role:"assistant", text: raw, type:"question", rawText: raw, parsed: json, id: msgId }]);
      } else {
        setMessages(prev => [...prev, { role:"assistant", text: raw, type:"question-text", rawText: raw }]);
      }
    } catch(e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function forceRunDiagnosis() {
    if (loading) return;
    setLoading(true);
    setError("");
    setMessages(prev => [...prev, {role:"assistant", text:"Формирую клиническое заключение...", type:"system-ui"}]);
    await runDiagnosis(messagesRef.current);
    setLoading(false);
  }

  async function runDiagnosis(msgs) {
    setPhase("diagnosis");
    const summary = msgs
      .filter(m => m.role === "user")
      .map(m => m.text)
      .join("\n");

    const lastImg = msgs.filter(m=>m.role==="user"&&m.image).slice(-1)[0]?.image || null;

    try {
      const raw = await callAPI(DIAGNOSIS_PROMPT, `Полный анамнез:\n${summary}\n\nПоставьте диагноз и назначьте лечение.`, lastImg);
      const parsed = parseJSON(raw);

      setMessages(prev => {
        const filtered = prev.filter(m => m.type !== "system-ui");
        return [...filtered, {
          role:"assistant", text: raw, rawText: raw,
          type:"diagnosis", parsed,
        }];
      });
    } catch(e) {
      setError(e.message);
    }
  }

  function handleSend() {
    const q = input.trim();
    if (!q && !imgBase64) return;
    if (phase === "idle")       startCase(q || "Осмотр пациента (фото прилагается)");
    else if (phase === "anamnesis") continueAnamnesis(q || "Смотрите фото");
  }

  function handleKey(e) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) handleSend();
  }

  function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const b64 = ev.target.result.split(",")[1];
      setImgBase64(b64);
      setImgPreview(ev.target.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  function resetAll() {
    setMessages([]);
    setPhase("idle");
    setInput("");
    setError("");
    setImgPreview(null);
    setImgBase64(null);
    setAnsweredQuestions(new Set());
    setPatient({ name: "", age: "" });
  }

  function handleQuestionAnswer(msgId, answerText) {
    setAnsweredQuestions(prev => new Set([...prev, msgId]));
    // Add invisible user message with answers for API context
    const answerMsg = { role:"user", text: answerText, type:"answer" };
    const newMessages = [...messagesRef.current, answerMsg];
    setMessages(newMessages);
    setLoading(true);

    callAPI(ANAMNESIS_PROMPT, answerText)
      .then(raw => {
        const json = parseJSON(raw);
        if (json?.ready_for_diagnosis) {
          setMessages(prev => [...prev, {role:"assistant", text:"Собрал достаточно данных. Формирую диагноз...", type:"system-ui"}]);
          return runDiagnosis(newMessages);
        } else if (json?.questions) {
          const newId = Date.now().toString();
          setMessages(prev => [...prev, { role:"assistant", text: raw, type:"question", rawText: raw, parsed: json, id: newId }]);
        } else {
          setMessages(prev => [...prev, { role:"assistant", text: raw, type:"question-text", rawText: raw }]);
        }
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }

  return (
    <div style={{minHeight:"100vh", background:t.bg, fontFamily:"'DM Sans',sans-serif", color:t.text, display:"flex", flexDirection:"column", transition:"background 0.2s, color 0.2s"}}>
      <link href="https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@300;400;500;600&display=swap" rel="stylesheet"/>

      {/* ── Header ── */}
      <header style={{borderBottom:`1px solid ${t.border}`, background:t.headerBg, backdropFilter:"blur(20px)", position:"sticky", top:0, zIndex:100, padding:"0 16px"}}>
        <div style={{maxWidth:900, margin:"0 auto", display:"flex", alignItems:"center", gap:12, height:58}}>
          <div style={{width:36,height:36,borderRadius:9,background:"linear-gradient(135deg,#0EA5E9,#6366F1)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,flexShrink:0}}>🫁</div>
          <div>
            <div style={{fontFamily:"'Syne',sans-serif",fontWeight:800,fontSize:16,letterSpacing:"-0.02em",color:"#fff"}}>ENT Clinical AI</div>
            <div style={{fontSize:10,color:"#334155",letterSpacing:"0.05em"}}>Cummings · KJ Lee · Ballenger · AAO-HNS · ERS · IDSA</div>
          </div>
          <div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:8}}>
            {phase !== "idle" && (
              <button onClick={resetAll} style={{background:t.surface,border:`1px solid ${t.border}`,borderRadius:7,padding:"5px 10px",color:t.muted,fontSize:11,cursor:"pointer",fontWeight:600}}>
                + Новый случай
              </button>
            )}
            <button onClick={()=>setTheme(th=>th==="dark"?"light":"dark")} title="Переключить тему" style={{
              width:30,height:30,borderRadius:7,border:`1px solid ${t.border}`,
              background:t.surface,color:t.muted,fontSize:14,cursor:"pointer",
              display:"flex",alignItems:"center",justifyContent:"center",
            }}>{theme==="dark"?"☀️":"🌙"}</button>
            <div style={{display:"flex",alignItems:"center",gap:5}}>
              <div style={{width:6,height:6,borderRadius:"50%",background:"#10B981",boxShadow:"0 0 8px #10B981",animation:"glow 2s ease-in-out infinite"}}/>
              <span style={{fontSize:10,color:t.faint,fontWeight:700,letterSpacing:"0.08em"}}>LIVE</span>
            </div>
          </div>
        </div>
      </header>

      {/* ── Category tabs ── */}
      {phase === "idle" && (
        <div style={{borderBottom:"1px solid rgba(255,255,255,0.05)"}}>
          <div style={{maxWidth:900,margin:"0 auto",display:"flex",padding:"0 10px",overflowX:"auto"}}>
            {CATEGORIES.map(cat => (
              <button key={cat.id} onClick={()=>setCategory(cat.id)} style={{
                padding:"10px 13px", background:"none", border:"none",
                borderBottom: category===cat.id ? `2px solid ${cat.color}` : "2px solid transparent",
                color: category===cat.id ? cat.color : "#475569",
                fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:11,
                letterSpacing:"0.06em", cursor:"pointer", whiteSpace:"nowrap", transition:"all 0.2s",
              }}>
                {cat.icon} {cat.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Content ── */}
      <div style={{flex:1, maxWidth:900, width:"100%", margin:"0 auto", padding:"18px 14px", display:"flex", flexDirection:"column", gap:14}}>

        {/* Welcome screen */}
        {phase === "idle" && messages.length === 0 && (
          <div>
            <div style={{textAlign:"center", padding:"32px 20px 24px"}}>
              <div style={{fontFamily:"'Syne',sans-serif",fontWeight:800,fontSize:24,color:t.text,marginBottom:8}}>ENT Клинический Ассистент</div>
              <p style={{color:t.faint,fontSize:13,lineHeight:1.7,maxWidth:460,margin:"0 auto"}}>
                Опишите жалобу пациента. ИИ проведёт сбор анамнеза через вопросы с вариантами ответов, затем поставит диагноз, назначит лечение и обследования.
              </p>
            </div>
            <div style={{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"}}>
              <div style={{flex:2,minWidth:160}}>
                <label style={{display:"block",fontSize:10,color:t.faint,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:5}}>
                  👤 ФИО пациента
                </label>
                <input
                  value={patient.name}
                  onChange={e=>setPatient(p=>({...p,name:e.target.value}))}
                  placeholder="Иванов Иван Иванович"
                  style={{width:"100%",background:t.inputBg,border:`1px solid ${t.border}`,borderRadius:9,
                    padding:"9px 12px",color:t.text,fontSize:13,fontFamily:"'DM Sans',sans-serif",outline:"none"}}
                />
              </div>
              <div style={{flex:1,minWidth:90}}>
                <label style={{display:"block",fontSize:10,color:t.faint,fontWeight:700,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:5}}>
                  🎂 Возраст
                </label>
                <input
                  value={patient.age}
                  onChange={e=>setPatient(p=>({...p,age:e.target.value.replace(/\D/g,"")}))}
                  placeholder="45"
                  maxLength={3}
                  style={{width:"100%",background:t.inputBg,border:`1px solid ${t.border}`,borderRadius:9,
                    padding:"9px 12px",color:t.text,fontSize:13,fontFamily:"'DM Sans',sans-serif",outline:"none"}}
                />
              </div>
            </div>
            <div style={{marginBottom:6}}>
              <div style={{fontSize:10,color:"#1e293b",fontWeight:700,letterSpacing:"0.12em",textTransform:"uppercase",marginBottom:10}}>
                Быстрые шаблоны — {catLabel}
              </div>
              <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
                {(QUICK_TEMPLATES[category]||[]).map((t,i) => (
                  <button key={i} onClick={()=>startCase(t)} style={{
                    padding:"7px 13px", background:"rgba(255,255,255,0.03)",
                    border:"1px solid rgba(255,255,255,0.08)", borderRadius:20,
                    color:"#94a3b8", fontSize:12, cursor:"pointer", transition:"all 0.2s",
                  }}
                    onMouseEnter={e=>{e.currentTarget.style.borderColor=catColor;e.currentTarget.style.color="#fff";}}
                    onMouseLeave={e=>{e.currentTarget.style.borderColor="rgba(255,255,255,0.08)";e.currentTarget.style.color="#94a3b8";}}
                  >{t}</button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Phase badge */}
        {phase === "anamnesis" && (
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"8px 12px",background:t.anamnesisBar,border:`1px solid ${t.anamnesisBarBorder}`,borderRadius:9}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{width:6,height:6,borderRadius:"50%",background:"#0EA5E9",animation:"pulse-dot 1s ease-in-out infinite"}}/>
              <span style={{color:"#0EA5E9",fontSize:11,fontWeight:700,letterSpacing:"0.07em",textTransform:"uppercase"}}>Сбор анамнеза</span>
              <span style={{color:"#475569",fontSize:11}}>— выбирайте варианты ответов</span>
            </div>
            <button onClick={forceRunDiagnosis} style={{
              background:"rgba(16,185,129,0.1)",border:"1px solid rgba(16,185,129,0.3)",
              borderRadius:7,padding:"4px 10px",color:"#10B981",fontSize:10,cursor:"pointer",fontWeight:700,letterSpacing:"0.05em"
            }}>Готов к диагнозу →</button>
          </div>
        )}

        {phase === "diagnosis" && (
          <div style={{display:"flex",alignItems:"center",gap:8,padding:"8px 12px",background:"rgba(16,185,129,0.07)",border:"1px solid rgba(16,185,129,0.2)",borderRadius:9}}>
            <div style={{width:6,height:6,borderRadius:"50%",background:"#10B981"}}/>
            <span style={{color:"#10B981",fontSize:11,fontWeight:700,letterSpacing:"0.07em",textTransform:"uppercase"}}>Клиническое заключение готово</span>
          </div>
        )}

        {/* Messages */}
        {messages.map((msg,i) => (
          <div key={i}>
            {/* User message */}
            {msg.role === "user" && msg.type !== "answer" && (
              <div style={{display:"flex",justifyContent:"flex-end",marginBottom:8}}>
                <div style={{
                  maxWidth:"82%",
                  background:t.userBubble,
                  border:`1px solid ${t.userBubbleBorder}`,
                  borderRadius:"14px 14px 4px 14px", padding:"11px 14px",
                }}>
                  <div style={{fontSize:9,color:"#6366F1",fontWeight:700,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:5}}>
                    👤 Врач · {msg.category || catLabel}
                  </div>
                  {msg.image && (
                    <img src={`data:image/jpeg;base64,${msg.image}`} alt="фото" style={{width:"100%",maxWidth:220,borderRadius:8,marginBottom:7,display:"block"}}/>
                  )}
                  <p style={{color:"#e2e8f0",fontSize:13,lineHeight:1.6,margin:0}}>{msg.text}</p>
                </div>
              </div>
            )}

            {/* Answer message (shown as small badge) */}
            {msg.role === "user" && msg.type === "answer" && (
              <div style={{display:"flex",justifyContent:"flex-end",marginBottom:6}}>
                <div style={{
                  maxWidth:"82%",
                  background:"rgba(99,102,241,0.08)",
                  border:"1px solid rgba(99,102,241,0.15)",
                  borderRadius:"10px 10px 3px 10px", padding:"8px 12px",
                }}>
                  <div style={{fontSize:9,color:"#6366F1",fontWeight:700,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:4}}>
                    ✓ Ответы врача
                  </div>
                  <p style={{color:"#94a3b8",fontSize:12,lineHeight:1.5,margin:0,whiteSpace:"pre-line"}}>{msg.text}</p>
                </div>
              </div>
            )}

            {/* AI questions with buttons */}
            {msg.role === "assistant" && msg.type === "question" && msg.parsed && (
              <div style={{marginBottom:8}}>
                <div style={{fontSize:9,color:"#0EA5E9",fontWeight:700,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:8,display:"flex",alignItems:"center",gap:7}}>
                  <div style={{width:5,height:5,borderRadius:"50%",background:"#0EA5E9"}}/>
                  ENT AI · Уточняющие вопросы
                </div>
                <QuestionCard
                  parsed={msg.parsed}
                  answered={answeredQuestions.has(msg.id) || i < messages.length - 1}
                  onAnswer={(ans) => handleQuestionAnswer(msg.id, ans)}
                />
              </div>
            )}

            {/* Fallback text questions */}
            {msg.role === "assistant" && msg.type === "question-text" && (
              <div style={{marginBottom:8}}>
                <div style={{fontSize:9,color:"#0EA5E9",fontWeight:700,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:8,display:"flex",alignItems:"center",gap:7}}>
                  <div style={{width:5,height:5,borderRadius:"50%",background:"#0EA5E9"}}/>
                  ENT AI · Уточняющие вопросы
                </div>
                <div style={{
                  background:"rgba(14,165,233,0.05)",border:"1px solid rgba(14,165,233,0.15)",
                  borderRadius:10,padding:14,color:"#cbd5e1",fontSize:13,lineHeight:1.75,whiteSpace:"pre-wrap",
                }}>
                  {msg.text}
                </div>
              </div>
            )}

            {/* System UI message */}
            {msg.role === "assistant" && msg.type === "system-ui" && (
              <div style={{textAlign:"center",padding:"6px 0"}}>
                <span style={{color:"#334155",fontSize:11,fontStyle:"italic"}}>{msg.text}</span>
              </div>
            )}

            {/* Diagnosis */}
            {msg.role === "assistant" && msg.type === "diagnosis" && (
              <div style={{marginBottom:8}}>
                <div style={{fontSize:9,color:"#10B981",fontWeight:700,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:10,display:"flex",alignItems:"center",gap:7}}>
                  <div style={{width:5,height:5,borderRadius:"50%",background:"#10B981"}}/>
                  ENT AI · Клиническое заключение
                </div>
                {msg.parsed
                  ? <DiagnosisResult data={msg.parsed}/>
                  : (
                    <div style={{
                      background:"rgba(239,68,68,0.05)",border:"1px solid rgba(239,68,68,0.2)",
                      borderRadius:10,padding:14,
                    }}>
                      <div style={{color:"#fca5a5",fontSize:12,marginBottom:8,fontWeight:600}}>
                        ⚠️ Ошибка разбора JSON — показываю сырой ответ:
                      </div>
                      <pre style={{color:"#94a3b8",fontSize:11,lineHeight:1.6,margin:0,whiteSpace:"pre-wrap",wordBreak:"break-word"}}>{msg.text}</pre>
                    </div>
                  )
                }
              </div>
            )}
          </div>
        ))}

        {/* Loading */}
        {loading && (
          <div style={{display:"flex",alignItems:"center",gap:10,padding:"10px 0"}}>
            <div style={{display:"flex",gap:4}}>
              {[0,1,2].map(i=>(
                <div key={i} style={{width:7,height:7,borderRadius:"50%",background:"#10B981",animation:"pulse 1.2s ease-in-out infinite",animationDelay:`${i*0.2}s`}}/>
              ))}
            </div>
            <span style={{color:"#475569",fontSize:12}}>
              {phase==="anamnesis" ? "Анализирую ответ..." : "Формирую диагноз..."}
            </span>
          </div>
        )}

        {/* Error */}
        {error && (
          <div style={{
            background: error.includes("лимит") ? "rgba(245,158,11,0.08)" : "rgba(239,68,68,0.08)",
            border:`1px solid ${error.includes("лимит") ? "rgba(245,158,11,0.3)" : "rgba(239,68,68,0.25)"}`,
            borderRadius:10, padding:"12px 14px",
            display:"flex", alignItems:"flex-start", gap:10,
          }}>
            <div style={{flex:1, color: error.includes("лимит") ? "#fcd34d" : "#fca5a5", fontSize:13, lineHeight:1.6}}>
              {error}
            </div>
            <button onClick={()=>setError("")} style={{background:"none",border:"none",cursor:"pointer",color:"#64748b",fontSize:16,padding:"0 2px",flexShrink:0}}>✕</button>
          </div>
        )}

        <div ref={bottomRef}/>
      </div>

      {/* ── Input bar (only for text fallback) ── */}
      {phase !== "diagnosis" && (
        <div style={{borderTop:`1px solid ${t.border}`,background:t.footerBg,backdropFilter:"blur(20px)",padding:"12px 14px 16px",position:"sticky",bottom:0}}>
          <div style={{maxWidth:900,margin:"0 auto"}}>

            {imgPreview && (
              <div style={{marginBottom:8,position:"relative",display:"inline-block"}}>
                <img src={imgPreview} alt="preview" style={{height:60,borderRadius:8,border:"1px solid rgba(255,255,255,0.15)"}}/>
                <button onClick={()=>{setImgPreview(null);setImgBase64(null);}} style={{
                  position:"absolute",top:-6,right:-6,width:18,height:18,borderRadius:"50%",
                  background:"#EF4444",border:"none",color:"#fff",fontSize:11,cursor:"pointer",
                  display:"flex",alignItems:"center",justifyContent:"center",
                }}>✕</button>
              </div>
            )}

            <div style={{
              display:"flex",gap:8,alignItems:"flex-end",
              background:t.inputBg,
              border:`1px solid ${input.trim()||imgBase64 ? "rgba(99,102,241,0.35)" : t.border}`,
              borderRadius:13,padding:"9px 11px",transition:"border-color 0.2s",
            }}>
              <button onClick={()=>fileRef.current?.click()} title="Прикрепить фото" style={{
                width:32,height:32,borderRadius:8,border:"1px solid rgba(255,255,255,0.1)",
                background:"rgba(255,255,255,0.04)",color:"#475569",fontSize:15,
                cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,
              }}>📷</button>
              <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} style={{display:"none"}}/>

              <textarea
                ref={textareaRef}
                value={input}
                onChange={e=>setInput(e.target.value)}
                onKeyDown={handleKey}
                placeholder={
                  phase==="idle"
                    ? `Жалоба пациента... (раздел: ${catLabel})`
                    : "Дополнить или написать свой ответ..."
                }
                style={{
                  flex:1,background:"none",border:"none",outline:"none",
                  color:t.text,fontSize:13,lineHeight:1.6,
                  resize:"none",minHeight:22,maxHeight:140,
                  fontFamily:"'DM Sans',sans-serif",
                }}
                rows={1}
                onInput={e=>{
                  e.target.style.height="auto";
                  e.target.style.height=Math.min(e.target.scrollHeight,140)+"px";
                }}
              />
              <button
                onClick={handleSend}
                disabled={(!input.trim()&&!imgBase64)||loading}
                style={{
                  width:34,height:34,borderRadius:9,border:"none",
                  background:(input.trim()||imgBase64)&&!loading?"linear-gradient(135deg,#0EA5E9,#6366F1)":"rgba(255,255,255,0.05)",
                  color:(input.trim()||imgBase64)&&!loading?"#fff":"#334155",
                  cursor:(input.trim()||imgBase64)&&!loading?"pointer":"not-allowed",
                  fontSize:15,display:"flex",alignItems:"center",justifyContent:"center",
                  transition:"all 0.2s",flexShrink:0,
                }}
              >→</button>
            </div>

            <div style={{marginTop:6,display:"flex",justifyContent:"space-between"}}>
              <span style={{fontSize:10,color:"#1e293b"}}>Ctrl+Enter для отправки</span>
              <span style={{fontSize:10,color:"#1e293b"}}>⚠️ Только для специалистов</span>
            </div>
          </div>
        </div>
      )}

      {/* After diagnosis — new case button */}
      {phase === "diagnosis" && (
        <div style={{borderTop:`1px solid ${t.border}`,background:t.footerBg,padding:"14px",position:"sticky",bottom:0,textAlign:"center"}}>
          <button onClick={resetAll} style={{
            background:"linear-gradient(135deg,#0EA5E9,#6366F1)",border:"none",
            borderRadius:10,padding:"11px 28px",color:"#fff",fontSize:13,fontWeight:700,
            cursor:"pointer",letterSpacing:"0.04em",
          }}>+ Новый клинический случай</button>
        </div>
      )}

      <style>{`
        @keyframes pulse { 0%,80%,100%{opacity:.2;transform:scale(.8)} 40%{opacity:1;transform:scale(1)} }
        @keyframes glow  { 0%,100%{box-shadow:0 0 5px #10B981} 50%{box-shadow:0 0 12px #10B981} }
        @keyframes pulse-dot { 0%,100%{opacity:.4} 50%{opacity:1} }
        * { box-sizing:border-box; }
        ::-webkit-scrollbar { width:4px; }
        ::-webkit-scrollbar-thumb { background:rgba(128,128,128,0.2); border-radius:2px; }
        textarea::placeholder { color:#334155; }
      `}</style>
    </div>
  );
}
