// 화면을 처음 그리고, 이미지와 글꼴이 준비되면 다시 그린다
async function showImages() {
  await loadImages(cards);
  renderAll();
  renderImageControls();
  resetImageStatus();
}

function showFonts() {
  Promise.all(cards.map(loadCardFonts)).then(renderAll);
}

showSelected();
renderList();
if (selectedCard().image) setImageStatus('이미지를 불러오는 중입니다.');
showImages();
showFonts();
// 저장된 카드를 읽지 못했을 때는 이미지를 지우지 않는다
if (stored) removeUnusedImages(cards);
