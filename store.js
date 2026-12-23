// 카드 목록을 이 브라우저(localStorage)에 보관한다.
const STORE_KEY = 'card-maker';
const TEXT_FIELDS = Object.keys(CARD.lines); // 크기를 조절하는 아래쪽 세 줄
const INPUT_TEXTS = [...TEXT_FIELDS, 'creditText']; // 이용자가 입력하는 모든 글씨

const defaultTextSizes = () => Object.fromEntries(TEXT_FIELDS.map((name) => [name, CARD.lines[name].size]));
const defaultBold = () => Object.fromEntries(INPUT_TEXTS.map((name) => [name, false]));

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
    outlineOn: false,
    outlineColor: CARD.outline.colors[0],
    outlineCustomColor: CARD.outline.customColor,
    outlineWidth: CARD.outline.width,
    textBackdrop: CARD.defaultTextBackdrop,
    ...values,
  };
}

// 저장된 값이 빠졌거나 잘못됐으면 기본값으로 채운다
function normalizeCard(raw) {
  const card = createCard();
  if (typeof raw.id === 'string' && raw.id) card.id = raw.id;
  for (const key of INPUT_TEXTS) if (typeof raw[key] === 'string') card[key] = raw[key];
  for (const key of ['backgroundColor', 'textColor', 'creditColor', 'outlineCustomColor']) {
    if (isColor(raw[key])) card[key] = raw[key];
  }
  card.outlineOn = raw.outlineOn === true;
  if (CARD.outline.colors.includes(raw.outlineColor)) card.outlineColor = raw.outlineColor;
  if (Number.isFinite(raw.outlineWidth)) {
    card.outlineWidth = clamp(Math.round(raw.outlineWidth), CARD.outline.min, CARD.outline.max);
  }
  const colors = Array.isArray(raw.labelColors) ? raw.labelColors.filter(isColor).slice(0, CARD.maxLabelColors) : [];
  if (colors.length) card.labelColors = colors;
  card.labelOn = raw.labelOn !== false;
  card.font = findFont(raw.font).id;
  // 예전에는 굵게가 모든 글씨에 함께 적용되는 true/false 하나였다
  if (findFont(card.font).bold) {
    for (const name of INPUT_TEXTS) card.bold[name] = raw.bold === true || raw.bold?.[name] === true;
  }
  for (const name of TEXT_FIELDS) {
    const size = raw.textSizes?.[name];
    const { min, max } = CARD.lines[name];
    if (Number.isFinite(size)) card.textSizes[name] = clamp(Math.round(size), min, max);
  }
  if (CARD.textBackdrops.includes(raw.textBackdrop)) card.textBackdrop = raw.textBackdrop;
  card.image = normalizeImage(raw.image);
  card.labelGradient = raw.labelGradient === true && card.labelColors.length > 1;
  return card;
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
