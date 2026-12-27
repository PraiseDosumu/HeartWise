// Offline demo data & WHO guidance fallbacks (used when logged in with demo-token)

import { localDateTimeString, signedNumber } from "./utils.js";

export const DEMO_GUIDANCE = {
  low: {
    label: "Low blood pressure",
    severity: 0,
    is_urgent: false,
    message:
      "Your reading is lower than usual. If you feel dizzy, faint, or unwell, sit or lie down and contact a healthcare professional.",
    advice:
      "• Stay hydrated throughout the day and stand up slowly from seated positions.\n• Monitor for symptoms such as dizziness or lightheadedness.",
    sources: [{ source: "WHO Hypertension Fact Sheet", page: null }],
  },
  normal: {
    label: "Normal",
    severity: 1,
    is_urgent: false,
    message: "Your blood pressure is in the normal range. Keep up your healthy daily habits.",
    advice:
      "• Maintain a balanced diet rich in fruits, vegetables, and whole grains.\n• Keep daily salt intake under 5 g (less than 1 teaspoon) and stay active for at least 150 minutes per week.",
    sources: [
      { source: "WHO Hypertension Fact Sheet", page: null },
      { source: "WHO HEARTS Healthy-Lifestyle Module", page: 14 },
    ],
  },
  high_normal: {
    label: "High-normal",
    severity: 2,
    is_urgent: false,
    message:
      "Your blood pressure is slightly above normal. Consistent lifestyle changes can help bring it down.",
    advice:
      "• Aim for less than 5 g of salt (under 1 teaspoon) per day and cut back on processed foods.\n• Get at least 30 minutes of brisk walking or moderate activity most days of the week.\n• Avoid tobacco use and limit alcohol intake.",
    sources: [
      { source: "WHO Salt Reduction Fact Sheet", page: null },
      { source: "WHO HEARTS Healthy-Lifestyle Module", page: 14 },
    ],
  },
  grade_1: {
    label: "Grade 1 hypertension",
    severity: 3,
    is_urgent: false,
    message:
      "Your reading is in the high range. If readings stay at this level, talk to a healthcare professional and focus on lifestyle changes.",
    advice:
      "• Reduce sodium by limiting packaged snacks, salty sauces, and processed meals.\n• Eat more potassium-rich fruits and vegetables and aim for regular aerobic exercise.\n• Keep recording morning and evening readings for 7 days to review with your doctor.",
    sources: [
      { source: "WHO Hypertension Fact Sheet", page: null },
      { source: "WHO HEARTS Technical Package", page: 18 },
    ],
  },
  grade_2: {
    label: "Grade 2 hypertension",
    severity: 4,
    is_urgent: false,
    message: "Your reading is high. Please arrange to see a healthcare professional soon.",
    advice:
      "• Rest quietly and re-check at your next scheduled morning or evening session.\n• Avoid caffeine, tobacco, and heavy exertion for 30 minutes before measuring.\n• Share your HeartWise 7-day log with a healthcare professional.",
    sources: [{ source: "WHO HEARTS Technical Package", page: 22 }],
  },
  urgent: {
    label: "Very high – Act now",
    severity: 5,
    is_urgent: true,
    message:
      "Your blood pressure is very high (≥180/110). Sit quietly for 5 minutes and measure again. If it is still 180/110 or higher, or if you have chest pain, shortness of breath, numbness or weakness, vision changes, or difficulty speaking, seek emergency medical care immediately.",
    advice:
      "• Follow the urgent re-measurement and emergency care steps above without delay.\n• Do not start, stop, or change prescribed medication without guidance from a doctor.",
    sources: [{ source: "WHO HEARTS Technical Package", page: 24 }],
  },
};

export function categoryLabel(category) {
  return DEMO_GUIDANCE[category] ? DEMO_GUIDANCE[category].label : category;
}

export function demoClassify(systolic, diastolic) {
  if (systolic >= 180 || diastolic >= 110) return "urgent";
  if (systolic >= 160 || diastolic >= 100) return "grade_2";
  if (systolic >= 140 || diastolic >= 90) return "grade_1";
  if (systolic >= 130 || diastolic >= 85) return "high_normal";
  if (systolic < 90 || diastolic < 60) return "low";
  return "normal";
}

export function getDemoReadings() {
  return JSON.parse(localStorage.getItem("hw_demo_readings") || "[]");
}

export function saveDemoReadings(list) {
  localStorage.setItem("hw_demo_readings", JSON.stringify(list));
}

export function getDemoReports() {
  return JSON.parse(localStorage.getItem("hw_demo_reports") || "[]");
}

export function saveDemoReports(list) {
  localStorage.setItem("hw_demo_reports", JSON.stringify(list));
}

