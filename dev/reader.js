// @ts-check
// Behaviour of the local reader fixture. It imitates two things the real
// reader does: swapping the chapter without a document load, and wrapping
// text in a span when the reader highlights a passage.
(() => {
  const CHAPTER_COUNT = 3;
  const CHAPTER_PATH = /^\/library\/view\/invented-book\/ch(\d{2})\.html$/;

  /**
   * @param {string} id
   * @returns {HTMLElement}
   */
  function mustGet(id) {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Fixture element #${id} is missing`);
    return element;
  }

  const bookContent = mustGet('book-content');
  const status = mustGet('fixture-status');
  let highlightCount = 0;

  /** @returns {number} */
  function chapterFromLocation() {
    const match = CHAPTER_PATH.exec(location.pathname);
    const chapter = match ? Number(match[1]) : 1;
    return chapter >= 1 && chapter <= CHAPTER_COUNT ? chapter : 1;
  }

  /**
   * Replaces the children of #book-content with freshly created nodes. The
   * container itself is never replaced, exactly like the real reader.
   * @param {number} chapter
   */
  function renderChapter(chapter) {
    const template = mustGet(`chapter-${chapter}`);
    if (!(template instanceof HTMLTemplateElement)) throw new Error('Chapter template expected');
    bookContent.replaceChildren(template.content.cloneNode(true));
    status.textContent = `Chapter ${chapter} of ${CHAPTER_COUNT}`;
  }

  function nextChapter() {
    const next = (chapterFromLocation() % CHAPTER_COUNT) + 1;
    const number = String(next).padStart(2, '0');
    history.pushState({ chapter: next }, '', `/library/view/invented-book/ch${number}.html`);
    renderChapter(next);
    window.scrollTo(0, 0);
  }

  /**
   * Imitates a reader-made highlight: one text node becomes
   * text + span(text) + text, and the span starts in the middle of a word, so
   * that word ends up split across two text nodes. Deterministic: it always
   * picks the first paragraph that starts with plain text and has no highlight
   * yet, and the first word of six or more letters in it.
   */
  function simulateNativeHighlight() {
    for (const paragraph of bookContent.querySelectorAll('section[data-type] p')) {
      const first = paragraph.firstChild;
      if (!(first instanceof Text) || paragraph.querySelector('.orm-annotation-highlight')) continue;
      const word = /[A-Za-z]{6,}/.exec(first.data);
      if (!word) continue;

      const start = word.index + 3;
      const end = Math.min(start + 24, first.data.length - 1);
      const middle = first.splitText(start);
      middle.splitText(end - start);

      highlightCount += 1;
      const uuid = `00000000-0000-4000-8000-${String(highlightCount).padStart(12, '0')}`;
      const span = document.createElement('span');
      span.className = 'orm-annotation-highlight orm-annotation-highlight-yellow';
      span.id = uuid;
      span.dataset.annotationId = uuid;
      span.tabIndex = 0;
      span.style.cursor = 'pointer';
      paragraph.replaceChild(span, middle);
      span.append(middle);
      return;
    }
  }

  mustGet('toggle-theme').addEventListener('click', () => {
    document.body.classList.toggle('theme-dark');
  });
  mustGet('next-chapter').addEventListener('click', nextChapter);
  mustGet('simulate-native-highlight').addEventListener('click', simulateNativeHighlight);
  window.addEventListener('popstate', () => renderChapter(chapterFromLocation()));

  // `?delay=<ms>` postpones the first render, to imitate content that shows up
  // after extensions have already started.
  const delay = Number(new URLSearchParams(location.search).get('delay') ?? 0);
  const renderInitial = () => renderChapter(chapterFromLocation());
  if (delay > 0) setTimeout(renderInitial, delay);
  else renderInitial();
})();
