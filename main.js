// The page: which scene the dots stand in, how the text arrives, and getting around.
// The dots themselves are in /field.

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const beats = Array.from(document.querySelectorAll('.beat'));
const SECTIONS = ['home', 'story', 'ask', 'contact'];
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

let field = null;
/** Wakes the dots up while somebody types or the assistant answers. */
const excite = (amount) => field?.excite(amount);

// ---------------------------------------------------------------------------
// Titles stream in letter by letter. Screen readers get them whole.

function streamTitles() {
  if (reduced.matches || !('IntersectionObserver' in window)) return;
  const seen = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) target.classList.toggle('here', isIntersecting);
  }, { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('[data-stream]').forEach((title) => {
    const text = title.textContent;
    const plain = Object.assign(document.createElement('span'), { className: 'sr-only', textContent: text });
    const shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');
    let i = 0;
    text.split(' ').forEach((word, w) => {
      if (w) shown.append(' ');
      const box = Object.assign(document.createElement('span'), { className: 'word' });
      for (const letter of word) {
        const span = Object.assign(document.createElement('span'), { className: 'letter', textContent: letter });
        span.style.setProperty('--i', i++);
        box.append(span);
      }
      shown.append(box);
    });
    title.replaceChildren(plain, shown);
    seen.observe(title);
  });
}

// ---------------------------------------------------------------------------
// Scroll: the beat that holds the screen picks the scene.

const copies = Array.from(document.querySelectorAll('.beat:not(.free) .copy'));

function readScroll() {
  const height = window.innerHeight;
  let current = beats[0];
  let box = current.getBoundingClientRect();
  for (const beat of beats) {
    const at = beat.getBoundingClientRect();
    if (at.top > height * 0.55) break;
    current = beat;
    box = at;
  }
  // The first scene starts at the top of the page, the others when they take over.
  const from = current === beats[0] ? 0 : height * 0.55;
  const progress = clamp((from - box.top) / Math.max(1, box.height - (current === beats.at(-1) ? height - from : height * 0.55 - from)));
  field?.show(current.dataset.scene, progress, Number(current.dataset.side), roomAbove(current, height), textOver(current, height));
}

/** How much of the screen, 0 to 1, is free above the beat's text. With two texts, above the one in view. */
function roomAbove(beat, height) {
  const all = beat.querySelectorAll('.copy');
  const copy = all.length > 1 && all[1].getBoundingClientRect().top < height * 0.5 ? all[1] : all[0];
  return (copy?.firstElementChild?.offsetTop ?? height / 2) / height;
}

/** The assistant's text scrolls over the picture. How much of the screen it has reached, from the bottom. */
function textOver(beat, height) {
  if (!beat.classList.contains('free')) return 0;
  return 1 - beat.querySelector('.copy').firstElementChild.getBoundingClientRect().top / height;
}

function fadeCopies() {
  const height = window.innerHeight;
  for (const copy of copies) {
    const { top, height: tall } = copy.getBoundingClientRect();
    const from = (top + tall / 2 - height / 2) / height;
    // Nothing comes after the last one, so it stays.
    const off = copy.closest('.last') ? Math.max(0, top / height) : Math.abs(from);
    const shown = off > 1.2 ? 0 : 1 - ease((off - 0.12) / 0.5);
    if (copy.shown !== shown) {
      copy.shown = shown;
      copy.style.opacity = shown;
    }
  }
}

// ---------------------------------------------------------------------------
// Getting around: links, keys and the strip with chapters.

const chapters = Array.from(document.querySelectorAll('.chapter'));
const chapterStrip = document.querySelector('.chapters');
const chapterLinks = Array.from(document.querySelectorAll('.chapters a'));
let activeSection = 'home';
let chapterIndex = -1;

function jumpTo(id) {
  const target = document.getElementById(id);
  if (!target) return;
  const behavior = reduced.matches ? 'instant' : 'smooth';
  window.scrollTo({ top: id === 'home' ? 0 : target.getBoundingClientRect().top + window.scrollY + 2, behavior });
  window.history.replaceState(null, '', `#${id}`);
}