export function seedDemoReadings() {
  if (getDemoReadings().length > 0) return;

  const sample = [
    { daysAgo: 0, hour: 7, min: 30, session: "morning", sys: 124, dia: 80, pulse: 70, notes: "Before breakfast" },
    { daysAgo: 1, hour: 19, min: 40, session: "evening", sys: 138, dia: 87, pulse: 75, notes: "After dinner" },
    { daysAgo: 1, hour: 7, min: 20, session: "morning", sys: 126, dia: 80, pulse: 69, notes: "Rested 5 min" },
    { daysAgo: 2, hour: 20, min: 0, session: "evening", sys: 141, dia: 89, pulse: 78, notes: "Busy workday" },
    { daysAgo: 2, hour: 7, min: 35, session: "morning", sys: 128, dia: 82, pulse: 71, notes: "" },
    { daysAgo: 3, hour: 19, min: 30, session: "evening", sys: 140, dia: 88, pulse: 77, notes: "" },
    { daysAgo: 3, hour: 7, min: 15, session: "morning", sys: 131, dia: 83, pulse: 72, notes: "" },
    { daysAgo: 4, hour: 19, min: 50, session: "evening", sys: 144, dia: 91, pulse: 79, notes: "Salty meal" },
    { daysAgo: 4, hour: 7, min: 40, session: "morning", sys: 133, dia: 84, pulse: 73, notes: "" },
  ];

  const now = new Date();
  const seeded = sample.map((item, idx) => {
    const d = new Date(now);
    d.setDate(now.getDate() - item.daysAgo);
    d.setHours(item.hour, item.min, 0, 0);
    return {
      id: 1000 - idx,
      systolic: item.sys,
      diastolic: item.dia,
      pulse: item.pulse,
      session: item.session,
      measured_at: localDateTimeString(d),
      category: demoClassify(item.sys, item.dia),
      notes: item.notes || null,
    };
  });
  saveDemoReadings(seeded);
}

export function demoAnalyzeReading(payload) {
  const category = demoClassify(payload.systolic, payload.diastolic);
  const info = DEMO_GUIDANCE[category];
  return {
    reading: {
      id: Date.now(),
      systolic: payload.systolic,
      diastolic: payload.diastolic,
      pulse: payload.pulse,
      session: payload.session,
      measured_at: payload.measured_at,
      category,
      notes: payload.notes,
    },
    analysis: {
      category,
      label: info.label,
      severity: info.severity,
      message: info.message,
      is_urgent: info.is_urgent,
    },
    advice: info.advice,
    sources: info.sources,
    comparison: null,
  };
}

function diffPhrase(diff) {
  if (diff > 0) return diff + " mmHg higher";
  if (diff < 0) return Math.abs(diff) + " mmHg lower";
  return "the same";
}

export function demoBuildComparison(dayStr) {
  const sameDay = getDemoReadings().filter((r) => String(r.measured_at).slice(0, 10) === dayStr);
  const morning = sameDay.find((r) => r.session === "morning");
  const evening = sameDay.find((r) => r.session === "evening");
  if (!morning || !evening) return null;

  const sysDiff = evening.systolic - morning.systolic;
  const diaDiff = evening.diastolic - morning.diastolic;
  const pulseDiff =
    evening.pulse !== null && morning.pulse !== null ? evening.pulse - morning.pulse : null;

  let summary =
    "Evening reading " +
    evening.systolic +
    "/" +
    evening.diastolic +
    " vs morning " +
    morning.systolic +
    "/" +
    morning.diastolic +
    ": systolic is " +
    diffPhrase(sysDiff) +
    ", diastolic is " +
    diffPhrase(diaDiff) +
    ".";

  if (pulseDiff !== null) {
    summary += " Pulse changed by " + signedNumber(pulseDiff) + " bpm.";
  }
  if (Math.abs(sysDiff) >= 20 || Math.abs(diaDiff) >= 10) {
    summary +=
      " This is a noticeable difference between morning and evening. Mention it to a healthcare professional if it keeps happening.";
  }

  return {
    date: dayStr,
    morning,
    evening,
    systolic_diff: sysDiff,
    diastolic_diff: diaDiff,
    pulse_diff: pulseDiff,
    summary,
  };
}

function avgValues(nums) {
  if (!nums.length) return null;
  const sum = nums.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / nums.length) * 10) / 10;
}

