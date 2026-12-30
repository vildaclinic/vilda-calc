// Kontakt nie pobiera kontekstu pacjenta ani konta. Do programu pocztowego
// przekazujemy jedynie adres i temat wybrany z poniższej listy.
(() => {
  'use strict';
  const page = document.getElementById('contact-page');
  const get = selector => page.querySelector(selector);
  const draft = get('#draft');
  const manual = get('#manual');
  const biuro = get('#main-address').textContent.trim();
  const nazwa = get('.eyebrow span').textContent.trim();
  // Powrót do góry nie powinien zasłaniać tematów w pierwszym widoku.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      document.body.classList.toggle('contact-at-start', entry.isIntersecting);
    });
    observer.observe(get('.contact-hero'));
  }

  const topics = {
    general: {
      title: 'Kontakt z zespołem',
      subject: 'pytanie o aplikację',
      advice: 'Opisz krótko, w czym potrzebujesz pomocy. Jeśli pytasz o konkretne narzędzie, podaj jego nazwę.'
    },
    tech: {
      title: 'Pomoc techniczna',
      subject: 'problem techniczny',
      advice: 'Napisz, na jakim urządzeniu i w jakiej przeglądarce pracujesz. Podaj nazwę modułu i opisz, po którym kroku pojawił się problem.'
    },
    clinic: {
      title: 'Uwagi merytoryczne',
      subject: 'uwaga merytoryczna',
      advice: 'Wskaż narzędzie lub materiał. Przy uwadze do obliczeń użyj fikcyjnych wartości z jednostkami. Podaj uzyskany i oczekiwany wynik oraz źródło, jeśli je znasz.'
    },
    idea: {
      title: 'Pomysł na rozwój',
      subject: 'pomysł na rozwój',
      advice: 'Opisz sytuację z pracy w gabinecie. Którą czynność można uprościć i jakiej funkcji Ci brakuje?'
    },
    partner: {
      title: 'Współpraca',
      subject: 'propozycja współpracy',
      advice: 'Przedstaw krótko cel projektu klinicznego lub edukacyjnego, proponowany zakres współpracy i dogodną formę kontaktu.'
    },
    privacy: {
      title: 'Ochrona danych osobowych',
      recipient: get('#iod-address').textContent.trim(),
      subject: 'ochrona danych osobowych',
      advice: 'Opisz pytanie dotyczące przetwarzania danych lub wskaż, z którego prawa chcesz skorzystać. W pierwszej wiadomości nie załączaj dokumentów.'
    },
    security: {
      title: 'Bezpieczeństwo aplikacji',
      // Dokładny temat zgłoszenia wymagany przez SECURITY.md.
      subject: '[BEZPIECZEŃSTWO vilda-calc]',
      advice: 'Wskaż moduł, wersję aplikacji, możliwe skutki i kroki odtworzenia na własnym koncie z fikcyjnymi danymi. Nie publikuj szczegółów zgłoszenia.'
    },
    formal: {
      title: 'Reklamacje i rozliczenia',
      recipient: get('#operator-address').textContent.trim(),
      subject: 'reklamacje i rozliczenia',
      advice: 'Opisz, której usługi dotyczy sprawa, kiedy wystąpił problem i jakiego rozwiązania oczekujesz. Nie przesyłaj danych karty płatniczej.'
    }
  };

  function showDraft(key) {
    const topic = topics[key];
    const address = topic.recipient || biuro;
    const subject = key === 'security' ? topic.subject : nazwa + ' – ' + topic.subject;
    get('#draft-title').textContent = topic.title;
    get('#recipient').textContent = address;
    get('#subject').textContent = subject;
    get('#advice').textContent = topic.advice;
    get('.recipient button').dataset.copy = address;
    get('.subjectline button').dataset.copy = subject;
    get('#draft a.primary').href = 'mailto:' + address + '?subject=' + encodeURIComponent(subject);
    get('#modal-status').hidden = true;
    get('#contact-status').hidden = true;
    draft.showModal();
    draft.scrollTop = 0;
  }

  let timer;
  async function copy(button) {
    const value = button.dataset.copy;
    const inDraft = draft.open;
    const status = get(inDraft ? '#modal-status' : '#contact-status');
    try {
      await navigator.clipboard.writeText(value);
      clearTimeout(timer);
      status.textContent = button.closest('.subjectline') ? 'Skopiowano temat' : 'Skopiowano adres';
      status.hidden = false;
      timer = setTimeout(() => { status.hidden = true; }, 2200);
    } catch {
      // Schowek może być niedostępny np. wewnątrz ramki albo po odmowie uprawnienia.
      if (inDraft !== draft.open || manual.open) return;
      const field = get('#copytext');
      field.value = value;
      manual.showModal();
      field.focus();
      field.select();
    }
  }

  for (const button of page.querySelectorAll('[data-draft]')) {
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', () => showDraft(button.dataset.draft));
  }
  for (const button of page.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', () => copy(button));
  }
  for (const button of page.querySelectorAll('[data-close]')) {
    button.addEventListener('click', () => button.closest('dialog').close());
  }
  for (const dialog of [manual, draft]) {
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  }

  const details = page.querySelectorAll('details');
  for (const section of details) {
    section.addEventListener('toggle', () => {
      if (!section.open) return;
      // Starsze przeglądarki nie grupują jeszcze elementów details według name.
      for (const other of details) {
        if (other !== section) other.open = false;
      }
      const rect = section.getBoundingClientRect();
      if (rect.top < 75 || rect.bottom > window.innerHeight - 90) {
        // Podczas płynnego przewijania przycisk potrafił uciec spod palca.
        section.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    });
  }
})();
