// 글꼴 고르기와 글씨 크기, 굵기, 테두리 설정
const fontUi = {
  picker: document.getElementById('fontPicker'),
  current: document.querySelector('#fontPicker summary'),
  list: document.getElementById('fontList'),
  bold: Object.fromEntries(INPUT_TEXTS.map((name) => [name, document.getElementById(`${name}Bold`)])),
  boldHint: document.getElementById('boldHint'),
  sizes: Object.fromEntries(INPUT_TEXTS.map((name) => [name, document.getElementById(`${name}Size`)])),
  lineGaps: Object.fromEntries(CARD.lineGap.names.map((name) => [name, document.getElementById(`${name}LineGap`)])),
  outlines: Object.fromEntries(INPUT_TEXTS.map((name) => [name, createOutlineControls(name)])),
  reset: document.getElementById('resetFont'),
  applyAll: document.getElementById('applyFont'),
  status: document.getElementById('fontStatus'),
};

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
for (const name of INPUT_TEXTS) {
  const { min, max } = TEXT_SIZES[name];
  Object.assign(fontUi.sizes[name], { min, max });
}
for (const input of Object.values(fontUi.lineGaps)) {
  Object.assign(input, { min: CARD.lineGap.min, max: CARD.lineGap.max });
}

// 글씨 입력칸 아래에 테두리의 색과 두께를 정하는 칸을 붙인다
function createOutlineControls(name) {
  const box = document.getElementById('outlineTemplate').content.cloneNode(true).firstElementChild;
  const title = form.querySelector(`label[for="${name}"]`).textContent;
  const custom = box.querySelector('.outline-custom');
  const width = box.querySelector('input[type="range"]');
  const radios = box.querySelectorAll('input[type="radio"]');
  for (const radio of radios) radio.name = `${name}OutlineColor`;
  box.querySelector('[role="radiogroup"]').setAttribute('aria-label', `${title} 테두리 색`);
  custom.querySelector('input').setAttribute('aria-label', `${title} 테두리 색 지정`);
  width.setAttribute('aria-label', `${title} 테두리 두께`);
  Object.assign(width, { min: CARD.outline.min, max: CARD.outline.max });
  form.elements[name].after(box);
  return { on: document.getElementById(`${name}Outline`), box, radios, custom, width };
}

function showOutline(name, { on, color, customColor, width }) {
  const ui = fontUi.outlines[name];
  ui.on.checked = on;
  ui.box.hidden = !on;
  for (const radio of ui.radios) radio.checked = radio.value === color;
  ui.custom.hidden = color !== 'custom';
  ui.custom.querySelector('input').value = customColor;
  ui.custom.querySelector('output').textContent = customColor.toUpperCase();
  ui.width.value = width;
  ui.width.nextElementSibling.textContent = width;
}

function readOutline(name) {
  const ui = fontUi.outlines[name];
  return {
    on: ui.on.checked,
    color: [...ui.radios].find((radio) => radio.checked).value,
    customColor: ui.custom.querySelector('input').value,
    width: Number(ui.width.value),
  };
}

function showFonts() {
  Promise.all(cards.map(loadCardFonts)).then(renderAll);
}

function showFontSettings(card) {
  const font = findFont(card.font);
  const hasBold = Boolean(font.bold);
  addLocalFontItems();
  form.elements.font.value = font.id;
  fontUi.current.textContent = font.name;
  fontUi.current.setAttribute('aria-label', `글꼴: ${font.name}`);
  fontUi.current.style.fontFamily = fontFamily(font);
  for (const name of INPUT_TEXTS) {
    fontUi.bold[name].checked = card.bold[name];
    fontUi.bold[name].disabled = !hasBold;
  }
  fontUi.boldHint.hidden = hasBold;
  for (const name of INPUT_TEXTS) {
    fontUi.sizes[name].value = card.textSizes[name];
    document.getElementById(`${name}SizeValue`).textContent = card.textSizes[name];
  }
  for (const name of CARD.lineGap.names) {
    fontUi.lineGaps[name].value = card.lineGaps[name];
    document.getElementById(`${name}LineGapValue`).textContent = card.lineGaps[name];
  }
  for (const name of INPUT_TEXTS) showOutline(name, card.outlines[name]);
  fontUi.status.textContent = font.local && !hasLocalFont(font)
    ? `이 기기에 '${font.name}' 글꼴이 없어 다른 글꼴로 보입니다.` : '';
}

const copyFont = ({ font, bold, textSizes, lineGaps, outlines }) => (
  structuredClone({ font, bold, textSizes, lineGaps, outlines })
);

fontUi.reset.addEventListener('click', () => {
  const card = selectedCard();
  changeImageArea(card, 'lineGap', copyFont(createCard()));
  showFontSettings(card);
  cardEdited(card);
});

fontUi.applyAll.addEventListener('click', () => {
  const source = selectedCard();
  const font = copyFont(source);
  for (const card of cards) changeImageArea(card, 'lineGap', structuredClone(font));
  renderAll();
  showFonts();
  save();
  fontUi.status.textContent = `카드 ${cards.length}장에 적용했습니다.`;
});
