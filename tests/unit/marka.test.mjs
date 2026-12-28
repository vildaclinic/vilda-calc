import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wartosciMarki, wpiszMarke, wpiszMarkeWszedzie, wystapieniaNazwy } from '../support/marka.mjs';

const json = (p) => JSON.parse(fs.readFileSync(`tools/marka/${p}.json`, 'utf8'));
const marka = json('marka');
const miejsca = json('miejsca');
const wyjatki = json('wyjatki');
const pliki = new Map([...fs.readdirSync('.').filter((p) => p.endsWith('.html')), 'manifest.json'].map((p) => [p, fs.readFileSync(p, 'utf8')]));
const zNazwa = (nazwa) => ({ wartosci: { nazwa }, znane: Object.fromEntries(Object.entries(marka.znane).map(([p, v]) => [p, [...v, p === 'planPro' ? `${nazwa} PRO` : nazwa]])) });
const naWszystkich = (zestaw, m, wpisy = miejsca) => wpiszMarkeWszedzie({ pliki: zestaw, marka: m, miejsca: wpisy, wyjatki });
const zmienione = (m) => {
  const w = naWszystkich(pliki, m);
  expect(w.bledy).toEqual([]);
  return new Map([...pliki].map(([p, t]) => [p, w.zmiany.get(p) ?? t]));
};
const wszystkie = (zestaw, re) => [...zestaw.values()].flatMap((t) => t.match(re) || []);

describe('nazwa produktu na stronach i w manifeście', () => {
  it('obecne strony zgadzają się z marka.json co do bajtu', () => {
    const w = naWszystkich(pliki, marka);
    expect(w.bledy).toEqual([]);
    expect([...w.zmiany.keys()]).toEqual([]);
  });

  it('zmyślona nazwa trafia wszędzie, a dawna zostaje tylko w wyjątkach', () => {
    const nowe = zmienione(zNazwa('Nazwa Testowa'));
    const zostalo = [...nowe].flatMap(([p, t]) => wystapieniaNazwy(t, marka).map((w) => `${p}: ${w.tekst}`)).sort();
    expect(zostalo).toEqual(['polityka-prywatnosci.html: Vilda', 'regulamin.html: Vilda', 'regulamin.html: wagaiwzrost.pl']);
    expect(nowe.get('notatki.html')).toContain('<title>Notatnik – Nazwa Testowa</title>');
    expect(nowe.get('subskrypcja.html')).toContain('<title>Nazwa Testowa PRO — Plany i dostęp</title>');
    expect(JSON.parse(nowe.get('manifest.json'))).toMatchObject({ name: 'Nazwa Testowa', short_name: 'Nazwa Testowa', id: './' });
    const poraz2 = naWszystkich(nowe, zNazwa('Nazwa Testowa'));
    expect(poraz2.bledy).toEqual([]);
    expect(poraz2.zmiany.size).toBe(0);
  });

  it('zmiana nie rusza adresów, poczty, operatora ani wersji plików', () => {
    const nowe = zmienione(zNazwa('Nazwa Testowa'));
    for (const re of [/(?:https?|wss?):\/\/[^\s"'<>;)]+/g, /[\w.+-]+@[\w-]+\.[\w.]+/g, /Vilda(?:\s|&nbsp;)+Clinic/g, /[?&]v=[\w.-]+/g, /(?:src|href)="[^"]*"/g]) {
      expect(wszystkie(pliki, re).length).toBeGreaterThan(0);
      expect(wszystkie(nowe, re)).toEqual(wszystkie(pliki, re));
    }
  });

  it('znaki specjalne są zapisane właściwie dla HTML i JSON, a powrót do dawnej nazwy działa', () => {
    const trudna = 'A&B "C" <d> $& \\';
    const nowe = zmienione(zNazwa(trudna));
    expect(JSON.parse(nowe.get('manifest.json')).name).toBe(trudna);
    expect(nowe.get('notatki.html')).toContain('<title>Notatnik – A&amp;B &quot;C&quot; &lt;d&gt; $&amp; \\</title>');
    for (const t of nowe.values()) for (const [, blok] of t.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) expect(() => JSON.parse(blok)).not.toThrow();
    const powrot = naWszystkich(nowe, { ...zNazwa(trudna), wartosci: marka.wartosci });
    expect(powrot.bledy).toEqual([]);
    const spacje = (t) => t.replace(/\u00a0|&nbsp;/g, ' ');
    for (const [p, t] of pliki) expect(spacje(powrot.zmiany.get(p) ?? nowe.get(p))).toBe(spacje(t));
  });

  it('jeden błąd w jednym pliku wstrzymuje zapis wszystkich plików', () => {
    const zepsute = new Map(pliki).set('notatki.html', pliki.get('notatki.html').replace('<title>Notatnik – ', '<title>Notes – '));
    const w = naWszystkich(zepsute, zNazwa('Nazwa Testowa'));
    expect(w.zmiany.size).toBe(0);
    expect(w.bledy.join('\n')).toContain('notatki.html: wzorzec');
  });
});

describe('kontrola nazwy spoza rejestru', () => {
  const sprawdz = (tresc, reszta = {}) => wpiszMarke({ plik: 'x.html', tresc, marka, miejsca: [], wyjatki: [], ...reszta }).bledy;

  it.each(['<p>Waga i wzrost</p>', '<p>Waga&nbsp;i\n wzrost</p>', '<p>kup Vilda PRO.</p>', '<p>okna Vildy</p>', '<p>Waga&#160;i&#xa0;wzrost</p>', "<script>alert('Błąd.\\nWaga i wzrost')</script>", '<p>www.x i wagaiwzrost.pl</p>'])('zgłasza %j', (tresc) => {
    expect(sprawdz(tresc)).toHaveLength(1);
  });

  it.each(['<p>Vilda&nbsp;Clinic sp. z o.o.</p>', '<a href="https://wagaiwzrost.pl/">x</a>', '<!-- Waga i wzrost -->', '<p>Podaj wagę i wzrost</p>', '<script>window.VildaVault; "vilda-pro-plan-v1"</script>', '<p>biuro@wagaiwzrost.pl</p>'])('pomija %j', (tresc) => {
    expect(sprawdz(tresc)).toEqual([]);
  });

  it('dawną nazwę zgłasza także po zmianie, z numerem linii i podpowiedzią', () => {
    const [blad] = sprawdz('<p>\nWaga i wzrost</p>', { marka: zNazwa('Nazwa Testowa') });
    expect(blad).toContain('x.html:2: nazwa „Waga i wzrost” spoza rejestru');
    expect(blad).toContain('tools/marka/miejsca.json');
  });

  it('wymaga dopisania nowej wartości do listy znanych nazw', () => {
    const w = naWszystkich(pliki, { ...marka, wartosci: { nazwa: 'Nazwa Testowa' } });
    expect(w.zmiany.size).toBe(0);
    expect(w.bledy[0]).toContain('znane.nazwa');
  });

  it('puste pola biorą nazwę, a pusta nazwa jest błędem', () => {
    expect(wartosciMarki({ wartosci: { nazwa: 'X' } })).toEqual({ nazwa: 'X', krotka: 'X', etykieta: 'X', program: 'X', planPro: 'X PRO' });
    expect(() => wartosciMarki({ wartosci: { nazwa: ' ' } })).toThrow('nazwa');
  });
});
