// 카드 목록을 이 브라우저(localStorage)에 보관한다.
const STORE_KEY = 'card-maker';
const TEXT_SIZES = { ...CARD.lines, creditText: CARD.credit }; // 글씨마다 기본 크기(size)와 조절 범위(min, max)
const INPUT_TEXTS = Object.keys(TEXT_SIZES); // 이용자가 입력하는 모든 글씨

const defaultTextSizes = () => Object.fromEntries(INPUT_TEXTS.map((name) => [name, TEXT_SIZES[name].size]));
const defaultLineGaps = () => Object.fromEntries(CARD.lineGap.names.map((name) => [name, CARD.lineGap.default]));
const defaultBold = () => Object.fromEntries(INPUT_TEXTS.map((name) => [name, false]));
const defaultOutline = () => (
  { on: false, color: CARD.outline.colors[0], customColor: CARD.outline.customColor, width: CARD.outline.width }
);
const defaultOutlines = () => Object.fromEntries(INPUT_TEXTS.map((name) => [name, defaultOutline()]));

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function createCard(values = {}) {
  return {
    id: newId(),
    smallText: '',
    bigText: '',
    tinyText: '',
    creditText: '',
    image: null,
    labelOn: true,
    labelColors: [...CARD.defaultLabelColors],
    labelGradient: false,
    backgroundColor: CARD.defaultBackgroundColor,
    textColor: CARD.defaultTextColor,
    creditColor: CARD.defaultCreditColor,
    font: CARD.fonts[0].id,
    bold: defaultBold(),
    textSizes: defaultTextSizes(),
    lineGaps: defaultLineGaps(),
    outlines: defaultOutlines(),
    textBackdrop: CARD.defaultTextBackdrop,
    ...values,
  };
}

// 저장된 값이 빠졌거나 잘못됐으면 기본값으로 채운다
function normalizeCard(raw) {
  const card = createCard();
  if (typeof raw.id === 'string' && raw.id) card.id = raw.id;
  for (const key of INPUT_TEXTS) if (typeof raw[key] === 'string') card[key] = raw[key];
  for (const key of ['backgroundColor', 'textColor', 'creditColor']) if (isColor(raw[key])) card[key] = raw[key];
  // 예전에는 테두리 설정 하나가 모든 글씨에 함께 적용됐다
  const shared = { on: raw.outlineOn, color: raw.outlineColor, customColor: raw.outlineCustomColor, width: raw.outlineWidth };
  for (const name of INPUT_TEXTS) card.outlines[name] = normalizeOutline(raw.outlines?.[name] || shared);
  const colors = Array.isArray(raw.labelColors) ? raw.labelColors.filter(isColor).slice(0, CARD.maxLabelColors) : [];
  if (colors.length) card.labelColors = colors;
  card.labelOn = raw.labelOn !== false;
  card.font = findFont(raw.font).id;
  // 예전에는 굵게가 모든 글씨에 함께 적용되는 true/false 하나였다
  if (findFont(card.font).bold) {
    for (const name of INPUT_TEXTS) card.bold[name] = raw.bold === true || raw.bold?.[name] === true;
  }
  for (const name of INPUT_TEXTS) {
    const size = raw.textSizes?.[name];
    const { min, max } = TEXT_SIZES[name];
    if (Number.isFinite(size)) card.textSizes[name] = clamp(Math.round(size), min, max);
  }
  for (const name of CARD.lineGap.names) {
    const gap = raw.lineGaps?.[name] ?? raw.lineGap; // 예전에는 두 간격이 lineGap 값 하나였다
    if (Number.isFinite(gap)) card.lineGaps[name] = clamp(Math.round(gap), CARD.lineGap.min, CARD.lineGap.max);
  }
  if (CARD.textBackdrops.includes(raw.textBackdrop)) card.textBackdrop = raw.textBackdrop;
  card.image = normalizeImage(raw.image);
  card.labelGradient = raw.labelGradient === true && card.labelColors.length > 1;
  return card;
}

function normalizeOutline(raw) {
  const outline = defaultOutline();
  outline.on = raw.on === true;
  if (CARD.outline.colors.includes(raw.color)) outline.color = raw.color;
  if (isColor(raw.customColor)) outline.customColor = raw.customColor;
  if (Number.isFinite(raw.width)) outline.width = clamp(Math.round(raw.width), CARD.outline.min, CARD.outline.max);
  return outline;
}

function normalizeImage(raw) {
  if (!raw || typeof raw.id !== 'string') return null;
  const number = (v, fallback) => (Number.isFinite(v) ? v : fallback);
  return {
    id: raw.id,
    zoom: clamp(number(raw.zoom, 1), IMAGE.minZoom, IMAGE.maxZoom),
    x: number(raw.x, 0),
    y: number(raw.y, 0),
  };
}

// 저장된 카드가 없거나 읽을 수 없으면 null
function loadCards() {
  let text = null;
  try {
    text = localStorage.getItem(STORE_KEY);
    if (text === null) return null;
    const data = JSON.parse(text);
    // version 2는 카드를 묶음으로 나눠 저장했다. 모든 묶음의 카드를 차례로 이어 붙인다
    const rawCards = data.version === 2 ? data.groups.flatMap((group) => group.cards) : data.cards;
    const cards = rawCards.filter((c) => c && typeof c === 'object').map(normalizeCard);
    return cards.length ? cards : null;
  } catch {
    // 읽지 못한 원본은 덮어쓰지 않도록 따로 남긴다
    try { if (text) localStorage.setItem(`${STORE_KEY}-unreadable`, text); } catch { /* 저장소 사용 불가 */ }
    return null;
  }
}

function saveCards(cards) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ version: 1, cards }));
    return true;
  } catch {
    return false;
  }
}
