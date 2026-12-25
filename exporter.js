// 카드를 격자로 배열해 PNG 한 장으로 만들거나, 한 장씩 따로 PNG로 만든다
const SHEET = {
  modes: ['sheet', 'selected', 'each'], // 모든 카드를 한 장으로, 선택한 카드만, 카드마다 따로
  downloadGap: 300, // 여러 파일을 쉬지 않고 내려받으면 브라우저가 일부를 빠뜨릴 수 있어 두는 간격(ms)
  // PNG에 들어가는 카드 크기. 카드는 CARD의 크기(775×950)로 그린 뒤 이 크기로 줄인다
  cardWidth: 600,
  cardHeight: 735,
  maxSpace: 400, // 카드 사이 간격과 바깥 여백의 최댓값
  maxColumns: 10,
  // 카드 위쪽에 넣는 제목. sidePadding은 바깥 여백이 이보다 좁을 때도 좌우에 남기는 폭
  title: { size: 60, min: 30, max: 120, sidePadding: 20, aligns: ['left', 'center', 'right'] },
  // 브라우저가 한 번에 만들 수 있는 이미지 크기에는 한계가 있어, 넘으면 전체를 줄인다
  maxSide: 16384,
  maxArea: 100_000_000,
  previewSide: 1400,
};
const EXPORT_KEY = 'card-maker-export';
const CARD_SCALE = { x: SHEET.cardWidth / CARD.width, y: SHEET.cardHeight / CARD.height };
const SHADOW_REACH = Math.ceil((CARD.shadow.blur + CARD.shadow.offsetY) * CARD_SCALE.y); // 그림자가 카드 밖으로 번지는 거리

const exportUi = {
  dialog: document.getElementById('exportDialog'),
  form: document.getElementById('exportForm'),
  preview: document.getElementById('sheetPreview'),
  info: document.getElementById('sheetInfo'),
  status: document.getElementById('exportStatus'),
  save: document.getElementById('savePng'),
  close: document.getElementById('closeExport'),
  sheetOnly: document.querySelectorAll('#exportForm .sheet-only'),
  titleSettings: document.getElementById('titleSettings'),
  titleSizeValue: document.getElementById('titleSizeValue'),
};

exportUi.form.elements.columns.max = SHEET.maxColumns;
for (const name of ['gap', 'margin']) exportUi.form.elements[name].max = SHEET.maxSpace;
Object.assign(exportUi.form.elements.titleSize, { min: SHEET.title.min, max: SHEET.title.max, value: SHEET.title.size });

/* ---------- 배열과 그리기 ---------- */

// 제목이 차지하는 높이. 카드와의 사이도 포함한다
const titleHeight = ({ title, titleSize }) => (title ? Math.round(titleSize * 1.3) + Math.round(titleSize * 0.4) : 0);

function sheetLayout(count, options) {
  const { columns, gap, margin } = options;
  const usedColumns = Math.min(columns, count); // 카드가 열 수보다 적으면 빈칸을 남기지 않는다
  const rows = Math.ceil(count / usedColumns);
  return {
    columns: usedColumns,
    rows,
    width: usedColumns * (SHEET.cardWidth + gap) - gap + margin * 2,
    height: titleHeight(options) + rows * (SHEET.cardHeight + gap) - gap + margin * 2,
  };
}

function safeScale({ width, height }) {
  return Math.min(1, SHEET.maxSide / Math.max(width, height), Math.sqrt(SHEET.maxArea / (width * height)));
}

// 제목은 첫 번째 카드의 글꼴로 그린다. 글꼴을 불러오고 폭을 맞추는 함수를 함께 쓰도록 카드 모양으로 만든다
function titleCard(title, firstCard) {
  const card = createCard({ bigText: title, font: firstCard.font });
  card.bold.bigText = true;
  return card;
}

// 카드처럼 원래 크기로 그린 뒤 줄여야 어떤 배율에서도 모양이 같다
function drawTitle(sheetCtx, firstCard, options, layout, scale) {
  const { title, titleSize, titleColor, titleAlign, margin } = options;
  const strip = document.createElement('canvas');
  strip.width = layout.width;
  strip.height = Math.round(titleSize * 1.3);
  const stripCtx = strip.getContext('2d');
  const side = Math.max(margin, SHEET.title.sidePadding);
  const line = fitText(stripCtx, titleCard(title, firstCard), 'bigText', titleSize, layout.width - side * 2);
  // 글꼴마다 글자 높이가 달라, 글자의 가운데를 기준으로 맞춘다
  const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = stripCtx.measureText('가Ag');
  stripCtx.fillStyle = titleColor;
  stripCtx.textAlign = titleAlign;
  const x = { left: side, center: layout.width / 2, right: layout.width - side }[titleAlign];
  stripCtx.fillText(line.text, x, (strip.height + ascent - descent) / 2);
  sheetCtx.drawImage(strip, 0, margin * scale, strip.width * scale, strip.height * scale);
}

