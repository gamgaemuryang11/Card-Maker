// 카드 정보 일괄 편집 창: 모든 카드의 글씨를 표에서 이어서 입력한다. 입력은 바로 카드에 반영되고 저장된다.
const TEXT_COLUMNS = [
  { name: 'bigText', label: '큰 정보' },
  { name: 'smallText', label: '작은 정보' },
  { name: 'tinyText', label: '아주 작은 정보' },
  { name: 'creditText', label: '출처' },
];
const MAX_PASTED_CARDS = 200; // 붙여넣기 한 번에 새로 만드는 카드 수의 한계

const textUi = {
  dialog: document.getElementById('textDialog'),
  rows: document.getElementById('textRows'),
  status: document.getElementById('textStatus'),
  add: document.getElementById('addTextRow'),
};
let lastColumn = 0; // 카드를 추가했을 때 이어서 입력할 칸

/* ---------- 표 ---------- */

function createTextRow(card, index) {
  const row = document.createElement('tr');
  const number = document.createElement('th');
  number.scope = 'row';
  number.textContent = index + 1;
  row.append(number, ...TEXT_COLUMNS.map(({ name, label }) => {
    const input = Object.assign(document.createElement('input'), { type: 'text', value: card[name], autocomplete: 'off' });
    input.setAttribute('aria-label', `${index + 1}번 카드 ${label}`);
    const cell = document.createElement('td');
    cell.append(input);
    return cell;
  }));
  return row;
}

function renderTextRows() {
  textUi.rows.replaceChildren(...cards.map(createTextRow));
}

const textInput = (row, column) => textUi.rows.rows[row]?.cells[column + 1].firstElementChild;

function positionOf(input) {
  const cell = input.closest('td');
  return { row: cell.parentElement.sectionRowIndex, column: cell.cellIndex - 1 };
}

function focusText(row, column) {
  const input = textInput(row, column);
  if (!input) return false;
  input.focus();
  input.select();
  return true;
}

function setTextStatus(text) {
  textUi.status.textContent = text;
}

// 다른 탭에서 카드가 바뀌면 표도 새로 만든다
function syncTextDialog() {
  if (textUi.dialog.open) renderTextRows();
}

// 되돌리거나 다시 한 뒤에는 표를 새로 만들고, 쓰던 칸으로 돌아간다
function restoreTextDialog() {
  if (!textUi.dialog.open) return;
  const cell = document.activeElement.closest('#textRows td');
  const position = cell && positionOf(cell.firstElementChild);
  renderTextRows();
  setTextStatus('');
  if (position && !focusText(Math.min(position.row, cards.length - 1), position.column)) textUi.add.focus();
}

/* ---------- 입력 ---------- */

function addTextCards(count) {
  for (let i = 0; i < count; i += 1) {
    const card = newCardLike(selectedCard());
    cards.push(card);
    textUi.rows.append(createTextRow(card, cards.length - 1));
  }
  setRemoved(null);
  renderList();
}

textUi.rows.addEventListener('input', (e) => {
  const { row, column } = positionOf(e.target);
  cards[row][TEXT_COLUMNS[column].name] = e.target.value;
  setTextStatus('');
  cardEdited(cards[row]);
});

textUi.rows.addEventListener('focusin', (e) => { lastColumn = positionOf(e.target).column; });

// Enter와 위아래 방향키로 같은 칸의 다음 카드로 옮긴다. 한글을 조합하는 중에는 옮기지 않는다.
textUi.rows.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  const step = { Enter: e.shiftKey ? -1 : 1, ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const { row, column } = positionOf(e.target);
  // 마지막 카드에서 Enter를 누르면 추가 버튼으로 가므로, 한 번 더 누르면 카드가 늘어난다
  if (!focusText(row + step, column) && e.key === 'Enter' && step > 0) textUi.add.focus();
});

textUi.add.addEventListener('click', () => {
  addTextCards(1);
  save();
  focusText(cards.length - 1, lastColumn);
});

/* ---------- 표 붙여넣기 ---------- */

// 엑셀 등에서 복사한 글을 줄과 칸으로 나눈다. 따옴표로 묶인 칸 안의 줄바꿈은 빈칸으로 바꾼다.
function parseTable(text) {
  const rows = [[]];
  const pattern = /(?:"((?:[^"]|"")*)"(?=[\t\r\n]|$)|([^\t\r\n]*))(\t|\r\n|\r|\n|$)/g;
  for (const [, quoted, plain, end] of text.replace(/(\r\n|\r|\n)$/, '').matchAll(pattern)) {
    rows.at(-1).push(quoted === undefined ? plain : quoted.replaceAll('""', '"').replace(/[\t\r\n]+/g, ' '));
    if (!end) break;
    if (end !== '\t') rows.push([]);
  }
  return rows;
}

textUi.rows.addEventListener('paste', (e) => {
  const text = e.clipboardData.getData('text/plain');
  if (!/[\t\r\n]/.test(text.trim())) return; // 한 칸짜리는 보통 붙여넣기
  e.preventDefault();
  const start = positionOf(e.target);
  const table = parseTable(text);
  const missing = Math.max(0, start.row + table.length - cards.length);
  addTextCards(Math.min(missing, MAX_PASTED_CARDS));

  const filled = cards.slice(start.row, start.row + table.length);
  filled.forEach((card, i) => {
    TEXT_COLUMNS.slice(start.column).forEach(({ name }, j) => {
      if (table[i][j] === undefined) return;
      card[name] = table[i][j];
      textInput(start.row + i, start.column + j).value = card[name];
    });
    renderThumb(card);
  });
  renderPreview();
  showFonts();
  save();
  focusText(start.row + filled.length - 1, start.column);

  const notes = [`카드 ${filled.length}장에 붙여넣었습니다.`];
  if (missing) notes.push(`새 카드 ${Math.min(missing, MAX_PASTED_CARDS)}장을 추가했습니다.`);
  if (missing > MAX_PASTED_CARDS) notes.push(`한 번에 ${MAX_PASTED_CARDS}장까지만 추가되어 나머지 ${missing - MAX_PASTED_CARDS}줄은 빠졌습니다.`);
  setTextStatus(notes.join(' '));
});

/* ---------- 열고 닫기 ---------- */

document.getElementById('openTexts').addEventListener('click', () => {
  renderTextRows();
  setTextStatus('');
  textUi.dialog.showModal();
  focusText(0, 0);
});
document.getElementById('closeTexts').addEventListener('click', () => textUi.dialog.close());
textUi.dialog.addEventListener('close', showSelected);
