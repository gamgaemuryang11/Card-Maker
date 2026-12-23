const form = document.getElementById('editor');
const canvas = document.getElementById('preview');
const ctx = canvas.getContext('2d');
canvas.width = CARD.width + CARD.margin * 2;
canvas.height = CARD.height + CARD.margin * 2;

const DEFAULT_COLORS = {
  backgroundColor: CARD.defaultBackgroundColor,
  textColor: CARD.defaultTextColor,
};
// 색을 추가할 때 처음 제안하는 색
const LABEL_SUGGESTIONS = ['#FFC100', '#FF7A59', '#3D8BD4'];
const THUMB_SCALE = 0.29; // 화면에는 이 절반 크기로 보여 고해상도 화면에서도 선명하다

const labelList = document.getElementById('labelColors');
const addLabelButton = document.getElementById('addLabelColor');
const gradientInput = form.elements.labelGradient;
const cardList = document.getElementById('cardList');
const cardButtons = {
  add: document.getElementById('addCard'),
  remove: document.getElementById('removeCard'),
  prev: document.getElementById('moveCardPrev'),
  next: document.getElementById('moveCardNext'),
};
const fontUi = {
  picker: document.getElementById('fontPicker'),
  current: document.querySelector('#fontPicker summary'),
  list: document.getElementById('fontList'),
  bold: form.elements.bold,
  boldHint: document.getElementById('boldHint'),
  sizes: Object.fromEntries(TEXT_FIELDS.map((name) => [name, document.getElementById(`${name}Size`)])),
  outlineOn: form.elements.outlineOn,
  outlineColor: form.elements.outlineColor,
  outlineWidth: document.getElementById('outlineWidth'),
  reset: document.getElementById('resetFont'),
  applyAll: document.getElementById('applyFont'),
  status: document.getElementById('fontStatus'),
};
const undoBar = document.getElementById('undoBar');

const stored = loadCards();
let cards = stored || [createCard({ smallText: '작은  정보  글씨', bigText: '큰  정보  글씨', tinyText: '아주  작은  정보  글씨' })];
let selectedId = cards[0].id;
let lastRemoved = null; // { card, index }
let drag = null; // 끌고 있는 카드 { id, item, pointerId, startX, x, active }

const indexOfCard = (id) => cards.findIndex((card) => card.id === id);
const selectedCard = () => cards[indexOfCard(selectedId)];
const cardName = (card) => card.bigText.trim() || card.smallText.trim() || card.tinyText.trim() || '빈 카드';

/* ---------- 그리기 ---------- */

function renderPreview() {
  const card = selectedCard();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawCard(ctx, card, CARD.margin, CARD.margin);
  canvas.setAttribute('aria-label', `카드 미리보기: ${card.smallText} ${card.bigText} ${card.tinyText}`);
}

function renderThumb(card) {
  const item = cardList.children[indexOfCard(card.id)];
  const thumb = item.querySelector('canvas');
  const thumbCtx = thumb.getContext('2d');
  thumbCtx.clearRect(0, 0, thumb.width, thumb.height);
  thumbCtx.imageSmoothingQuality = 'high';
  thumbCtx.drawImage(drawCardBitmap(card), 0, 0, thumb.width, thumb.height);
  labelItem(card);
}

function renderAll() {
  renderPreview();
  cards.forEach(renderThumb);
}

// 이미 그린 카드는 그대로 옮기고 새 카드만 그린다
function renderList({ redraw = false } = {}) {
  const items = new Map([...cardList.children].map((item) => [item.dataset.id, item]));
  cardList.replaceChildren(...cards.map((card) => items.get(card.id) || createListItem(card)));
  for (const card of cards) {
    if (redraw || !items.has(card.id)) renderThumb(card);
    else labelItem(card);
  }
  renderSelection();
}

function labelItem(card) {
  const index = indexOfCard(card.id);
  cardList.children[index].setAttribute('aria-label', `${index + 1}번 카드: ${cardName(card)}`);
}

