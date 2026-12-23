// 카드 한 장을 그리는 코드. 미리보기와 PNG가 모두 이 함수를 쓴다.
const CARD = {
  width: 775,
  height: 950,
  radius: 30,
  defaultBackgroundColor: '#FFFFFF',
  margin: 40, // 카드 밖으로 번지는 그림자를 담을 여백. 그림자는 이 안에서 끝나야 한다
  borderTypes: ['line', 'shadow'],
  line: { width: 4, color: '#000000' },
  shadow: { blur: 24, offsetY: 8, color: 'rgba(0, 0, 0, 0.35)' },
  labelHeight: 50,
  maxLabelColors: 3,
  defaultLabelColors: ['#FFC100'],
  defaultTextColor: '#000000',
  defaultCreditColor: '#808080',
  // 출처. 라벨이 있으면 라벨 아래, 없으면 카드 모서리의 오른쪽 위에 적는다. top은 라벨이나 카드 위 끝에서 글자 위까지의 거리
  credit: { size: 24, min: 16, max: 40, top: 16, right: 24, maxWidth: 727 },
  // 글씨 테두리. 두께는 큰 글씨의 기본 크기 기준이고, 작은 글씨에서는 비율대로 얇아진다
  // 글씨마다 따로 정한다. 색이 'custom'이면 그 글씨의 customColor를 쓴다
  outline: { colors: ['#FFFFFF', '#000000', 'custom'], customColor: '#FFC100', width: 6, min: 1, max: 10 },
  textMaxWidth: 655, // 좌우 여백 60px씩
  minTextScale: 0.4, // 이보다 작아져야 하면 말줄임표로 자른다
  // 첫 번째가 기본 글꼴. web은 Google Fonts의 이름, bold는 굵은 모양이 따로 있는 글꼴만 켠다.
  // scale과 rise는 유난히 작거나 아래로 처진 글꼴을 다른 글꼴과 맞추는 배율과 올림(글씨 크기에 대한 비율)
  fonts: [
    { id: 'gulim', group: '고딕', name: '굴림체', family: 'GulimChe, "굴림체"' }, // Windows 글꼴. 없는 기기에서는 고운돋움으로 그린다
    { id: 'gowun', group: '고딕', name: '고운돋움', web: 'Gowun Dodum' },
    { id: 'noto', group: '고딕', name: 'Noto Sans KR', web: 'Noto Sans KR', bold: true },
    { id: 'nanumgothic', group: '고딕', name: '나눔고딕', web: 'Nanum Gothic', bold: true },
    { id: 'plex', group: '고딕', name: 'IBM Plex Sans KR', web: 'IBM Plex Sans KR', bold: true },
    { id: 'myeongjo', group: '명조', name: '나눔명조', web: 'Nanum Myeongjo', bold: true },
    { id: 'gowunbatang', group: '명조', name: '고운바탕', web: 'Gowun Batang', bold: true },
    { id: 'notoserif', group: '명조', name: 'Noto Serif KR', web: 'Noto Serif KR', bold: true, scale: 0.96 },
    { id: 'songmyung', group: '명조', name: '송명', web: 'Song Myung' },
    { id: 'blackhan', group: '제목용', name: '검은고딕', web: 'Black Han Sans' },
    { id: 'dohyeon', group: '제목용', name: '도현', web: 'Do Hyeon' },
    { id: 'bagel', group: '제목용', name: '베이글 팻', web: 'Bagel Fat One' },
    { id: 'jua', group: '둥근 글꼴', name: '주아', web: 'Jua' },
    { id: 'dongle', group: '둥근 글꼴', name: '동글', web: 'Dongle', bold: true, scale: 1.1, rise: 0.33 },
    { id: 'pen', group: '손글씨', name: '나눔손글씨 펜', web: 'Nanum Pen Script' },
    { id: 'brush', group: '손글씨', name: '나눔손글씨 붓', web: 'Nanum Brush Script', rise: 0.17 },
    { id: 'gaegu', group: '손글씨', name: '개구', web: 'Gaegu', bold: true, rise: 0.12 },
    { id: 'himelody', group: '손글씨', name: '하이멜로디', web: 'Hi Melody', rise: 0.2 },
    { id: 'gamja', group: '손글씨', name: '감자꽃', web: 'Gamja Flower', rise: 0.1 },
    { id: 'dokdo', group: '손글씨', name: '동해독도', web: 'East Sea Dokdo', scale: 1.25, rise: 0.09 },
  ],
  fallbackFont: 'Gowun Dodum', // 고른 글꼴에 없는 글자를 그린다
  // 글씨 뒤 배경. none: 이미지가 그대로 보임, gradient: 배경색으로 서서히 덮음, cut: 이미지를 글씨 위에서 자름
  textBackdrops: ['none', 'gradient', 'cut'],
  defaultTextBackdrop: 'cut',
  backdropFade: { top: 634, bottom: 830 }, // 그라데이션이 시작하고 완전히 덮는 높이. 카드 아래쪽 1/3(633px부터)을 넘지 않는다
  cutBottom: 715, // cut일 때 이미지를 자르는 높이 (글씨 위)
  imageBox: { x: 40, y: 90, width: 695, height: 585 }, // 처음에 이미지를 맞추는 범위
  // 줄 간격. upper는 작은 글씨와 큰 글씨 사이, lower는 큰 글씨와 아주 작은 글씨 사이.
  // 기본 간격에서 벌리거나(+) 좁힌다(-). 둘 다 가장 넓혀도 글씨가 카드 아래쪽 1/3 안에 있어야 한다
  lineGap: { names: ['upper', 'lower'], default: 0, min: -20, max: 30 },
  // baseline은 기본 크기와 기본 간격일 때의 위치. 실제 위치는 lineBaseline이 정한다
  lines: {
    smallText: { size: 50, min: 30, max: 60, baseline: 777 },
    bigText: { size: 90, min: 50, max: 100, baseline: 872 },
    tinyText: { size: 30, min: 20, max: 36, baseline: 920 },
  },
};

