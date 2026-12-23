// 이용자의 PC에 설치된 글꼴. 카드에는 'local:글꼴 이름'만 저장하므로, 글꼴이 없는 기기에서는 다른 글꼴로 나온다.
const LOCAL_FONT_PREFIX = 'local:';
const LOCAL_FONT_SAMPLE = '가나다 Abc 123';
// 브라우저가 글꼴 목록을 주지 않을 때, 설치되어 있는지 하나씩 확인해 볼 글꼴
const COMMON_FONTS = [
  '맑은 고딕', '바탕', '바탕체', '돋움', '돋움체', '굴림', '궁서', '궁서체', '새굴림', '한컴 고딕', '한컴 바탕', '함초롬돋움', '함초롬바탕',
  'HY견고딕', 'HY견명조', 'HYGothic-Medium', 'HYSinMyeongJo-Medium', 'HYHeadLine-Medium', 'HYPost-Light', 'HYPost-Medium', 'HYGraphic-Medium',
  'HYGungSo-Bold', 'HYPMokGak-Bold', 'HYShortSamul-Medium', 'KoPubBatang Medium', 'KoPubDotum Medium', 'RIDIBatang',
  '휴먼매직체', '휴먼명조', '휴먼모음T', '휴먼아미체', '휴먼엑스포', '휴먼옛체', '휴먼편지체', '휴먼둥근헤드라인', '양재튼튼체B',
  '나눔스퀘어', '나눔스퀘어라운드', '나눔바른고딕', '나눔바른펜', '배달의민족 주아', '배달의민족 도현', '배달의민족 한나체 Pro', '배달의민족 을지로체',
  'Pretendard', 'Apple SD Gothic Neo', 'AppleMyungjo', 'Arial', 'Arial Black', 'Bahnschrift', 'Calibri', 'Cambria', 'Candara',
  'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Franklin Gothic Medium', 'Gabriola', 'Georgia', 'Helvetica Neue', 'Impact',
  'Ink Free', 'Segoe Print', 'Segoe Script', 'Segoe UI', 'Sitka Text', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana',
];

/* ---------- 글꼴 정보 ---------- */

const localFontCache = new Map(); // 카드의 font 값 → 글꼴 정보
const measureCtx = document.createElement('canvas').getContext('2d');

const isLocalFont = (id) => typeof id === 'string' && id.startsWith(LOCAL_FONT_PREFIX) && id.length > LOCAL_FONT_PREFIX.length;

function localFont(id) {
  if (!localFontCache.has(id)) {
    const name = id.slice(LOCAL_FONT_PREFIX.length);
    const family = `"${name.replace(/["\\]/g, '\\$&').replace(/[\u0000-\u001f]/g, ' ')}"`;
    localFontCache.set(id, { id, name, family, bold: true, local: true, ...localFontFit(family) });
  }
  return localFontCache.get(id);
}

// 없는 글꼴은 뒤에 적은 기본 글꼴로 그려지므로, 두 기본 글꼴과 폭을 비교하면 설치되어 있는지 알 수 있다
function hasLocalFont({ family }) {
  const width = (value) => {
    measureCtx.font = `72px ${value}`;
    return measureCtx.measureText('mmmmmlli 가나다라 0123').width;
  };
  return ['monospace', 'serif'].some((base) => width(`${family}, ${base}`) !== width(base));
}

// 글꼴마다 다른 글자 높이를 재서, 줄이 겹치지 않도록 크기(scale)와 높이(rise)를 맞춘다
function localFontFit(family) {
  measureCtx.font = `100px ${family}, "${CARD.fallbackFont}", sans-serif`;
  const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = measureCtx.measureText('한글가마다 Ag');
  const scale = Math.min(1, 105 / (ascent + descent));
  return { scale, rise: Math.max(0, (descent * scale) / 100 - 0.2) };
}

/* ---------- 고르는 창 ---------- */

