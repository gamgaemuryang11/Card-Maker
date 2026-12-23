// 모든 카드를 격자로 배열해 PNG 한 장으로 만든다
const SHEET = {
  // PNG에 들어가는 카드 크기. 카드는 CARD의 크기(775×950)로 그린 뒤 이 크기로 줄인다
  cardWidth: 600,
  cardHeight: 735,
  maxSpace: 400, // 카드 사이 간격과 바깥 여백의 최댓값
  maxColumns: 10,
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
  share: document.getElementById('sharePng'),
  close: document.getElementById('closeExport'),
};

exportUi.form.elements.columns.max = SHEET.maxColumns;
for (const name of ['gap', 'margin']) exportUi.form.elements[name].max = SHEET.maxSpace;

/* ---------- 배열과 그리기 ---------- */

function sheetLayout(count, { columns, gap, margin }) {
  const usedColumns = Math.min(columns, count); // 카드가 열 수보다 적으면 빈칸을 남기지 않는다
  const rows = Math.ceil(count / usedColumns);
  return {
    columns: usedColumns,
    rows,
    width: usedColumns * (SHEET.cardWidth + gap) - gap + margin * 2,
    height: rows * (SHEET.cardHeight + gap) - gap + margin * 2,
  };
}

function safeScale({ width, height }) {
  return Math.min(1, SHEET.maxSide / Math.max(width, height), Math.sqrt(SHEET.maxArea / (width * height)));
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
  const drawCards = (cardBorder) => sheetCards.forEach((card, i) => {
    const x = margin + (i % layout.columns) * (SHEET.cardWidth + gap);
    const y = margin + Math.floor(i / layout.columns) * (SHEET.cardHeight + gap);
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

let missingFonts = 0; // 고른 글꼴을 불러오지 못한 카드 수
let shareFile = null; // 공유하려고 만들어 둔 PNG. 설정을 바꾸면 버린다
let exportRevision = 0; // 설정을 바꾸거나 창을 다시 열 때마다 늘어난다. 만드는 중인 PNG가 낡았는지 알아본다

function discardShareFile() {
  shareFile = null;
  exportRevision += 1;
}

// 연결이 느려도 저장이 막히지 않도록 글꼴은 정해진 시간까지만 기다린다
async function prepareFonts() {
  const timeout = new Promise((resolve) => setTimeout(resolve, 10_000, false));
  const loaded = await Promise.all(cards.map((card) => Promise.race([loadCardFonts(card), timeout])));
  missingFonts = loaded.filter((ok) => !ok).length;
}

const missingFontNote = () => (missingFonts ? `글꼴을 불러오지 못한 카드 ${missingFonts}장은 다른 글꼴로 나옵니다.` : '');

const toSpace = (value) => clamp(Math.round(Number(value)) || 0, 0, SHEET.maxSpace);

function readExportOptions() {
  const { columns, gap, margin, transparent, sheetColor, borderOn, borderType } = exportUi.form.elements;
  return {
    columns: clamp(Math.round(Number(columns.value)) || 1, 1, SHEET.maxColumns),
    gap: toSpace(gap.value),
    margin: toSpace(margin.value),
    background: transparent.checked ? null : sheetColor.value,
    border: borderOn.checked ? borderType.value : null,
  };
}

function restoreExportOptions() {
  try {
    const saved = JSON.parse(localStorage.getItem(EXPORT_KEY));
    if (!saved) return;
    const { columns, transparent, sheetColor, borderOn, borderType } = exportUi.form.elements;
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
  const { columns, gap, margin } = readExportOptions();
  try {
    localStorage.setItem(EXPORT_KEY, JSON.stringify({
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
  const options = readExportOptions();
  const layout = sheetLayout(cards.length, options);
  const scale = safeScale(layout);
  drawSheet(exportUi.preview, cards, options, Math.min(1, SHEET.previewSide / Math.max(layout.width, layout.height)));
  exportUi.preview.setAttribute('aria-label', `카드 ${cards.length}장을 ${layout.columns}열로 배열한 미리보기`);
  exportUi.form.elements.sheetColor.disabled = !options.background;
  document.getElementById('borderTypes').hidden = !options.border;

  const size = `${Math.floor(layout.width * scale)} × ${Math.floor(layout.height * scale)}px`;
  exportUi.info.textContent = `카드 ${cards.length}장 · ${layout.columns}열 ${layout.rows}줄 · ${size}`;
  const notes = [];
  if (scale < 1) notes.push(`크기 한계를 넘어 원본의 ${Math.round(scale * 100)}%로 줄여 저장합니다.`);
  if (options.border === 'shadow' && options.margin < SHADOW_REACH) notes.push(`바깥 여백이 ${SHADOW_REACH}px보다 좁아 가장자리 그림자가 잘립니다.`);
  const missing = cards.filter((card) => card.image && !findImage(card)).length;
  if (missing) notes.push(`이미지를 찾을 수 없는 카드가 ${missing}장 있습니다.`);
  if (missingFonts) notes.push(missingFontNote());
  setExportStatus(notes.join(' '), missing > 0 || missingFonts > 0);
}

document.getElementById('openExport').addEventListener('click', async () => {
  discardShareFile();
  exportUi.dialog.showModal();
  if (isTouchDevice) exportUi.save.focus(); // 숫자 칸에 초점이 가면 키보드가 화면을 가린다
  renderSheetPreview();
  await Promise.all([loadImages(cards), prepareFonts()]);
  if (exportUi.dialog.open) renderSheetPreview();
});

exportUi.close.addEventListener('click', () => exportUi.dialog.close());

let previewFrame = 0;
exportUi.form.addEventListener('input', () => {
  discardShareFile();
  saveExportOptions();
  cancelAnimationFrame(previewFrame);
  previewFrame = requestAnimationFrame(renderSheetPreview);
});
// 범위를 벗어난 숫자는 입력을 마치면 맞는 값으로 바꿔 보여준다
for (const name of ['columns', 'gap', 'margin']) {
  exportUi.form.elements[name].addEventListener('change', (e) => {
    e.target.value = readExportOptions()[name];
  });
}

// PNG를 만들어 use(png, 파일 이름, 만드는 동안 설정이 바뀌었는지)에 넘기고, 그동안 버튼을 막는다
async function withPng(use) {
  exportUi.save.disabled = true;
  exportUi.share.disabled = true;
  setExportStatus('PNG를 만드는 중입니다.');
  await new Promise((resolve) => setTimeout(resolve, 30)); // 안내 문구가 먼저 보이게 한다
  try {
    await prepareFonts();
    const revision = exportRevision;
    const png = await createPng(cards, readExportOptions());
    await use(png, `카드_${fileTimestamp()}.png`, revision !== exportRevision);
  } catch (error) {
    setExportStatus(error.message, true);
  } finally {
    exportUi.save.disabled = false;
    exportUi.share.disabled = false;
  }
}

exportUi.form.addEventListener('submit', (e) => {
  e.preventDefault();
  withPng(({ blob, width, height }, name) => {
    downloadFile(blob, name);
    setExportStatus(`저장했습니다. ${width} × ${height}px, ${(blob.size / 1024 / 1024).toFixed(1)}MB ${missingFontNote()}`, missingFonts > 0);
  });
});

/* ---------- 휴대폰에서 공유 ---------- */

async function sharePng() {
  try {
    await navigator.share({ files: [shareFile] });
    setExportStatus(missingFontNote(), missingFonts > 0);
  } catch (error) {
    if (error.name === 'AbortError') setExportStatus(''); // 이용자가 공유 창을 닫음
    // PNG를 만드는 데 오래 걸리면 브라우저가 공유 창을 바로 열어 주지 않는다
    else if (error.name === 'NotAllowedError') setExportStatus('PNG가 준비됐습니다. 공유를 한 번 더 눌러 주세요.');
    else setExportStatus('공유하지 못했습니다. PNG 저장을 이용해 주세요.', true);
  }
}

exportUi.share.hidden = !isTouchDevice || !navigator.canShare?.({ files: [new File([''], 'card.png', { type: 'image/png' })] });
exportUi.share.addEventListener('click', () => {
  if (shareFile) {
    sharePng();
    return;
  }
  withPng(({ blob }, name, changed) => {
    if (changed) {
      setExportStatus('만드는 동안 설정이 바뀌었습니다. 공유를 다시 눌러 주세요.');
      return;
    }
    shareFile = new File([blob], name, { type: 'image/png' });
    return sharePng();
  });
});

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