// background가 null이면 투명
function drawSheet(target, sheetCards, options, scale) {
  const { background, border, gap, margin } = options;
  const layout = sheetLayout(sheetCards.length, options);
  target.width = Math.floor(layout.width * scale);
  target.height = Math.floor(layout.height * scale);
  const sheetCtx = target.getContext('2d');
  if (!canDraw(sheetCtx)) return false;

  if (background) {
    sheetCtx.fillStyle = background;
    sheetCtx.fillRect(0, 0, target.width, target.height);
  }
  sheetCtx.imageSmoothingQuality = 'high';
  if (options.title) drawTitle(sheetCtx, sheetCards[0], options, layout, scale);
  const top = margin + titleHeight(options);
  const drawCards = (cardBorder) => sheetCards.forEach((card, i) => {
    const x = margin + (i % layout.columns) * (SHEET.cardWidth + gap);
    const y = top + Math.floor(i / layout.columns) * (SHEET.cardHeight + gap);
    const bitmap = drawCardBitmap(card, cardBorder);
    sheetCtx.drawImage(
      bitmap,
      (x - CARD.margin * CARD_SCALE.x) * scale,
      (y - CARD.margin * CARD_SCALE.y) * scale,
      bitmap.width * CARD_SCALE.x * scale,
      bitmap.height * CARD_SCALE.y * scale,
    );
  });
  drawCards(border);
  // 간격이 좁으면 그림자가 옆 카드를 덮으므로, 카드를 그 위에 한 번 더 그린다
  if (border === 'shadow' && gap < SHADOW_REACH) drawCards(null);
  return true;
}

// 한계를 넘은 캔버스는 오류 없이 빈 그림이 되므로, 끝 점을 찍어 보고 확인한다
function canDraw(sheetCtx) {
  const { width, height } = sheetCtx.canvas;
  try {
    sheetCtx.fillStyle = '#000';
    sheetCtx.fillRect(width - 1, height - 1, 1, 1);
    const drawn = sheetCtx.getImageData(width - 1, height - 1, 1, 1).data[3] === 255;
    sheetCtx.clearRect(width - 1, height - 1, 1, 1);
    return drawn;
  } catch {
    return false;
  }
}

async function createPng(sheetCards, options) {
  const target = document.createElement('canvas');
  let scale = safeScale(sheetLayout(sheetCards.length, options));
  // 기기에 따라 한계가 더 작을 수 있어, 실패하면 줄여서 다시 시도한다
  for (let attempt = 0; attempt < 6; attempt += 1, scale *= 0.7) {
    if (!drawSheet(target, sheetCards, options, scale)) continue;
    const blob = await new Promise((resolve) => target.toBlob(resolve, 'image/png'));
    if (blob) return { blob, width: target.width, height: target.height };
  }
  throw new Error('PNG를 만들지 못했습니다. 카드 수를 줄이거나 다른 브라우저에서 시도해 주세요.');
}

/* ---------- 설정 창 ---------- */

let missingFontCards = []; // 고른 글꼴을 불러오지 못한 카드

// 연결이 느려도 저장이 막히지 않도록 글꼴은 정해진 시간까지만 기다린다
async function prepareFonts() {
  const timeout = new Promise((resolve) => setTimeout(resolve, 10_000, false));
  const { title } = readExportOptions();
  const [loaded] = await Promise.all([
    Promise.all(cards.map((card) => Promise.race([loadCardFonts(card), timeout]))),
    title && Promise.race([loadCardFonts(titleCard(title, cards[0])), timeout]),
  ]);
  missingFontCards = cards.filter((card, i) => loaded[i] === false);
}

// 저장할 카드
const exportCards = () => (readExportOptions().mode === 'selected' ? [selectedCard()] : [...cards]);

function missingFontNote() {
  const count = exportCards().filter((card) => missingFontCards.includes(card)).length;
  return count ? `글꼴을 불러오지 못한 카드 ${count}장은 다른 글꼴로 나옵니다.` : '';
}

const toSpace = (value) => clamp(Math.round(Number(value)) || 0, 0, SHEET.maxSpace);