const localUi = {
  dialog: document.getElementById('localFontDialog'),
  search: document.getElementById('localFontSearch'),
  status: document.getElementById('localFontStatus'),
  list: document.getElementById('localFontList'),
  useName: document.getElementById('useFontName'),
};
let listIsComplete = false; // 설치된 글꼴을 모두 읽었는지. 아니면 이름을 직접 입력할 수 있게 한다

// 글꼴 목록 읽기는 PC용 Chrome과 Edge만 지원하고, 이용자가 허용해야 한다
async function readInstalledFonts() {
  if (!window.queryLocalFonts) return null;
  try {
    const families = new Set((await window.queryLocalFonts()).map((font) => font.family));
    return families.size ? [...families].sort((a, b) => a.localeCompare(b, 'ko')) : null;
  } catch {
    return null;
  }
}

function createLocalFontItem(name) {
  const item = document.createElement('button');
  item.type = 'button';
  item.dataset.name = name;
  item.setAttribute('aria-label', name);
  const sample = document.createElement('span');
  sample.textContent = LOCAL_FONT_SAMPLE;
  sample.style.fontFamily = `${localFont(LOCAL_FONT_PREFIX + name).family}, sans-serif`;
  const label = document.createElement('small');
  label.textContent = name;
  item.append(sample, label);
  return item;
}

function filterLocalFonts() {
  const query = localUi.search.value.trim().toLowerCase();
  localUi.useName.disabled = !query;
  let shown = 0;
  for (const item of localUi.list.children) {
    item.hidden = !item.dataset.name.toLowerCase().includes(query);
    if (!item.hidden) shown += 1;
  }
  const guide = '브라우저가 전체 목록을 주지 않아 자주 쓰는 글꼴만 찾았습니다. 다른 글꼴은 이름을 정확히 입력하고 [이 글꼴 쓰기]를 눌러 주세요.';
  if (listIsComplete) localUi.status.textContent = shown ? `글꼴 ${shown}개` : '찾는 글꼴이 없습니다.';
  else localUi.status.textContent = guide;
}

async function openLocalFonts() {
  localUi.search.value = '';
  localUi.list.replaceChildren();
  localUi.useName.hidden = true;
  localUi.status.textContent = '글꼴 목록을 읽는 중입니다. 브라우저가 물어보면 허용을 눌러 주세요.';
  localUi.dialog.showModal();
  const installed = await readInstalledFonts();
  listIsComplete = Boolean(installed);
  localUi.useName.hidden = listIsComplete;
  const names = installed || COMMON_FONTS.filter((name) => hasLocalFont(localFont(LOCAL_FONT_PREFIX + name)));
  localUi.list.replaceChildren(...names.map(createLocalFontItem));
  for (const item of localUi.list.children) {
    item.setAttribute('aria-pressed', String(LOCAL_FONT_PREFIX + item.dataset.name === selectedCard().font));
  }
  filterLocalFonts();
  localUi.list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center' });
}

function useLocalFont(name) {
  const card = selectedCard();
  card.font = LOCAL_FONT_PREFIX + name;
  showFontSettings(card);
  cardEdited(card);
  localUi.dialog.close();
}

function useTypedFont() {
  const name = localUi.search.value.trim();
  if (!name) return;
  if (hasLocalFont(localFont(LOCAL_FONT_PREFIX + name))) useLocalFont(name);
  else localUi.status.textContent = `'${name}' 글꼴을 찾을 수 없습니다. 이름을 확인해 주세요.`;
}

localUi.search.addEventListener('input', filterLocalFonts);
localUi.search.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  const first = [...localUi.list.children].find((item) => !item.hidden);
  if (first) first.focus();
  else if (!listIsComplete) useTypedFont();
});
localUi.useName.addEventListener('click', useTypedFont);
localUi.list.addEventListener('click', (e) => {
  const item = e.target.closest('button');
  if (item) useLocalFont(item.dataset.name);
});
document.getElementById('closeLocalFonts').addEventListener('click', () => localUi.dialog.close());