function setChapter(index) {
  if (index === chapterIndex) return;
  chapterIndex = index;
  chapterLinks.forEach((link, i) => link.setAttribute('aria-current', String(i === index)));
  const link = chapterLinks[index];
  if (!link) return;
  // Keep the current chapter visible on narrow screens without scrolling the page.
  const bar = chapterStrip.getBoundingClientRect();
  const box = link.getBoundingClientRect();
  if (box.left < bar.left) chapterStrip.scrollLeft -= bar.left - box.left;
  else if (box.right > bar.right) chapterStrip.scrollLeft += box.right - bar.right;
}

function moveChapter(delta) {
  const from = activeSection === 'story' ? chapterIndex : delta > 0 ? -1 : chapters.length;
  jumpTo(chapters[Math.max(0, Math.min(chapters.length - 1, from + delta))].id);
}

function startNavigation() {
  const navLinks = Array.from(document.querySelectorAll('.navbar [data-section]'));
  const parts = Array.from(document.querySelectorAll('#home, #story, .chapter, #ask, #contact'));
  const setActive = (section) => {
    activeSection = section;
    navLinks.forEach((link) => link.setAttribute('aria-current', String(link.dataset.section === section)));
    root.classList.toggle('in-story', section === 'story');
  };
  const observer = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      setActive(target.dataset.nav || target.id);
      setChapter(chapters.indexOf(target));
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  parts.forEach((part) => observer.observe(part));

  document.querySelectorAll('.navbar a[href^="#"], .chapters a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      jumpTo(link.getAttribute('href').slice(1));
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
    const { key } = event;
    if (key === '/') {
      event.preventDefault();
      jumpTo('ask');
      document.getElementById('cx-input')?.focus({ preventScroll: true });
    } else if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'h' || key === 'l') {
      event.preventDefault();
      moveChapter(key === 'ArrowLeft' || key === 'h' ? -1 : 1);
    } else if (/^[0-9]$/.test(key) && SECTIONS[Number(key)]) {
      event.preventDefault();
      jumpTo(SECTIONS[Number(key)]);
    } else if (key === 'j' || key === 'k') {
      event.preventDefault();
      const index = SECTIONS.indexOf(activeSection) + (key === 'j' ? 1 : -1);
      jumpTo(SECTIONS[Math.max(0, Math.min(SECTIONS.length - 1, index))]);
    }
  });
}

// ---------------------------------------------------------------------------
// Ask: a Codex CLI style composer. The form's data-endpoint points at the
// worker in /worker, which holds the API key and streams plain text back.

const ASK_HISTORY = 11;
const ASK_IDEAS = [
  'How did Repit start?',
  'What was Fundaments?',
  'What does a cyber soldier do?',
  'What are you building next?',
];