function renderSelection() {
  const index = indexOfCard(selectedId);
  [...cardList.children].forEach((item, i) => {
    item.setAttribute('aria-selected', String(i === index));
    item.tabIndex = i === index ? 0 : -1;
  });
  cardList.children[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  document.getElementById('cardCount').textContent = `카드 ${cards.length}장`;
  cardButtons.remove.disabled = cards.length === 1;
  cardButtons.prev.disabled = index === 0;
  cardButtons.next.disabled = index === cards.length - 1;
  fontUi.applyAll.disabled = cards.length === 1;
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
  for (const name of [...TEXT_FIELDS, ...Object.keys(DEFAULT_COLORS)]) {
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
  for (const name of [...TEXT_FIELDS, ...Object.keys(DEFAULT_COLORS)]) {
    card[name] = form.elements[name].value;
  }
  card.labelGradient = gradientInput.checked;
  showLabelState(card);
  card.font = form.elements.font.value;
  card.bold = fontUi.bold.checked && Boolean(findFont(card.font).bold);
  for (const name of TEXT_FIELDS) card.textSizes[name] = Number(fontUi.sizes[name].value);
  card.outlineOn = fontUi.outlineOn.checked;
  card.outlineColor = fontUi.outlineColor.value;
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

/* ---------- 글꼴 ---------- */

// 기본 선택 상자에는 웹 글꼴이 나오지 않아, 이름을 그 글꼴로 보여주는 목록을 따로 만든다.
// 목록을 처음 펼칠 때 나머지 글꼴을 내려받는다.
function createFontItem(font) {
  const item = document.createElement('label');
  item.style.fontFamily = fontFamily(font);
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'font', value: font.id });
  item.append(input, font.name);
  return item;
}

function createFontGroup(name, fonts) {
  const group = document.createElement('div');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', name);
  const title = document.createElement('p');
  title.textContent = name;
  group.append(title, ...fonts.map(createFontItem));
  return group;
}

const localFontGroup = createFontGroup('내 PC 글꼴', []);
const openLocalButton = Object.assign(document.createElement('button'), { type: 'button', textContent: 'PC에서 글꼴 찾기' });
openLocalButton.addEventListener('click', openLocalFonts);
localFontGroup.append(openLocalButton);
// 휴대폰에서는 설치된 글꼴을 찾을 수 없다. 이미 쓴 PC 글꼴이 있으면 그것만 보여준다
openLocalButton.hidden = isTouchDevice && !window.queryLocalFonts;
fontUi.list.replaceChildren(
  localFontGroup,
  ...[...new Set(CARD.fonts.map((font) => font.group))].map((name) => (
    createFontGroup(name, CARD.fonts.filter((font) => font.group === name))
  )),
);

// 카드에 쓰인 PC 글꼴은 목록에서 바로 다시 고를 수 있게 한다
function addLocalFontItems() {
  const listed = new Set([...localFontGroup.querySelectorAll('input')].map((input) => input.value));
  for (const id of new Set(cards.map((card) => card.font))) {
    if (isLocalFont(id) && !listed.has(id)) openLocalButton.before(createFontItem(localFont(id)));
  }
  localFontGroup.hidden = openLocalButton.hidden && !localFontGroup.querySelector('input');
}

function closeFontPicker() {
  if (!fontUi.picker.open) return;
  const hadFocus = fontUi.picker.contains(document.activeElement);
  fontUi.picker.open = false;
  if (hadFocus) fontUi.current.focus();
}

fontUi.picker.addEventListener('toggle', () => {
  if (!fontUi.picker.open) return;
  for (const font of CARD.fonts) if (font.web) loadFontSheet(font.web, font.bold);
  const current = fontUi.list.querySelector('input:checked');
  const item = current.parentElement;
  fontUi.list.scrollTop = item.offsetTop - (fontUi.list.clientHeight - item.offsetHeight) / 2;
  fontUi.list.scrollIntoView({ block: 'nearest' });
  current.focus({ preventScroll: true });
});
// 마우스로 고르면 닫고, 방향키로 고를 때(detail이 0)는 계속 비교할 수 있게 열어 둔다
fontUi.list.addEventListener('click', (e) => {
  if (e.target === openLocalButton || (e.detail > 0 && e.target.closest('label'))) setTimeout(closeFontPicker);
});
fontUi.picker.addEventListener('keydown', (e) => {
  const inList = fontUi.list.contains(e.target) && e.target !== openLocalButton;
  if (e.key !== 'Escape' && !(e.key === 'Enter' && inList)) return;
  e.preventDefault();
  closeFontPicker();
});
document.addEventListener('pointerdown', (e) => {
  if (!fontUi.picker.contains(e.target)) fontUi.picker.open = false;
});
for (const name of TEXT_FIELDS) {
  const { min, max } = CARD.lines[name];
  Object.assign(fontUi.sizes[name], { min, max });
}
Object.assign(fontUi.outlineWidth, { min: CARD.outline.min, max: CARD.outline.max });

function showFontSettings(card) {
  const font = findFont(card.font);
  const hasBold = Boolean(font.bold);
  addLocalFontItems();
  form.elements.font.value = font.id;
  fontUi.current.textContent = font.name;
  fontUi.current.setAttribute('aria-label', `글꼴: ${font.name}`);
  fontUi.current.style.fontFamily = fontFamily(font);
  fontUi.bold.checked = card.bold;
  fontUi.bold.disabled = !hasBold;
  fontUi.boldHint.hidden = hasBold;
  for (const name of TEXT_FIELDS) {
    fontUi.sizes[name].value = card.textSizes[name];
    document.getElementById(`${name}SizeValue`).textContent = card.textSizes[name];
  }
  fontUi.outlineOn.checked = card.outlineOn;
  fontUi.outlineColor.value = card.outlineColor;
  fontUi.outlineWidth.value = card.outlineWidth;
  document.getElementById('outlineControls').hidden = !card.outlineOn;
  document.getElementById('outlineWidthValue').textContent = card.outlineWidth;
  fontUi.status.textContent = font.local && !hasLocalFont(font)
    ? `이 기기에 '${font.name}' 글꼴이 없어 다른 글꼴로 보입니다.` : '';
}

const copyFont = ({ font, bold, textSizes, outlineOn, outlineColor, outlineWidth }) => (
  { font, bold, textSizes: { ...textSizes }, outlineOn, outlineColor, outlineWidth }
);

fontUi.reset.addEventListener('click', () => {
  const card = selectedCard();
  Object.assign(card, copyFont(createCard()));
  showFontSettings(card);
  cardEdited(card);
});

fontUi.applyAll.addEventListener('click', () => {
  const source = selectedCard();
  for (const card of cards) Object.assign(card, copyFont(source));
  renderAll();
  showFonts();
  save();
  fontUi.status.textContent = `카드 ${cards.length}장에 적용했습니다.`;
});

/* ---------- 카드 목록 ---------- */

function selectCard(id) {
  selectedId = id;
  showSelected();
  renderSelection();
}

// 목록이 바뀐 뒤 화면과 저장을 맞춘다
function cardsChanged() {
  showSelected();
  renderList();
  save();
}

function setRemoved(removed) {
  lastRemoved = removed;
  undoBar.hidden = !removed;
  if (removed) document.getElementById('undoText').textContent = `'${cardName(removed.card)}' 카드를 삭제했습니다.`;
}

function moveCard(id, toIndex) {
  const from = indexOfCard(id);
  if (toIndex < 0 || toIndex >= cards.length || toIndex === from) return;
  const [card] = cards.splice(from, 1);
  cards.splice(toIndex, 0, card);
  setRemoved(null);
  cardsChanged();
}

// 새 카드는 보고 있던 카드의 라벨, 색, 글꼴, 글씨 뒤 배경을 이어받는다
function newCardLike(source) {
  const { labelOn, labelColors, labelGradient, backgroundColor, textColor, textBackdrop } = source;
  return createCard({
    labelOn,
    labelColors: [...labelColors],
    labelGradient,
    backgroundColor,
    textColor,
    textBackdrop,
    ...copyFont(source),
  });
}

cardButtons.add.addEventListener('click', () => {
  const card = newCardLike(selectedCard());
  cards.push(card);
  selectedId = card.id;
  setRemoved(null);
  cardsChanged();
  form.elements.smallText.focus();
});

cardButtons.remove.addEventListener('click', () => {
  if (cards.length === 1) return;
  const index = indexOfCard(selectedId);
  const [card] = cards.splice(index, 1);
  selectedId = cards[Math.min(index, cards.length - 1)].id;
  setRemoved({ card, index });
  cardsChanged();
});

document.getElementById('undoRemove').addEventListener('click', () => {
  const { card, index } = lastRemoved;
  cards.splice(index, 0, card);
  selectedId = card.id;
  setRemoved(null);
  cardsChanged();
  cardList.children[index].focus();
});

cardButtons.prev.addEventListener('click', () => moveCard(selectedId, indexOfCard(selectedId) - 1));
cardButtons.next.addEventListener('click', () => moveCard(selectedId, indexOfCard(selectedId) + 1));

function createListItem(card) {
  const item = document.createElement('div');
  item.className = 'card-item';
  item.dataset.id = card.id;
  item.setAttribute('role', 'option');
  const thumb = document.createElement('canvas');
  thumb.width = Math.round(canvas.width * THUMB_SCALE);
  thumb.height = Math.round(canvas.height * THUMB_SCALE);
  item.append(thumb);

  item.addEventListener('click', () => selectCard(card.id));
  item.addEventListener('pointerdown', (e) => startDrag(e, card.id, item));
  return item;
}

function clearDropMark() {
  for (const item of cardList.children) item.classList.remove('drop-before', 'drop-after');
}

// 마우스 위치에 놓으면 몇 번째 카드 앞에 들어가는지 (맨 뒤면 카드 수)
function dropSlot(x) {
  const items = [...cardList.children];
  const slot = items.findIndex((item) => {
    const box = item.getBoundingClientRect();
    return x < box.left + box.width / 2;
  });
  return slot < 0 ? items.length : slot;
}

// 마우스로 카드를 끌어 순서를 바꾼다. 터치는 목록 스크롤에 쓰이므로 앞으로/뒤로 버튼을 쓴다.
function startDrag(e, id, item) {
  if (e.pointerType === 'touch' || e.button !== 0) return;
  drag = { id, item, pointerId: e.pointerId, startX: e.clientX, x: e.clientX, active: false };
}

window.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pointerId) return;
  drag.x = e.clientX;
  if (!drag.active && Math.abs(drag.x - drag.startX) > 5) {
    drag.active = true;
    drag.item.setPointerCapture(drag.pointerId);
    drag.item.classList.add('dragging');
    autoScroll();
  }
  if (drag.active) showDropMark();
});