function readExportOptions() {
  const {
    mode, title, titleSize, titleColor, titleAlign, columns, gap, margin, transparent, sheetColor, borderOn, borderType,
  } = exportUi.form.elements;
  return {
    mode: mode.value,
    title: title.value.trim(),
    titleSize: Number(titleSize.value),
    titleColor: titleColor.value,
    titleAlign: titleAlign.value,
    columns: clamp(Math.round(Number(columns.value)) || 1, 1, SHEET.maxColumns),
    gap: toSpace(gap.value),
    margin: toSpace(margin.value),
    background: transparent.checked ? null : sheetColor.value,
    border: borderOn.checked ? borderType.value : null,
  };
}

// 한 장씩 저장할 때는 제목을 넣지 않는다
function readDrawOptions() {
  const options = readExportOptions();
  return options.mode === 'sheet' ? options : { ...options, title: '' };
}

function restoreExportOptions() {
  try {
    const saved = JSON.parse(localStorage.getItem(EXPORT_KEY));
    if (!saved) return;
    const {
      mode, title, titleSize, titleColor, titleAlign, columns, transparent, sheetColor, borderOn, borderType,
    } = exportUi.form.elements;
    if (SHEET.modes.includes(saved.mode)) mode.value = saved.mode;
    if (typeof saved.title === 'string') title.value = saved.title;
    if (Number.isInteger(saved.titleSize)) titleSize.value = clamp(saved.titleSize, SHEET.title.min, SHEET.title.max);
    if (isColor(saved.titleColor)) titleColor.value = saved.titleColor;
    if (SHEET.title.aligns.includes(saved.titleAlign)) titleAlign.value = saved.titleAlign;
    if (Number.isInteger(saved.columns)) columns.value = clamp(saved.columns, 1, SHEET.maxColumns);
    for (const name of ['gap', 'margin']) {
      if (Number.isInteger(saved[name])) exportUi.form.elements[name].value = toSpace(saved[name]);
    }
    transparent.checked = saved.transparent === true;
    if (isColor(saved.sheetColor)) sheetColor.value = saved.sheetColor;
    borderOn.checked = saved.borderOn === true;
    if (CARD.borderTypes.includes(saved.borderType)) borderType.value = saved.borderType;
  } catch { /* 기본 설정 사용 */ }
}

function saveExportOptions() {
  const { transparent, sheetColor, borderOn, borderType } = exportUi.form.elements;
  const { mode, title, titleSize, titleColor, titleAlign, columns, gap, margin } = readExportOptions();
  try {
    localStorage.setItem(EXPORT_KEY, JSON.stringify({
      mode,
      title,
      titleSize,
      titleColor,
      titleAlign,
      columns,
      gap,
      margin,
      transparent: transparent.checked,
      sheetColor: sheetColor.value,
      borderOn: borderOn.checked,
      borderType: borderType.value,
    }));
  } catch { /* 설정을 기억하지 못할 뿐 저장에는 영향이 없다 */ }
}

function setExportStatus(text, isError = false) {
  exportUi.status.textContent = text;
  exportUi.status.classList.toggle('error', isError);
}

function renderSheetPreview() {
  const options = readDrawOptions();
  const isSheet = options.mode === 'sheet';
  const targets = exportCards();
  // 한 장씩 저장할 때는 선택한 카드로 모양을 보여준다
  const shown = isSheet ? targets : [selectedCard()];
  const layout = sheetLayout(shown.length, options);
  const scale = safeScale(layout);
  drawSheet(exportUi.preview, shown, options, Math.min(1, SHEET.previewSide / Math.max(layout.width, layout.height)));
  const titleNote = options.title ? `제목 '${options.title}', ` : '';
  exportUi.preview.setAttribute('aria-label', isSheet
    ? `${titleNote}카드 ${cards.length}장을 ${layout.columns}열로 배열한 미리보기`
    : `${cards.indexOf(selectedCard()) + 1}번 카드 미리보기`);
  exportUi.sheetOnly.forEach((el) => { el.hidden = !isSheet; });
  exportUi.save.textContent = options.mode === 'each' ? `PNG ${targets.length}개 저장` : 'PNG 저장';
  exportUi.titleSettings.hidden = !options.title;
  exportUi.titleSizeValue.textContent = options.titleSize;
  exportUi.form.elements.sheetColor.disabled = !options.background;
  document.getElementById('borderTypes').hidden = !options.border;

  const size = `${Math.floor(layout.width * scale)} × ${Math.floor(layout.height * scale)}px`;
  exportUi.info.textContent = {
    sheet: `카드 ${cards.length}장 · ${layout.columns}열 ${layout.rows}줄 · ${size}`,
    selected: `${cards.indexOf(selectedCard()) + 1}번 카드 · ${size}`,
    each: `파일 ${targets.length}개 · 한 장에 ${size}`,
  }[options.mode];
  const notes = [];
  if (scale < 1) notes.push(`크기 한계를 넘어 원본의 ${Math.round(scale * 100)}%로 줄여 저장합니다.`);
  if (options.border === 'shadow' && options.margin < SHADOW_REACH) notes.push(`바깥 여백이 ${SHADOW_REACH}px보다 좁아 가장자리 그림자가 잘립니다.`);
  const missing = targets.filter((card) => card.image && !findImage(card)).length;
  if (missing) notes.push(`이미지를 찾을 수 없는 카드가 ${missing}장 있습니다.`);
  const fontNote = missingFontNote();
  if (fontNote) notes.push(fontNote);
  setExportStatus(notes.join(' '), missing > 0 || fontNote !== '');
}