// border: null(없음), 'line'(선), 'shadow'(그림자)
function drawCard(ctx, card, x = 0, y = 0, border = null) {
  ctx.save();
  ctx.translate(x, y);

  if (border === 'shadow') {
    ctx.shadowColor = CARD.shadow.color;
    ctx.shadowBlur = CARD.shadow.blur;
    ctx.shadowOffsetY = CARD.shadow.offsetY;
  }
  ctx.drawImage(drawCardBase(card, border), 0, 0);
  ctx.shadowColor = 'transparent';

  ctx.fillStyle = card.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // 테두리가 옆줄의 글씨를 덮지 않도록 모든 줄의 테두리를 먼저 그린다
  const names = Object.keys(CARD.lines);
  for (const name of names) if (card.outlines[name].on) drawFittedLine(ctx, card, name, { outline: true });
  for (const name of names) drawFittedLine(ctx, card, name);
  drawCredit(ctx, card);

  ctx.restore();
}

// 글씨를 뺀 카드. 다음에 부르면 덮어쓴다.
// 네모나게 겹쳐 그린 뒤 둥근 모양으로 한 번만 자른다. 각각 둥글게 그리면 모서리에 아래의 배경색이 비친다
const baseCtx = Object.assign(document.createElement('canvas'), { width: CARD.width, height: CARD.height }).getContext('2d');

