const form = document.getElementById('editor');
const canvas = document.getElementById('preview');
const ctx = canvas.getContext('2d');
canvas.width = CARD.width + CARD.margin * 2;
canvas.height = CARD.height + CARD.margin * 2;

const DEFAULT_COLORS = {
  backgroundColor: CARD.defaultBackgroundColor,
  textColor: CARD.defaultTextColor,
  creditColor: CARD.defaultCreditColor,
};
// 색을 추가할 때 처음 제안하는 색
const LABEL_SUGGESTIONS = ['#FFC100', '#FF7A59', '#3D8BD4'];

const labelList = document.getElementById('labelColors');
const addLabelButton = document.getElementById('addLabelColor');
const gradientInput = form.elements.labelGradient;

const stored = loadCards();
let cards = stored || [createCard({ smallText: '작은  정보  글씨', bigText: '큰  정보  글씨', tinyText: '아주  작은  정보  글씨' })];
let selectedId = cards[0].id;

const indexOfCard = (id) => cards.findIndex((card) => card.id === id);
const selectedCard = () => cards[indexOfCard(selectedId)];
const cardName = (card) => card.bigText.trim() || card.smallText.trim() || card.tinyText.trim() || '빈 카드';

/* ---------- 그리기 ---------- */

function renderPreview() {
  const card = selectedCard();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawCard(ctx, card, CARD.margin, CARD.margin);
  canvas.setAttribute('aria-label', `카드 미리보기: ${INPUT_TEXTS.map((name) => card[name]).join(' ')}`);
}

function renderAll() {
  renderPreview();
  cards.forEach(renderThumb);
}

/* ---------- 저장 ---------- */

function save() {
  const saved = saveCards(cards);
  const status = document.getElementById('saveStatus');
  status.textContent = saved ? '자동 저장됨' : '저장하지 못했습니다. 브라우저의 저장 공간이나 시크릿 모드를 확인하세요.';
  status.classList.toggle('error', !saved);
}

// 다른 탭에서 카드를 고치면 이 탭도 따라간다
window.addEventListener('storage', (e) => {
  if (e.key !== STORE_KEY) return;
  const loaded = loadCards();
  if (!loaded) return;
  const index = Math.max(0, indexOfCard(selectedId));
  endDrag();
  cards = loaded;
  if (indexOfCard(selectedId) < 0) selectedId = cards[Math.min(index, cards.length - 1)].id;
  setRemoved(null);
  showSelected();
  renderList({ redraw: true });
  showImages();
  showFonts();
  syncTextDialog();
});

/* ---------- 편집 ---------- */

// 선택한 카드의 값을 입력칸에 채운다
function showSelected() {
  const card = selectedCard();
  for (const name of [...INPUT_TEXTS, ...Object.keys(DEFAULT_COLORS)]) {
    form.elements[name].value = card[name];
  }
  gradientInput.checked = card.labelGradient;
  showLabelState(card);
  showFontSettings(card);
  renderColorValues();
  renderLabelInputs();
  renderImageControls();
  resetImageStatus();
  renderPreview();
}

function renderColorValues() {
  for (const name of Object.keys(DEFAULT_COLORS)) {
    document.getElementById(`${name}Value`).textContent = selectedCard()[name].toUpperCase();
  }
}

function showLabelState(card) {
  form.elements.labelOn.checked = card.labelOn;
  document.getElementById('labelSettings').hidden = !card.labelOn;
}

// 입력칸의 값을 선택한 카드에 반영한다. 라벨 색은 각 입력칸이, 라벨 표시와 글씨 뒤 배경, 이미지 크기는 imageEditor.js가 반영한다.
function applyForm() {
  const card = selectedCard();
  for (const name of [...INPUT_TEXTS, ...Object.keys(DEFAULT_COLORS)]) {
    card[name] = form.elements[name].value;
  }
  card.labelGradient = gradientInput.checked;
  showLabelState(card);
  card.font = form.elements.font.value;
  const hasBold = Boolean(findFont(card.font).bold);
  for (const name of INPUT_TEXTS) card.bold[name] = hasBold && fontUi.bold[name].checked;
  for (const name of TEXT_FIELDS) card.textSizes[name] = Number(fontUi.sizes[name].value);
  card.outlineOn = fontUi.outlineOn.checked;
  card.outlineColor = fontUi.outlineColor.value;
  card.outlineCustomColor = fontUi.outlineCustomColor.value;
  card.outlineWidth = Number(fontUi.outlineWidth.value);
  showFontSettings(card);
  renderColorValues();
  cardEdited(card);
}

// 카드 내용이 바뀌면 화면을 다시 그리고 저장한다
function cardEdited(card) {
  const draw = () => {
    if (!cards.includes(card)) return;
    renderThumb(card);
    if (card.id === selectedId) renderPreview();
  };
  draw();
  if (card.id === selectedId) renderImageControls();
  loadCardFonts(card).then(draw);
  save();
}

// 색 개수가 바뀔 때만 다시 만든다. 색을 고르는 중에 다시 만들면 색 선택 창이 닫힌다.
function renderLabelInputs() {
  const { labelColors } = selectedCard();
  labelList.replaceChildren(...labelColors.map((color, i) => {
    const item = document.createElement('div');
    item.className = 'label-color';

    const input = document.createElement('input');
    input.type = 'color';
    input.value = color.toLowerCase();
    input.setAttribute('aria-label', `라벨 색 ${i + 1}`);
    const value = document.createElement('output');
    value.textContent = color.toUpperCase();
    input.addEventListener('input', () => {
      labelColors[i] = input.value;
      value.textContent = input.value.toUpperCase();
    });
    item.append(input, value);

    if (labelColors.length > 1) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '삭제';
      remove.setAttribute('aria-label', `라벨 색 ${i + 1} 삭제`);
      remove.addEventListener('click', () => {
        labelColors.splice(i, 1);
        labelColorsChanged();
        labelList.querySelectorAll('input')[Math.min(i, labelColors.length - 1)].focus();
      });
      item.append(remove);
    }
    return item;
  }));

  addLabelButton.disabled = labelColors.length >= CARD.maxLabelColors;
  const canGradient = labelColors.length > 1;
  gradientInput.disabled = !canGradient;
  if (!canGradient) gradientInput.checked = false;
  document.getElementById('gradientHint').hidden = canGradient;
}

function labelColorsChanged() {
  renderLabelInputs();
  applyForm();
}

addLabelButton.addEventListener('click', () => {
  const { labelColors } = selectedCard();
  if (labelColors.length >= CARD.maxLabelColors) return;
  const used = labelColors.map((color) => color.toUpperCase());
  labelColors.push(LABEL_SUGGESTIONS.find((color) => !used.includes(color)));
  labelColorsChanged();
  labelList.lastElementChild.querySelector('input').focus();
});

document.getElementById('resetLabel').addEventListener('click', () => {
  selectedCard().labelColors = [...CARD.defaultLabelColors];
  labelColorsChanged();
});

form.addEventListener('input', applyForm);
form.addEventListener('submit', (e) => e.preventDefault());
for (const button of form.querySelectorAll('[data-reset]')) {
  button.addEventListener('click', () => {
    const name = button.dataset.reset;
    form.elements[name].value = DEFAULT_COLORS[name];
    applyForm();
  });
}