window.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const { id, active, x } = drag;
  endDrag();
  if (!active) return;
  const from = indexOfCard(id);
  const slot = dropSlot(x);
  selectCard(id);
  moveCard(id, slot > from ? slot - 1 : slot);
});
window.addEventListener('pointercancel', endDrag);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') endDrag(); });

function endDrag() {
  if (!drag) return;
  drag.item.classList.remove('dragging');
  drag = null;
  clearDropMark();
}

function showDropMark() {
  const slot = dropSlot(drag.x);
  clearDropMark();
  if (slot < cards.length) cardList.children[slot].classList.add('drop-before');
  else cardList.lastElementChild.classList.add('drop-after');
}

// 끌면서 목록 양 끝에 가까이 가면 목록을 넘긴다
function autoScroll() {
  if (!drag?.active) return;
  const box = cardList.getBoundingClientRect();
  const step = drag.x < box.left + 40 ? -10 : drag.x > box.right - 40 ? 10 : 0;
  if (step) {
    cardList.scrollLeft += step;
    showDropMark();
  }
  requestAnimationFrame(autoScroll);
}
cardList.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const card = cards[indexOfCard(selectedId) + step];
  if (!card) return;
  selectCard(card.id);
  cardList.children[indexOfCard(card.id)].focus();
});