function drawCardBase(card, border) {
  const ctx = baseCtx;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = card.backgroundColor;
  ctx.fillRect(0, 0, CARD.width, CARD.height);
  drawImageArea(ctx, card);
  if (card.labelOn) drawLabel(ctx, card);

  ctx.beginPath();
  ctx.roundRect(0, 0, CARD.width, CARD.height, CARD.radius);
  if (border === 'line') {
    // 바깥쪽 절반은 잘려 나가므로 두 배로 긋는다
    ctx.strokeStyle = CARD.line.color;
    ctx.lineWidth = CARD.line.width * 2;
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = '#000';
  ctx.fill();
  return ctx.canvas;
}

// 여백까지 포함한 카드 한 장을 원래 크기로 그린 캔버스. 다음에 부르면 덮어쓴다.
// 굴림체와 그림자는 축소해서 그리면 모양이 달라지므로, 작은 그림은 이것을 줄여서 만든다.
const bitmapCtx = Object.assign(document.createElement('canvas'), {
  width: CARD.width + CARD.margin * 2,
  height: CARD.height + CARD.margin * 2,
}).getContext('2d');

function drawCardBitmap(card, border = null) {
  bitmapCtx.clearRect(0, 0, bitmapCtx.canvas.width, bitmapCtx.canvas.height);
  drawCard(bitmapCtx, card, CARD.margin, CARD.margin, border);
  return bitmapCtx.canvas;
}

// 위쪽 라벨. 색이 여러 개면 왼쪽부터 같은 폭으로 나누거나, 그라데이션으로 잇는다.
function drawLabel(ctx, card) {
  const colors = card.labelColors;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, CARD.width, CARD.labelHeight);

  if (colors.length === 1) {
    ctx.fillStyle = colors[0];
    ctx.fill();
  } else if (card.labelGradient) {
    const gradient = ctx.createLinearGradient(0, 0, CARD.width, 0);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    ctx.fillStyle = gradient;
    ctx.fill();
  } else {
    ctx.clip();
    const edge = (i) => Math.round((CARD.width * i) / colors.length);
    colors.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(edge(i), 0, edge(i + 1) - edge(i), CARD.labelHeight);
    });
  }
  ctx.restore();
}

const findFont = (id) => (
  isLocalFont(id) ? localFont(id) : CARD.fonts.find((font) => font.id === id) || CARD.fonts[0]
);

const fontFamily = (font) => `${font.family || `"${font.web}"`}, "${CARD.fallbackFont}", sans-serif`;

const fontWeight = (card, name) => (card.bold[name] && findFont(card.font).bold ? 700 : 400);

function fontStyle(card, name, size) {
  const font = findFont(card.font);
  return `${fontWeight(card, name)} ${size * (font.scale || 1)}px ${fontFamily(font)}`;
}

// 기본보다 키운 만큼 위아래 줄을 밀어내 기본 간격에서는 어떤 글꼴도 줄끼리 겹치지 않게 한다.
// 줄 간격은 맨 아랫줄을 그대로 두고 윗줄을 옮겨 조절한다
function lineBaseline(card, name) {
  const grown = (key) => Math.max(0, card.textSizes[key] - CARD.lines[key].size);
  const { baseline } = CARD.lines[name];
  if (name === 'smallText') return baseline - grown('bigText') * 0.9 - grown('smallText') * 0.25 - totalLineGap(card);
  if (name === 'tinyText') return baseline + grown('bigText') * 0.25 + grown('tinyText') * 0.9;
  return baseline - card.lineGaps.lower;
}

// 맨 윗줄이 기본 위치에서 올라간 거리
const totalLineGap = ({ lineGaps }) => lineGaps.upper + lineGaps.lower;

// 폭을 넘는 글씨는 줄이고, 그래도 넘으면 말줄임표로 자른다. ctx.font를 맞춰 두고 그릴 글씨와 크기를 돌려준다
function fitText(ctx, card, name, size, maxWidth) {
  const text = card[name].trim();
  ctx.font = fontStyle(card, name, size);
  const scale = Math.min(1, maxWidth / ctx.measureText(text).width);
  const fittedSize = size * Math.max(scale, CARD.minTextScale);
  ctx.font = fontStyle(card, name, fittedSize);
  if (scale >= CARD.minTextScale) return { text, size: fittedSize };

  const chars = Array.from(text);
  while (chars.length && ctx.measureText(chars.join('') + '…').width > maxWidth) chars.pop();
  return { text: chars.join('') + '…', size: fittedSize };
}