function startAsk() {
  const form = document.querySelector('.cx-composer');
  if (!form) return;
  const input = form.querySelector('textarea');
  const log = document.querySelector('.cx-log');
  const context = document.querySelector('.cx-context');
  const history = [];
  let controller = null;

  const footer = document.querySelector('.cx-footer');
  // Keep the composer and its hint line clear of the fixed bottom bar.
  // ('nearest' ignores scroll-margin when the line is barely visible.)
  const keepInView = () => {
    const box = footer.getBoundingClientRect();
    const margin = parseFloat(getComputedStyle(footer).scrollMarginBottom) || 0;
    if (box.top < 0 || box.bottom > window.innerHeight - margin) {
      footer.scrollIntoView({ block: 'end', behavior: 'instant' });
    }
  };

  const line = (className, text) => {
    const item = document.createElement('li');
    item.className = className;
    if (text !== undefined) item.textContent = text;
    log.append(item);
    return item;
  };

  const prefixed = (className, mark, text) => {
    const item = line(className);
    const prefix = document.createElement('span');
    prefix.className = 'cx-mark';
    prefix.setAttribute('aria-hidden', 'true');
    prefix.textContent = mark;
    const body = document.createElement('div');
    body.textContent = text;
    item.append(prefix, body);
    keepInView();
    return body;
  };

  const updateContext = () => {
    const used = Math.min(history.length, 10) * 9;
    context.textContent = `${100 - used}% context left`;
  };

  const resize = () => {
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
  };

  const working = () => {
    const item = line('cx-status');
    const started = Date.now();
    const draw = () => {
      const seconds = Math.floor((Date.now() - started) / 1000);
      item.innerHTML = `<span class="cx-mark">•</span><div><span class="cx-shimmer">Working</span> <span class="dim">(${seconds}s • esc to interrupt)</span></div>`;
    };
    draw();
    keepInView();
    const timer = setInterval(draw, 1000);
    return () => {
      clearInterval(timer);
      item.remove();
    };
  };

  async function ask(question) {
    history.push({ role: 'user', content: question });
      excite(0.9);
    updateContext();
    controller = new AbortController();
    const stop = working();
    let text = '';
    let out = null;

    try {
      const endpoint = form.dataset.endpoint;
      if (!endpoint) throw new Error('offline');
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.slice(-ASK_HISTORY) }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error(response.status === 429 ? 'busy' : 'failed');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
          excite(0.22);
        if (!out && text.trim()) {
          stop();
          out = prefixed('cx-bot', '•', '');
        }
        if (out) out.textContent = text.trim();
        keepInView();
      }
      if (!text.trim()) throw new Error('failed');
      history.push({ role: 'assistant', content: text.trim() });
    } catch (error) {
      stop();
      history.pop();
      const reason = error.name === 'AbortError' ? 'interrupted' : error.message;
      const messages = {
        offline: "The AI isn't connected yet. Until it is, email me at gabriel@lundbergwedman.com and I'll answer myself.",
        busy: "That's a lot of questions! Give it a minute and try again.",
        interrupted: 'Conversation interrupted. Ask something else whenever you like.',
      };
      prefixed('cx-note cx-error', '■', messages[reason] || 'Something went wrong. Try again, or email gabriel@lundbergwedman.com.');
    } finally {
      controller = null;
      updateContext();
    }
  }

  function command(name) {
    prefixed('cx-user', '›', name);
    if (name === '/clear') {
      log.replaceChildren();
      history.length = 0;
      updateContext();
    } else if (name === '/help') {
      prefixed('cx-note', '•', `Things you can ask:\n${ASK_IDEAS.map((idea) => `  ${idea}`).join('\n')}`);
    } else if (name === '/status') {
      const asked = history.filter((message) => message.role === 'user').length;
      prefixed('cx-note', '•', `model:     ${form.dataset.model || 'unknown'}\nquestions: ${asked}\n${context.textContent}`);
    } else {
      prefixed('cx-note cx-error', '■', `Unrecognized command '${name}'. Type /help for ideas.`);
    }
  }

  async function submit() {
    const question = input.value.trim();
    if (!question || controller) return;
    input.value = '';
    resize();
    if (question.startsWith('/')) {
      command(question.split(/\s+/)[0].toLowerCase());
      return;
    }
    form.classList.add('busy');
    prefixed('cx-user', '›', question);
    await ask(question);
    form.classList.remove('busy');
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit();
  });

  input.addEventListener('input', () => {
    excite(0.16);
    resize();
    // After the browser has scrolled the caret into view.
    requestAnimationFrame(keepInView);
  });
  input.addEventListener('focus', keepInView);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape') {
      if (controller) controller.abort();
      else input.blur();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && controller) controller.abort();
  });
}

// ---------------------------------------------------------------------------
// The dots

async function startField() {
  const canvas = document.querySelector('.field');
  const [{ Field }, { loadAssets, NAMES }] = await Promise.all([import('./field/field.js'), import('./field/scenes.js')]);
  const [assets] = await Promise.all([loadAssets(), document.fonts?.load('600 30px Inter')]);
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  field = Field.create(canvas, assets, { count: small ? 26000 : 60000, calm: reduced.matches });
  if (!field) return;
  readScroll();
  root.classList.add('alive');

  if (reduced.matches) {
    const draw = () => { readScroll(); field.still(); };
    draw();
    window.addEventListener('scroll', () => requestAnimationFrame(draw), { passive: true });
  } else {
    let request = 0;
    const tick = (now) => {
      request = requestAnimationFrame(tick);
      readScroll();
      fadeCopies();
      field.frame(now);
    };
    request = requestAnimationFrame(tick);
    window.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'touch') field.point(event.clientX, event.clientY);
    }, { passive: true });
    root.addEventListener('pointerleave', () => field.leave());
    window.addEventListener('pointerdown', (event) => field.shock(event.clientX, event.clientY), { passive: true });
    canvas.addEventListener('webglcontextlost', () => {
      cancelAnimationFrame(request);
      root.classList.remove('alive');
    });
  }
  new ResizeObserver(() => field.resize()).observe(canvas);
  field.prepare(NAMES);
}

streamTitles();
startNavigation();
startAsk();
startField().catch((error) => console.warn('The dots could not start:', error));
