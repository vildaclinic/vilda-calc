import { test } from '../support/test-czas.mjs';
import {
  f5PoAnulowaniuEdycji, f5PoDodaniuPunktu, f5PoDodaniuTuzPoStarcie, f5PoZapisieEdycji,
  edycjaNiePrzechodziDoWczytanego, edytujWDocProZKartyB, innyPacjentPoDodaniuPunktu, innyPacjentWTymSamymDokumencie,
  tenSamPacjentZachowujeWpis, wsteczPoZmianiePacjenta, wyczysc,
} from '../support/otylosc-formularz-pacjent.mjs';

// P-OTYLOSC-FORMULARZ-PACJENT (docs/clinical/ALGORITHMS.md) — komputer. Samodzielna strona docpro.html: formularz
// „Dodaj punkt” monitora leczenia otyłości nie przenosi danych na następnego pacjenta.
//   FP-1…FP-5 drogi, które pilnuje P-DOCPRO-PACJENT (2026-12-01): przechodziły też przed tą poprawką, dotąd bez testu
//             na samodzielnej stronie,
//   FP-6      „Wstecz”: przed poprawką w formularzu pacjenta B stało wszystkie siedem wartości pacjenta A,
//   FP-7      ten sam pacjent: niedodany wpis zostaje,
//   FP-8/9    niedokończona edycja punktu: przed poprawką nowa wizyta nadpisywała wcześniejszy punkt.
// Dane wyłącznie FIKCYJNE. Telefon: otylosc-formularz-pacjent-mobile.spec.mjs.
test.use({ serviceWorkers: 'block' });
test.setTimeout(150_000);

test('FP-1 inny pacjent („Odtwórz zapis”): niedodany wpis znika, podpowiadanie działa', ({ page }) => innyPacjentWTymSamymDokumencie(page, 'restore'));
test('FP-2 inny pacjent („Nowy pomiar”): niedodany wpis znika, podpowiadanie działa', ({ page }) => innyPacjentWTymSamymDokumencie(page, 'new'));
test('FP-3 inny pacjent po dodaniu punktu: wiek i lek znikają', ({ page }) => innyPacjentPoDodaniuPunktu(page));
test('FP-4 „Edytuj w DocPro →” z Karty innego pacjenta: w formularzu jest tylko jego punkt', ({ page }) => edytujWDocProZKartyB(page));
test('FP-5a „Wyczyść” z niedodanym wpisem, potem „Wstecz” do DocPro', ({ page }) => wyczysc(page, { wroc: 'wstecz' }));
test('FP-5b „Wyczyść” po dodaniu punktu', ({ page }) => wyczysc(page, { poDodaniu: true }));
test('FP-6 „Wstecz” po wczytaniu innego pacjenta na stronie Start: formularz jest pusty', ({ page }) => wsteczPoZmianiePacjenta(page));
test('FP-7 ten sam pacjent: niedodany wpis zostaje po odświeżeniu danych, „Wstecz” i F5', ({ page }) => tenSamPacjentZachowujeWpis(page));
test('FP-8 edycja punktu, ten sam pacjent wczytany ponownie: nowa wizyta nie nadpisuje punktu', ({ page }) => edycjaNiePrzechodziDoWczytanego(page, 'a'));
test('FP-9 edycja punktu, inny pacjent z punktami o tych samych numerach: nowa wizyta nie nadpisuje punktu', ({ page }) => edycjaNiePrzechodziDoWczytanego(page, 'kopia'));

// P-OTYLOSC-FORMULARZ-KOPIA: ten sam pacjent, F5 po czyszczeniu pól. Przed poprawką kopia robocza wpisywała je z powrotem.
test('FP-10 F5 po dodaniu punktu: masa, wzrost i data zostają puste, wizyta nie dodaje się drugi raz', ({ page }) => f5PoDodaniuPunktu(page));
test('FP-11 F5 po zapisie edycji: poprawione wartości nie wracają do formularza', ({ page }) => f5PoZapisieEdycji(page));
test('FP-12 F5 po „Anuluj edycję”: formularz zostaje pusty, wizyta bez niezapisanych zmian', ({ page }) => f5PoAnulowaniuEdycji(page));
test('FP-13 punkt dodany tuż po F5, potem znów F5: pola zostają puste', ({ page }) => f5PoDodaniuTuzPoStarcie(page));
