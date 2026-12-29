/* Strona informacyjna. Przykłady i źródła pochodzą wyłącznie z dokumentu HTML. */
(() => {
  'use strict';

  const page = document.querySelector('.about-shell');
  // Przycisk powrotu do góry nie powinien zasłaniać początku przykładu.
  const atStart = new IntersectionObserver(([entry]) => {
    document.body.classList.toggle('about-at-start', entry.isIntersecting);
  });
  atStart.observe(page.querySelector('.hero'));

  const tabs = [...page.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));

  function selectExample(index) {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectExample(i));
    tab.addEventListener('keydown', event => {
      const count = tabs.length;
      const next = {
        ArrowLeft: (i + count - 1) % count,
        ArrowRight: (i + 1) % count,
        Home: 0,
        End: count - 1
      }[event.key];
      if (!Number.isInteger(next)) return;
      event.preventDefault();
      selectExample(next);
      tabs[next].focus();
    });
  });

  const measurements = page.querySelector('.chart-details');
  measurements.addEventListener('toggle', () => {
    measurements.querySelector('summary').firstChild.textContent = measurements.open ? 'Ukryj pomiary ' : 'Pokaż pomiary ';
  });

  const sources = page.querySelector('#zrodla');
  const list = sources.querySelector('#sourceList');
  const search = sources.querySelector('#about-q');
  const topic = sources.querySelector('#about-theme');
  const clear = sources.querySelector('#about-reset');
  const more = sources.querySelector('#about-all');
  const status = sources.querySelector('#about-found');
  const empty = sources.querySelector('#about-none');
  let expanded = false;

  function normalize(value) {
    return value.toLocaleLowerCase('pl-PL').replaceAll('ł', 'l')
      .normalize('NFD').replace(/\p{M}/gu, '').replace(/[-‑/–.,\s]+/g, ' ').trim();
  }

  // Zostaw oryginalną numerację oraz podpunkty każdego źródła po filtrowaniu.
  const entries = Array.from(list.children, item => {
    const links = Array.from(item.querySelectorAll('a'), link => link.href);
    return { item, text: normalize([item.textContent, item.dataset.tags, ...links].join(' ')) };
  });

  function filterSources() {
    const terms = normalize(search.value).split(' ').filter(Boolean);
    const category = topic.value;
    const filtering = terms.length > 0 || category !== '0';
    let count = 0;
    for (const { item, text } of entries) {
      const match = (category === '0' || item.dataset.type === category) && terms.every(term => text.includes(term));
      if (match) count++;
      item.hidden = !match;
    }
    status.textContent = filtering ? `Wyniki · ${count} z ${entries.length}` : `Pozycje bibliograficzne · ${entries.length}`;
    empty.hidden = count > 0;
    list.hidden = !count || (!expanded && !filtering);
    clear.hidden = !filtering;
    more.hidden = filtering;
    more.setAttribute('aria-expanded', String(expanded));
    more.firstChild.textContent = expanded ? 'Zwiń bibliografię ' : 'Pokaż wszystkie źródła ';
  }

  function clearSearch() {
    search.value = '';
    topic.value = '0';
    filterSources();
  }

  search.addEventListener('input', filterSources);
  topic.addEventListener('change', filterSources);
  clear.addEventListener('click', () => {
    clearSearch();
    search.focus();
  });
  more.addEventListener('click', () => {
    expanded = !expanded;
    filterSources();
    if (!expanded) sources.scrollIntoView();
  });
  sources.querySelector('.src-tools').hidden = false;
  sources.querySelector('.counter').hidden = false;
  filterSources();

  // Obsłuż też istniejące odnośniki z regulaminu i ponowne użycie tego samego adresu.
  function reveal(hash) {
    // W widoku z ekranu wejścia wspólny pasek dopisuje prefiks do kotwic.
    const id = document.documentElement.classList.contains('vilda-dokument')
      ? hash.replace(/^#dokument-/, '') : hash.slice(1);
    const target = document.getElementById(id);
    if (!target || !page.contains(target)) return;
    if (target === sources || target === list) {
      expanded = true;
      clearSearch();
    }
    if (target.id === 'zastrzezenie') page.querySelector('#about-restrictions').open = true;
    if (target.tagName === 'DETAILS') target.open = true;
    const index = panels.indexOf(target);
    if (index >= 0) selectExample(index);
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  page.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link?.hash && link.href === location.href && !event.defaultPrevented &&
        !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      reveal(link.hash);
    }
  });
  window.addEventListener('hashchange', () => reveal(location.hash));
  if (location.hash) window.addEventListener('load', () => reveal(location.hash), { once: true });

  // Wydruk obejmuje wszystkie przykłady i źródła, bez zmiany widoku po powrocie.
  let previouslyClosed;
  window.addEventListener('beforeprint', () => {
    previouslyClosed = page.querySelectorAll('details:not([open])');
    previouslyClosed.forEach(detail => { detail.open = true; });
  });
  window.addEventListener('afterprint', () => {
    previouslyClosed?.forEach(detail => { detail.open = false; });
  });
})();
