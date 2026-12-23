// 카드 목록: 작은 그림, 고르기, 추가와 삭제, 순서 바꾸기
const THUMB_SCALE = 0.29; // 화면에는 이 절반 크기로 보여 고해상도 화면에서도 선명하다

const cardList = document.getElementById('cardList');
const cardButtons = {
  add: document.getElementById('addCard'),
  remove: document.getElementById('removeCard'),
  prev: document.getElementById('moveCardPrev'),
  next: document.getElementById('moveCardNext'),
};
const undoBar = document.getElementById('undoBar');

let lastRemoved = null; // { card, index }
let drag = null; // 끌고 있는 카드 { id, item, pointerId, startX, x, active }

function renderThumb(card) {
  const item = cardList.children[indexOfCard(card.id)];
  const thumb = item.querySelector('canvas');
  const thumbCtx = thumb.getContext('2d');
  thumbCtx.clearRect(0, 0, thumb.width, thumb.height);
  thumbCtx.imageSmoothingQuality = 'high';
  thumbCtx.drawImage(drawCardBitmap(card), 0, 0, thumb.width, thumb.height);
  labelItem(card);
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

function selectCard(id) {
  selectedId = id;
  noteSelection();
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

// 새 카드는 보고 있던 카드의 라벨, 색, 글꼴, 글씨 뒤 배경을 이어받는다. 글씨와 이미지는 비운다
function newCardLike(source) {
  const { labelOn, labelColors, labelGradient, backgroundColor, textColor, creditColor, textBackdrop } = source;
  return createCard({
    labelOn,
    labelColors: [...labelColors],
    labelGradient,
    backgroundColor,
    textColor,
    creditColor,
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