document.getElementById('openExport').addEventListener('click', async () => {
  exportUi.dialog.showModal();
  if (isTouchDevice) exportUi.save.focus(); // 숫자 칸에 초점이 가면 키보드가 화면을 가린다
  renderSheetPreview();
  await Promise.all([loadImages(cards), prepareFonts()]);
  if (exportUi.dialog.open) renderSheetPreview();
});

exportUi.close.addEventListener('click', () => exportUi.dialog.close());

let previewFrame = 0;
function updateSheetPreview() {
  cancelAnimationFrame(previewFrame);
  previewFrame = requestAnimationFrame(renderSheetPreview);
}
exportUi.form.addEventListener('input', () => {
  saveExportOptions();
  updateSheetPreview();
});
// 웹 글꼴은 쓰인 글자만 내려받으므로, 새로 쓴 글자를 불러온 뒤 다시 그린다
exportUi.form.elements.title.addEventListener('input', async () => {
  const { title } = readExportOptions();
  if (!title) return;
  await loadCardFonts(titleCard(title, cards[0]));
  if (exportUi.dialog.open) updateSheetPreview();
});
// 제목을 쓰다가 Enter를 눌러도 바로 저장되지 않게 한다
exportUi.form.elements.title.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') e.preventDefault();
});
// 범위를 벗어난 숫자는 입력을 마치면 맞는 값으로 바꿔 보여준다
for (const name of ['columns', 'gap', 'margin']) {
  exportUi.form.elements[name].addEventListener('change', (e) => {
    e.target.value = readExportOptions()[name];
  });
}

exportUi.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  exportUi.save.disabled = true;
  setExportStatus('PNG를 만드는 중입니다.');
  await new Promise((resolve) => setTimeout(resolve, 30)); // 안내 문구가 먼저 보이게 한다
  try {
    await prepareFonts();
    if (readExportOptions().mode === 'each') await saveEachCard();
    else await saveOnePng();
  } catch (error) {
    setExportStatus(error.message, true);
  } finally {
    exportUi.save.disabled = false;
  }
});

async function saveOnePng() {
  const options = readDrawOptions();
  const targets = exportCards();
  const number = options.mode === 'selected' ? `_${cardNumber(targets[0])}` : '';
  const { blob, width, height } = await createPng(targets, options);
  downloadFile(blob, `카드_${fileTimestamp()}${number}.png`);
  const fontNote = missingFontNote();
  setExportStatus(`저장했습니다. ${width} × ${height}px, ${(blob.size / 1024 / 1024).toFixed(1)}MB ${fontNote}`, fontNote !== '');
}

async function saveEachCard() {
  const options = readDrawOptions();
  const targets = exportCards();
  const fontNote = missingFontNote();
  const time = fileTimestamp();
  for (const [i, card] of targets.entries()) {
    if (!exportUi.dialog.open) return; // 창을 닫으면 남은 카드는 저장하지 않는다
    setExportStatus(`${targets.length}장 중 ${i + 1}장째 저장하는 중입니다. 창을 닫으면 멈춥니다.`);
    const { blob } = await createPng([card], options);
    downloadFile(blob, `카드_${time}_${cardNumber(card)}.png`);
    await new Promise((resolve) => setTimeout(resolve, SHEET.downloadGap));
  }
  setExportStatus(`파일 ${targets.length}개를 저장했습니다. 브라우저가 여러 파일 다운로드를 물으면 허용해 주세요. ${fontNote}`, fontNote !== '');
}

// 파일 이름에 붙이는 카드 번호. 이름순으로 정렬해도 카드 순서와 같도록 자릿수를 맞춘다
const cardNumber = (card) => String(cards.indexOf(card) + 1).padStart(Math.max(2, String(cards.length).length), '0');

function downloadFile(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

function fileTimestamp() {
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}_${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
}

restoreExportOptions();
