// 되돌리기와 다시하기. 저장할 때마다 바뀌기 전과 후의 카드 전체를 기억한다. 새로고침하면 기록은 사라진다.
const UNDO_LIMIT = 20;
const MERGE_MS = 1000; // 같은 칸을 이보다 짧은 간격으로 이어서 고치면 한 번으로 친다

const undoUi = {
  undo: document.getElementById('undo'),
  redo: document.getElementById('redo'),
};
const cardState = () => ({ cards: JSON.stringify(cards), selectedId });

let undoSteps = []; // { before, after }
let redoSteps = [];
let current = cardState(); // 마지막으로 기록한 상태
let editing = null; // 지금 값을 바꾸고 있는 입력칸. 버튼으로 바꿀 때는 null
let lastEdit = { target: null, time: 0, finished: true };

function renderUndoButtons() {
  undoUi.undo.disabled = !undoSteps.length;
  undoUi.redo.disabled = !redoSteps.length;
}

function clearUndo() {
  undoSteps = [];
  redoSteps = [];
  current = cardState();
  lastEdit.target = null;
  renderUndoButtons();
}

// 글씨를 이어서 쓰거나 막대를 끄는 동안의 변경은 한 번으로 묶는다
function continuesLastEdit() {
  if (!editing || editing !== lastEdit.target) return false;
  if (['checkbox', 'radio'].includes(editing.type)) return false;
  const dragging = ['range', 'color'].includes(editing.type) && !lastEdit.finished;
  return dragging || Date.now() - lastEdit.time < MERGE_MS;
}

function recordChange() {
  const next = cardState();
  if (next.cards === current.cards) return;
  if (continuesLastEdit()) undoSteps.at(-1).after = next;
  else undoSteps.push({ before: current, after: next });
  undoSteps = undoSteps.slice(-UNDO_LIMIT);
  redoSteps = [];
  current = next;
  lastEdit = { target: editing, time: Date.now(), finished: false };
  renderUndoButtons();
}

// 카드를 고른 것은 기록하지 않지만, 되돌렸을 때 고치던 카드가 보이도록 기억한다
function noteSelection() {
  current = { ...current, selectedId };
  lastEdit.target = null; // 다른 카드의 같은 칸을 바로 고쳐도 한 번으로 묶이지 않게 한다
}

function restoreCards(state) {
  const old = new Map(cards.map((card) => [card.id, card]));
  // 그대로인 카드는 다시 그리지 않도록 쓰던 것을 남긴다
  const restored = JSON.parse(state.cards).map((card) => {
    const kept = old.get(card.id);
    return kept && JSON.stringify(kept) === JSON.stringify(card) ? kept : card;
  });
  const changed = restored.filter((card) => old.get(card.id) !== card);
  const redraw = () => changed.filter((card) => cards.includes(card)).forEach(renderThumb);

  endDrag();
  pointers.clear();
  gesture = null;
  cards = restored;
  selectedId = state.selectedId;
  current = state;
  lastEdit.target = null;
  setRemoved(null);
  cardsChanged();
  redraw();
  restoreTextDialog();
  syncColorPicker();
  renderUndoButtons();
  Promise.all([loadImages(changed), ...changed.map(loadCardFonts)]).then(() => {
    redraw();
    renderPreview();
    renderImageControls();
  });
}

function undo() {
  const step = undoSteps.pop();
  if (!step) return;
  redoSteps.push(step);
  restoreCards(step.before);
}

function redo() {
  const step = redoSteps.pop();
  if (!step) return;
  undoSteps.push(step);
  restoreCards(step.after);
}

undoUi.undo.addEventListener('click', undo);
undoUi.redo.addEventListener('click', redo);

// 어느 칸에서 바꾸는 중인지, 그 칸의 처리보다 먼저 적고 끝난 뒤에 지운다
for (const type of ['input', 'wheel', 'keydown']) {
  const isEdit = (e) => type === 'input' || e.target === canvas;
  window.addEventListener(type, (e) => { if (isEdit(e)) editing = e.target; }, { capture: true, passive: true });
  window.addEventListener(type, () => { editing = null; }, { passive: true });
}
// 막대나 색 고르기를 끝내면 다음 조절은 새로 센다
window.addEventListener('change', (e) => { if (e.target === lastEdit.target) lastEdit.finished = true; });

window.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing) return;
  // 한글 입력 상태에서는 e.key가 자모이므로 자판 위치로 알아낸다
  const key = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : e.code.replace('Key', '').toLowerCase();
  const action = key === 'z' ? (e.shiftKey ? redo : undo) : key === 'y' && !e.shiftKey ? redo : null;
  const dialog = document.querySelector('dialog[open]');
  if (!action || (dialog && dialog !== textUi.dialog)) return;
  e.preventDefault();
  action();
});
renderUndoButtons();
