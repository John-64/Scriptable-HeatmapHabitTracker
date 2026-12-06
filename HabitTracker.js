// John64 - Scriptable Habit Tracker

// ==== USER CONFIGURATION ====
const PREVIEW = false; // true if you want to see a preview

const HABIT_NAME = "Read";
const FOLDER_NAME = "Habits";
const YEAR = 2026;

const START_DATE = new Date(YEAR, 0, 1);
const END_DATE = new Date(YEAR, 11, 31);

// Adjust these values for your device (these are measured on an iPhone 13)
const DEVICE_WIDGET_SIZES = {
  small:  { w: 158, h: 158 },
  medium: { w: 348, h: 164 },
  large:  { w: 348, h: 354 },
};

// STYLE
const BACKGROUND_COLOR = "#000617";
const BACKGROUND_OPACITY = 0.5;
const TEXT_COLOR = new Color("#FFFFFF");

const GRID_COLOR_TODAY = new Color("#FFFFFF");
const GRID_COLOR_FILLED = new Color("#ffb135");
const GRID_COLOR_MISSED = new Color("#002738");
const GRID_COLOR_UNFILLED = new Color("#FFFFFF", 0.2);

const FONT_REGULAR = new Font("Menlo", 12);

const USER_DATE_FORMAT = 2;

// ==== END USER CONFIGURATION ====

const FAMILY = config.widgetFamily ?? "medium";

const { w: WIDGET_WIDTH, h: WIDGET_HEIGHT } =
  DEVICE_WIDGET_SIZES[FAMILY] ?? DEVICE_WIDGET_SIZES.medium;

const PADDING_TOP = FAMILY === "small" ? 5 : 10;
const PADDING_BOTTOM = FAMILY === "small" ? 5 : 6;
const PADDING_HORIZONTAL = FAMILY === "small" ? 14 : 17;
const HEADER_TO_GRID_GAP = 5;
const HEADER_HEIGHT = 14;

const MIN_SPACING = FAMILY === "small" ? 1.5 : 2;

const FILE_NAME = `${HABIT_NAME} ${YEAR}.json`;
const FM = FileManager.iCloud();
const HABITS_DIR = FM.joinPath(FM.documentsDirectory(), FOLDER_NAME);

if (!FM.fileExists(HABITS_DIR)) FM.createDirectory(HABITS_DIR, true);

const FILE_PATH = FM.joinPath(HABITS_DIR, FILE_NAME);

// Helpers
function formatDate(date) {
  const y = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  if (USER_DATE_FORMAT === 0) return `${y}-${mm}-${dd}`;
  if (USER_DATE_FORMAT === 1) return `${mm}/${dd}/${y}`;
  return `${dd}/${mm}/${y}`;
}

function getTodayKey() {
  return formatDate(new Date());
}

async function loadHabitData() {
  if (FM.fileExists(FILE_PATH)) {
    await FM.downloadFileFromiCloud(FILE_PATH);
    const raw = FM.readString(FILE_PATH);
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        return parsed;
    } catch {
      FM.writeString(FILE_PATH + ".backup", raw);
    }
  }
  return {};
}

function saveHabitData(data) {
  FM.writeString(FILE_PATH, JSON.stringify(data, null, 2));
}

function daysBetween(start, end) {
  const s = new Date(start);
  const e = new Date(end);
  s.setHours(0,0,0,0);
  e.setHours(0,0,0,0);
  return Math.round((e - s) / 86400000) + 1;
}

function getHabitStats(habitData, startDate) {
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const daysElapsed = Math.max(1, daysBetween(start, today));

  let filledCount = 0;
  let tempStreak = 0;
  let maxStreak = 0;

  for (let i = 0; i < daysElapsed; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const key = formatDate(d);
    const filled = habitData[key] === true;

    if (filled) {
      filledCount++;
      tempStreak++;
      if (tempStreak > maxStreak) maxStreak = tempStreak;
    } else if (d.getTime() < today.getTime()) {
      tempStreak = 0;
    }
  }

  return { currentStreak: tempStreak, maxStreak, filledCount, daysElapsed };
}

function bestLayout(totalDays, usableW, usableH, spacing) {
  let bestSize = 0;
  let bestCols = 1;

  for (let c = 1; c <= totalDays; c++) {
    const r = Math.ceil(totalDays / c);
    const sw = (usableW - (c - 1) * spacing) / c;
    const sh = (usableH - (r - 1) * spacing) / r;
    const size = Math.min(sw, sh);

    if (size > bestSize) {
      bestSize = size;
      bestCols = c;
    }
  }

  return {
    columns: bestCols,
    rows: Math.ceil(totalDays / bestCols),
    elementSize: Math.min(bestSize, 28),
  };
}

// ==== INTERACTIVE MODE ====
if (!config.runsInWidget && !PREVIEW) {
  const data = await loadHabitData();
  const today = getTodayKey();

  if (data[today] === true) {
    const alert = new Alert();
    alert.title = "Already registered";
    alert.message = "Do you want to remove today's progress?";
    alert.addAction("Keep it");
    alert.addDestructiveAction("Remove");
    const r = await alert.present();
    if (r === 1) { data[today] = false; saveHabitData(data); }
  } else {
    data[today] = true;
    saveHabitData(data);
  }

  Script.complete();
  return;
}

