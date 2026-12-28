import { describe, expect, it } from 'vitest';
import { oknoZSilnikiem, wczytajDoOkna } from '../support/silnik-bmi.mjs';
import { clone, row } from './dorosly-wizyta-uprzaz.mjs';

// P-SPOZYCIE-DOROSLY: wizyta osoby dorosłej ma w zapisie wiersze „Wzrastania”, więc kolejność dwóch pomiarów z tego samego
// miesiąca wieku jest znana także po odświeżeniu strony i po ponownym otwarciu wizyty. Sam zapis sprawdza
// wzrastanie-doroslego-zapis.test.mjs. Dane fikcyjne.
const PID = 'pacjent-fikcyjny', VID = '11111111-1111-4111-8111-111111111111';

describe('wybór pomiaru, gdy tabela „Wzrastania” jest pusta (po odświeżeniu strony i po otwarciu zapisanej wizyty)', () => {
  const ZAPIS = [row('m-visit-a', 510, 165, 60), row('m-visit-b', 510, 165, 57.5)];
  const okno = ({ zapis = ZAPIS, tabela = [], wiersze = [57.5, 60], miesiac = 0 } = {}) => {
    const w = oknoZSilnikiem();
    w.VildaGrowthMode = { free: () => false, pro: () => true };
    w.collectAdvancedMeasurements = () => clone(tabela);
    w.getUserBasics = () => ({ ageMonths: 511 + miesiac, height: 165, weight: 57.3, sex: 'F' });
    w.VildaDataImportExport = { visitGrowthRows: () => clone(zapis) };
    wczytajDoOkna(w, 'vilda_tempo_wzrastania.js'); wczytajDoOkna(w, 'vilda_estimated_intake.js');
    // Zapis trzyma pomiar bieżącej wizyty przed wcześniejszymi z tego samego miesiąca, stąd 57,5 kg przed 60 kg.
    return w.VildaEstimatedIntake.rowsForCalculation([[504, 61], ...wiersze.map((weight) => [510, weight]), [511, 57.3]]
      .map(([ageMonths, weight]) => ({ ageMonths: ageMonths + miesiac, height: 165, weight }))).map((r) => r.weight);
  };
  it('liczy się późniejszy pomiar według wierszy zapamiętanych z wizytą', () => expect(okno()).toEqual([61, 57.5, 57.3]));
  it.each([['wizyta sprzed zmiany, bez wierszy', []], ['wiersze innej wizyty', null]])('%s: kolejność zostaje nieznana', (_, zapis) =>
    expect(okno({ zapis })).toEqual([61, 57.5, 60, 57.3]));
  it('wiersze widoczne w formularzu mają pierwszeństwo', () =>
    expect(okno({ tabela: [row('m-visit-b', 510, 165, 57.5), row('m-visit-a', 510, 165, 60)] })).toEqual([61, 60, 57.3]));
  it('pomiar dopisany po odświeżeniu strony liczy się jako nowszy od zapamiętanej wizyty', () => {
    const zapis = [row('m-visit-a', 510, 165, 60)], dopisany = row('m-reczny', 510, 165, 57.5);
    expect(okno({ zapis, tabela: [dopisany], wiersze: [60, 57.5] })).toEqual([61, 57.5, 57.3]);
    expect(okno({ zapis, tabela: [zapis[0], dopisany], wiersze: [60, 57.5] })).toEqual([61, 57.5, 57.3]); // przed odświeżeniem
  });
  it('u dziecka zapamiętane wiersze nie wchodzą do obliczeń', () => {
    const zapis = ZAPIS.map((r) => ({ ...r, ageMonths: r.ageMonths - 360 }));
    expect(okno({ zapis, miesiac: -360 })).toEqual([61, 57.5, 60, 57.3]);
  });
});