export function demoBuildReport() {
  seedDemoReadings();
  const list = getDemoReadings();
  if (!list.length) return null;

  const end = new Date();
  const start = new Date(end);
  start.setDate(end.getDate() - 6);
  const startStr = localDateTimeString(start).slice(0, 10);
  const endStr = localDateTimeString(end).slice(0, 10);

  const morning = list.filter((r) => r.session === "morning");
  const evening = list.filter((r) => r.session === "evening");

  const avgSys = avgValues(list.map((r) => r.systolic));
  const avgDia = avgValues(list.map((r) => r.diastolic));
  const mSys = avgValues(morning.map((r) => r.systolic));
  const mDia = avgValues(morning.map((r) => r.diastolic));
  const eSys = avgValues(evening.map((r) => r.systolic));
  const eDia = avgValues(evening.map((r) => r.diastolic));

  const avgCat = demoClassify(Math.round(avgSys), Math.round(avgDia));
  const avgLabel = DEMO_GUIDANCE[avgCat].label;
  const aboveHome = avgSys >= 135 || avgDia >= 85;

  const categoryCounts = {};
  list.forEach((r) => {
    categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;
  });

  const sysList = list.map((r) => r.systolic);
  const stats = {
    days: 7,
    readings_count: list.length,
    expected_readings: 14,
    adherence_pct: Math.round((1000 * list.length) / 14) / 10,
    overall: {
      count: list.length,
      systolic: { avg: avgSys, min: Math.min(...sysList), max: Math.max(...sysList) },
      diastolic: { avg: avgDia },
    },
    morning: {
      count: morning.length,
      systolic: mSys !== null ? { avg: mSys } : null,
      diastolic: mDia !== null ? { avg: mDia } : null,
    },
    evening: {
      count: evening.length,
      systolic: eSys !== null ? { avg: eSys } : null,
      diastolic: eDia !== null ? { avg: eDia } : null,
    },
    morning_vs_evening:
      mSys !== null && eSys !== null
        ? {
            systolic_diff: Math.round((eSys - mSys) * 10) / 10,
            diastolic_diff: Math.round((eDia - mDia) * 10) / 10,
          }
        : null,
    average_category: avgCat,
    average_category_label: avgLabel,
    category_counts: categoryCounts,
    systolic_trend_per_day: -1.2,
    above_home_threshold: aboveHome,
    sources: [
      { source: "WHO HEARTS Healthy-Lifestyle Module", page: 14 },
      { source: "WHO Salt Reduction Fact Sheet", page: null },
    ],
  };

  const summary =
    "Over 7 days you recorded " +
    list.length +
    " of 14 expected readings. Your average blood pressure was " +
    Math.round(avgSys) +
    "/" +
    Math.round(avgDia) +
    " mmHg (" +
    avgLabel +
    ").\n\n" +
    "WHO Priorities for Next Week:\n" +
    "• Keep salt intake below 5 g (under 1 teaspoon) per day, especially at evening meals.\n" +
    "• Rest quietly for 5 minutes before measuring to keep morning and evening conditions consistent.\n" +
    "• Aim for 150 minutes of moderate physical activity (such as brisk walking) across the week.";

  return {
    id: Date.now(),
    period_start: startStr,
    period_end: endStr,
    stats,
    summary,
    created_at: localDateTimeString(end),
  };
}

const DEMO_QA = {
  salt: {
    answer:
      "• WHO recommends consuming less than 5 grams of salt (just under 1 teaspoon, or under 2 g of sodium) per day for adults.\n• Limit processed foods, packaged snacks, and salty condiments; season meals with herbs, spices, or lemon instead.\n• HeartWise provides general health information and does not replace advice from a healthcare professional.",
    sources: [{ source: "WHO Salt Reduction Fact Sheet", page: null }],
  },
  exercise: {
    answer:
      "• WHO recommends 150–300 minutes of moderate aerobic activity (such as brisk walking or cycling) per week for adults.\n• Add muscle-strengthening activities on 2 or more days each week and limit prolonged sitting.\n• HeartWise provides general health information and does not replace advice from a healthcare professional.",
    sources: [{ source: "WHO Guidelines on Physical Activity (2020)", page: null }],
  },
  measure: {
    answer:
      "• Sit quietly for 5 minutes with your back supported and feet flat on the floor before measuring.\n• Rest your arm on a flat surface at heart level and avoid caffeine, exercise, or tobacco for 30 minutes beforehand.\n• Take readings at roughly the same time each morning and evening.\n• HeartWise provides general health information and does not replace advice from a healthcare professional.",
    sources: [{ source: "WHO HEARTS Technical Package", page: 12 }],
  },
  default: {
    answer:
      "• WHO recommends five key lifestyle measures to manage blood pressure: reducing salt under 5 g/day, eating more fruits and vegetables, getting regular physical activity, avoiding tobacco, and limiting alcohol.\n• HeartWise provides general health information and does not replace advice from a healthcare professional.",
    sources: [{ source: "WHO Hypertension Fact Sheet", page: null }],
  },
};

export function demoAnswerQuestion(question) {
  const q = question.toLowerCase();
  if (q.includes("salt") || q.includes("sodium")) return DEMO_QA.salt;
  if (q.includes("exerc") || q.includes("walk") || q.includes("activ")) return DEMO_QA.exercise;
  if (q.includes("measur") || q.includes("cuff") || q.includes("accurat")) return DEMO_QA.measure;
  return DEMO_QA.default;
}