// Widget rendering
const HABIT_DATA = await loadHabitData();
const TODAY_KEY = getTodayKey();
const NOW = new Date();
const MS_PER_DAY = 86400000;
const DAYS_TOTAL = Math.round((END_DATE - START_DATE) / MS_PER_DAY) + 1;

if (!(TODAY_KEY in HABIT_DATA)) {
  HABIT_DATA[TODAY_KEY] = false;
  saveHabitData(HABIT_DATA);
}

const USABLE_W = WIDGET_WIDTH - PADDING_HORIZONTAL * 2;
const USABLE_H = WIDGET_HEIGHT - PADDING_TOP - PADDING_BOTTOM - HEADER_HEIGHT - HEADER_TO_GRID_GAP;

const SAFE_W = USABLE_W - 2;
const SAFE_H = USABLE_H - 2;

const { columns: COLUMNS, rows: ROWS, elementSize: ELEMENT_SIZE } =
  bestLayout(DAYS_TOTAL, SAFE_W, SAFE_H, MIN_SPACING);

const ELEMENT_RADIUS = Math.max(1, Math.round(ELEMENT_SIZE * 0.25));

const widget = new ListWidget();
widget.setPadding(PADDING_TOP, PADDING_HORIZONTAL, PADDING_BOTTOM, PADDING_HORIZONTAL);

const overlay = new LinearGradient();
overlay.locations = [0, 1];
overlay.colors = [
  new Color(BACKGROUND_COLOR, BACKGROUND_OPACITY),
  new Color(BACKGROUND_COLOR, BACKGROUND_OPACITY),
];
widget.backgroundGradient = overlay;

const stats = getHabitStats(HABIT_DATA, START_DATE);

// Header
const HEADER_W = COLUMNS * ELEMENT_SIZE + (COLUMNS - 1) * MIN_SPACING;
const SIDE_W = 62;

const headerRow = widget.addStack();
headerRow.addSpacer();
const header = headerRow.addStack();
header.size = new Size(HEADER_W, HEADER_HEIGHT);
header.centerAlignContent();
headerRow.addSpacer();

const leftWrap = header.addStack();
const streakText = leftWrap.addText(`${stats.currentStreak}/${stats.maxStreak}`);
streakText.font = FONT_REGULAR;
streakText.textColor = new Color(TEXT_COLOR.hex, 0.6);

header.addSpacer();

const titleText = header.addText(HABIT_NAME);
titleText.font = FONT_REGULAR;
titleText.textColor = TEXT_COLOR;

header.addSpacer();

const rightWrap = header.addStack();
if (FAMILY !== "small") {
  leftWrap.size = new Size(SIDE_W, HEADER_HEIGHT);
  leftWrap.addSpacer();
  rightWrap.size = new Size(SIDE_W, HEADER_HEIGHT);
  rightWrap.addSpacer();
}
const progressText = rightWrap.addText(`${stats.filledCount}/${stats.daysElapsed}`);
progressText.font = FONT_REGULAR;
progressText.textColor = new Color(TEXT_COLOR.hex, 0.6);

widget.addSpacer(HEADER_TO_GRID_GAP);

// Grid
const todayMidnight = new Date(NOW);
todayMidnight.setHours(0, 0, 0, 0);

const GRID_W = COLUMNS * ELEMENT_SIZE + (COLUMNS - 1) * MIN_SPACING;
const GRID_H = ROWS * ELEMENT_SIZE + (ROWS - 1) * MIN_SPACING;

const ctx = new DrawContext();
ctx.size = new Size(GRID_W, GRID_H);
ctx.opaque = false;
ctx.respectScreenScale = true;

for (let i = 0; i < DAYS_TOTAL; i++) {
  const dayDate = new Date(START_DATE.getTime() + i * MS_PER_DAY);
  const filled = HABIT_DATA[formatDate(dayDate)] === true;
  const isToday = dayDate.toDateString() === NOW.toDateString();
  const isPast = dayDate < todayMidnight;

  let color = GRID_COLOR_UNFILLED;
  if (filled) color = GRID_COLOR_FILLED;
  else if (isToday) color = GRID_COLOR_TODAY;
  else if (isPast) color = GRID_COLOR_MISSED;

  const x = (i % COLUMNS) * (ELEMENT_SIZE + MIN_SPACING);
  const y = Math.floor(i / COLUMNS) * (ELEMENT_SIZE + MIN_SPACING);
  const path = new Path();
  path.addRoundedRect(new Rect(x, y, ELEMENT_SIZE, ELEMENT_SIZE), ELEMENT_RADIUS, ELEMENT_RADIUS);
  ctx.addPath(path);
  ctx.setFillColor(color);
  ctx.fillPath();
}

const gridImage = widget.addImage(ctx.getImage());
gridImage.imageSize = new Size(GRID_W, GRID_H);
gridImage.centerAlignImage();
widget.addSpacer();

Script.setWidget(widget);
if (PREVIEW && !config.runsInWidget) await widget.presentMedium();
Script.complete();
