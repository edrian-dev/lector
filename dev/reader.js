// @ts-check
// Behaviour of the local reader fixture. It imitates two things the real
// reader does: swapping the chapter without a document load, and wrapping
// text in a span when the reader highlights a passage.
(() => {
  const CHAPTER_COUNT = 3;
  // Reached only through its own button, outside the "next" cycle.
  const LONG_CHAPTER = 4;
  // A book path may carry an id after its slug, like the real reader's.
  const CHAPTER_PATH = /^(\/library\/view\/([a-z-]+)(?:\/\d+)?)\/ch(\d{2})\.html$/;
  const BOOK_TITLES = /** @type {Record<string, string>} */ ({
    'invented-book': 'The Harbour Handbook',
    'second-book': 'Notes From the Quay',
  });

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
    const chapter = match ? Number(match[3]) : 1;
    return chapter >= 1 && chapter <= LONG_CHAPTER ? chapter : 1;
  }

  const SUBJECTS = ['The pilot', 'A lamplighter', 'The keeper', 'An apprentice', 'The warden', 'A boatman', 'The porter', 'A netmaker', 'The cooper', 'A surveyor', 'The cook', 'A diver'];
  const VERBS = ['checks', 'repairs', 'counts', 'paints', 'weighs', 'stows', 'marks', 'sorts', 'carries', 'oils', 'measures', 'mends', 'records'];
  const OBJECTS = ['the lantern', 'a coil of rope', 'the brass bell', 'a torn sail', 'the tide table', 'an empty cask', 'the signal flag', 'a bent hook', 'the harbour chart', 'a sack of chalk', 'the spare oar', 'a cracked lens', 'the winch', 'a bundle of nets'];
  const PLACES = ['before dawn', 'after the storm', 'beside the gate', 'under the crane', 'at low water', 'near the slipway', 'in the loft', 'by the steps', 'on the mole', 'behind the store', 'past midnight'];
  const SENTENCES = 3500;
  const PER_PARAGRAPH = 5;

  /**
   * The same invented sentence for the same number, and no two alike.
   * @param {number} n
   */
  const sentence = (n) =>
    `${SUBJECTS[n % 12]} ${VERBS[Math.floor(n / 12) % 13]} ${OBJECTS[Math.floor(n / 156) % 14]} ${PLACES[n % 11]} on day ${n + 1}.`;

  /** @returns {Node} */
  function longChapter() {
    const container = document.createElement('div');
    container.className = 'orm-ChapterReader-readerContainer orm-ChapterReader-white';
    const section = document.createElement('section');
    section.dataset.type = 'chapter';
    const title = document.createElement('h1');
    title.textContent = 'Chapter 4. The Long Watch';
    section.append(title);
    for (let start = 0; start < SENTENCES; start += PER_PARAGRAPH) {
      const paragraph = document.createElement('p');
      paragraph.textContent = Array.from({ length: PER_PARAGRAPH }, (_, i) => sentence(start + i)).join(' ');
      section.append(paragraph);
    }
    const huge = document.createElement('p');
    huge.id = 'very-long';
    const filler = 'slow grey water and more slow grey water '.repeat(25);
    huge.textContent = `${filler}around one solitary cormorant above ${filler}`.trim();
    section.append(huge);
    container.append(section);
    return container;
  }

  /**
   * Replaces the children of #book-content with freshly created nodes. The
   * container itself is never replaced, exactly like the real reader.
   * @param {number} chapter
   */
  function renderChapter(chapter) {
    if (chapter === LONG_CHAPTER) {
      bookContent.replaceChildren(longChapter());
    } else {
      const template = mustGet(`chapter-${chapter}`);
      if (!(template instanceof HTMLTemplateElement)) throw new Error('Chapter template expected');
      bookContent.replaceChildren(template.content.cloneNode(true));
    }
    status.textContent = `Chapter ${chapter} of ${LONG_CHAPTER}`;
    // "<chapter> | <book>", as a reader page is titled.
    const slug = CHAPTER_PATH.exec(location.pathname)?.[2] ?? 'invented-book';
    const heading = bookContent.querySelector('h1')?.textContent ?? `Chapter ${chapter}`;
    document.title = `${heading} | ${BOOK_TITLES[slug] ?? slug}`;
  }

  function nextChapter() {
    openChapter((chapterFromLocation() % CHAPTER_COUNT) + 1);
  }

  /** @param {number} next */
  function openChapter(next) {
    const number = String(next).padStart(2, '0');
    const book = CHAPTER_PATH.exec(location.pathname)?.[1] ?? '/library/view/invented-book';
    history.pushState({ chapter: next }, '', `${book}/ch${number}.html`);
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

  /** Undoes the simulated highlight, joining the text nodes again. */
  function removeNativeHighlight() {
    for (const span of bookContent.querySelectorAll('span.orm-annotation-highlight')) {
      const parent = span.parentNode;
      span.replaceWith(...span.childNodes);
      parent?.normalize();
    }
  }

  /** Imitates another extension rewriting a paragraph in place. */
  function rewriteParagraph() {
    const paragraph = document.getElementById('rewritable');
    if (paragraph) paragraph.textContent = 'The semaphore mast gets new blinds every other July.';
  }

  // The reader's own selection menu: a sibling of the book, 10 px below the
  // selection, and the book marked as inert while it is open.
  const MENU_SELECTOR = '[data-testid="annotatable-add-popup"]';

  function selectionInBook() {
    const selection = getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    return bookContent.contains(range.startContainer) && bookContent.contains(range.endContainer)
      ? range
      : null;
  }

  function hideMenu() {
    document.querySelector(MENU_SELECTOR)?.remove();
    bookContent.removeAttribute('data-floating-ui-inert');
  }

  /** @param {Range} range */
  function highlightRange(range) {
    const walker = document.createTreeWalker(bookContent, NodeFilter.SHOW_TEXT);
    /** @type {Text[]} */
    const nodes = [];
    while (walker.nextNode()) {
      const node = /** @type {Text} */ (walker.currentNode);
      if (range.intersectsNode(node)) nodes.push(node);
    }
    const { startContainer, startOffset, endContainer, endOffset } = range;
    highlightCount += 1;
    const uuid = `00000000-0000-4000-8000-${String(highlightCount).padStart(12, '0')}`;
    for (let node of nodes) {
      const end = node === endContainer ? endOffset : node.length;
      const start = node === startContainer ? startOffset : 0;
      if (start >= end) continue;
      if (end < node.length) node.splitText(end);
      if (start > 0) node = node.splitText(start);
      const span = document.createElement('span');
      span.className = 'orm-annotation-highlight orm-annotation-highlight-yellow';
      span.dataset.annotationId = uuid;
      span.tabIndex = 0;
      node.replaceWith(span);
      span.append(node);
    }
  }

  function openNoteBox() {
    document.querySelector('.fixture-note')?.remove();
    const box = document.createElement('div');
    box.className = 'fixture-note';
    const field = document.createElement('textarea');
    field.setAttribute('aria-label', 'Fixture note');
    box.append(field);
    bookContent.parentElement?.append(box);
    field.focus();
  }

  /** @param {Range} range */
  function showMenu(range) {
    hideMenu();
    const menu = document.createElement('div');
    menu.dataset.testid = 'annotatable-add-popup';
    for (const id of ['color-picker', 'add-highlight', 'add-note', 'copy-text', 'copy-link']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.testid = `${id}-button`;
      button.textContent = id;
      menu.append(button);
    }
    const holder = /** @type {HTMLElement} */ (bookContent.parentElement);
    holder.append(menu);
    const rect = range.getBoundingClientRect();
    const base = holder.getBoundingClientRect();
    menu.style.left = `${Math.max(0, rect.left + rect.width / 2 - 204 - base.left)}px`;
    menu.style.top = `${rect.bottom + 10 - base.top}px`;
    bookContent.setAttribute('data-floating-ui-inert', '');

    // Pressing on the menu keeps the selection.
    menu.addEventListener('mousedown', (event) => event.preventDefault());
    menu.addEventListener('click', (event) => {
      const button = /** @type {Element} */ (event.target).closest('button');
      const selected = selectionInBook();
      if (button?.dataset.testid === 'add-highlight-button' && selected) {
        highlightRange(selected);
        getSelection()?.removeAllRanges();
        hideMenu();
      } else if (button?.dataset.testid === 'add-note-button') {
        openNoteBox();
      }
    });
  }

  document.addEventListener('mouseup', (event) => {
    const target = /** @type {Node} */ (event.target);
    if (document.querySelector(MENU_SELECTOR)?.contains(target)) return;
    const range = selectionInBook();
    if (!range) hideMenu();
    else if (bookContent.contains(target)) showMenu(range);
  });

  mustGet('remove-native-highlight').addEventListener('click', removeNativeHighlight);
  mustGet('rewrite-paragraph').addEventListener('click', rewriteParagraph);
  mustGet('long-chapter').addEventListener('click', () => openChapter(LONG_CHAPTER));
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