function strokeOutline(ctx, { color, customColor, width }, { text, size }, x, y) {
  ctx.strokeStyle = color === 'custom' ? customColor : color;
  // 선의 안쪽 절반은 글씨에 가려지므로 두 배로 긋는다
  ctx.lineWidth = 2 * Math.max(1, (width * size) / CARD.lines.bigText.size);
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
}

function drawFittedLine(ctx, card, name, { outline = false } = {}) {
  if (!card[name].trim()) return;
  const line = fitText(ctx, card, name, card.textSizes[name], CARD.textMaxWidth);
  const y = lineBaseline(card, name) - line.size * (findFont(card.font).rise || 0);
  if (outline) strokeOutline(ctx, card.outlines[name], line, CARD.width / 2, y);
  else ctx.fillText(line.text, CARD.width / 2, y);
}

function drawCredit(ctx, card) {
  if (!card.creditText.trim()) return;
  const { top, right, maxWidth } = CARD.credit;
  const line = fitText(ctx, card, 'creditText', card.textSizes.creditText, maxWidth);
  // 글꼴마다 글자 높이가 달라, 글자의 위쪽을 기준으로 맞춘다
  const ascent = ctx.measureText('가A').actualBoundingBoxAscent;
  const x = CARD.width - right;
  const y = (card.labelOn ? CARD.labelHeight : 0) + top + ascent;
  ctx.textAlign = 'right';
  if (card.outlines.creditText.on) strokeOutline(ctx, card.outlines.creditText, line, x, y);
  ctx.fillStyle = card.creditColor;
  ctx.fillText(line.text, x, y);
}

// 글꼴마다 정보 파일(CSS)이 따로 있어, 쓰는 글꼴의 것만 불러온다. 실패하면 다음에 다시 시도한다.
const fontSheets = new Map(); // Google Fonts 이름 → 불러오기가 끝나는 Promise

function loadFontSheet(web, bold = false) {
  if (!fontSheets.has(web)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${web.replaceAll(' ', '+')}${bold ? ':wght@400;700' : ''}&display=swap`;
    fontSheets.set(web, new Promise((resolve) => {
      link.addEventListener('load', resolve);
      link.addEventListener('error', () => {
        link.remove();
        fontSheets.delete(web);
        resolve();
      });
    }));
    document.head.append(link);
  }
  return fontSheets.get(web);
}

// 웹 글꼴은 쓰이는 글자만 내려받으므로, 그릴 글자를 넘겨 미리 불러온다.
// 고른 글꼴을 불러오지 못하면 false. 이때는 기기의 기본 글꼴로 그린다.
async function loadCardFonts(card) {
  const font = findFont(card.font);
  await Promise.all([loadFontSheet(CARD.fallbackFont), font.web && loadFontSheet(font.web, font.bold)]);
  const textOf = (names) => names.map((name) => card[name]).join('');
  const load = (family, text, weight = 400) => document.fonts.load(`${weight} 90px "${family}"`, `${text}…`)
    .then((faces) => faces.length > 0, () => false);
  // 굵은 글씨와 보통 글씨는 글꼴 파일이 달라, 쓰는 굵기만 따로 불러온다
  const loadWeight = (weight) => {
    const text = textOf(INPUT_TEXTS.filter((name) => fontWeight(card, name) === weight));
    return font.web && text.trim() ? load(font.web, text, weight) : true;
  };
  const [regular, bold] = await Promise.all([
    loadWeight(400),
    loadWeight(700),
    load(CARD.fallbackFont, textOf(INPUT_TEXTS)),
  ]);
  return font.local ? hasLocalFont(font) : regular && bold;
}
