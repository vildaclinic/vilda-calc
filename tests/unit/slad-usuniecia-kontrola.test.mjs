import { afterEach, describe, expect, it } from 'vitest';
import { dwaUrzadzenia, klon, koniec, zegar } from '../support/dwa-urzadzenia-wizyta.mjs';
import { SEJF_Z_AUDYT } from '../support/free-jak-audyt.mjs';
import { readFileSync } from 'node:fs';
import { wytnijFunkcje } from './sesja-zapisu-uprzaz.mjs';

// P-SLAD-USUNIECIA (docs/clinical/ALGORITHMS.md): przypadki znalezione w niezależnej kontroli. Dane fikcyjne.
afterEach(koniec);

describe('P-SLAD-USUNIECIA • dawny pomiar poprawiony na obu urządzeniach', () => {
  // Dane fikcyjne. Dawny pomiar bez identyfikatora i bez dnia: 132 mies., 134,9 cm, 28 kg. Nikt go nigdzie nie usuwa.
  // Urządzenie A poprawia w nim jedną liczbę, urządzenie B (formularz otwarty wcześniej) też poprawia jedną liczbę.
  const lista = p => p.advanced.data.measurements;
  const kroki = {
    'A masa, B masa': [{ weight: 28.4 }, { weight: 28.6 }],
    'A wzrost, B wzrost': [{ height: 135.4 }, { height: 135.9 }],
    'A masa, B wzrost': [{ weight: 28.4 }, { height: 135.9 }],
    'A masa, B ta sama masa': [{ weight: 28.4 }, { weight: 28.4 }],
  };
  async function przebieg([naA, naB], { zrodla, nowaA, odp = 'scal' } = {}) {
    const d = await dwaUrzadzenia(p => { delete lista(p)[1].uid; p.ghTherapyPoints = []; }, 'pro', zrodla);
    d.odpowiadaj(odp);
    zegar(1); const stary = await d.otworzNowa(d.b);
    zegar(2);
    if (nowaA) { const n = await d.otworzNowa(d.a); Object.assign(lista(n.f)[1], naA); await n.zapisz(); }
    else await d.popraw(d.a, p => { Object.assign(lista(p)[1], naA); });
    await d.sync(d.a, d.b);
    zegar(3); Object.assign(lista(stary.f)[1], naB); await stary.zapisz();
    return { pytania: d.pytania.b.flat().map(i => [i.rodzaj, i.pomiar.ageMonths, i.pomiar.height, i.pomiar.weight]),
      miesiac132: lista(await d.glowa(d.b)).filter(r => r.ageMonths === 132).map(r => [r.height, r.weight]) };
  }
  describe('dawny pomiar poprawiony na obu urządzeniach', () => {
    it.each(Object.keys(kroki))('%s: nikt nie usunął, więc okno tego nie mówi, a pomiar zostaje', async nazwa => {
      for (const nowaA of [false, true]) {
        const stare = await przebieg(kroki[nazwa], { zrodla: SEJF_Z_AUDYT, nowaA }); await koniec();
        expect.soft(stare.miesiac132).toHaveLength(1);
        const nowe = await przebieg(kroki[nazwa], { nowaA }); await koniec();
        expect.soft(nowe.pytania.map(p => p[0])).not.toContain('usuniety');
        expect.soft(nowe.miesiac132).toHaveLength(1);
      }
    });
    it('sama poprawka masy nie zostawia śladu usunięcia', async () => {
      const d = await dwaUrzadzenia(p => { delete lista(p)[1].uid; p.ghTherapyPoints = []; });
      zegar(1); await d.popraw(d.a, p => { lista(p)[1].weight = 28.4; });
      expect((await d.glowa(d.a)).removedMeasurements || []).toEqual([]);
    });
  });
});

describe('P-SLAD-USUNIECIA • wiek i masa poprawione w jednym zapisie', () => {
  // Dane fikcyjne. Dawny pomiar bez identyfikatora poprawiony (wiek i masa), nie usunięty.
  const lista = p => p.advanced.data.measurements;
  it.each([undefined, '2025-12-10'])('wiek i masa w jednym zapisie, dzień %s: okno nie mówi „usunięty”', async dzien => {
    const d = await dwaUrzadzenia(p => { delete lista(p)[1].uid; if (dzien) lista(p)[1].dateISO = dzien; p.ghTherapyPoints = []; });
    zegar(1); const stary = await d.otworzNowa(d.b);
    zegar(2); await d.popraw(d.a, p => { Object.assign(lista(p)[1], { ageMonths: 131, ageYears: 131 / 12, weight: 28.4 }); });
    await d.sync(d.a, d.b);
    zegar(3); await stary.zapisz();
    expect(d.pytania.b.flat().map(i => i.rodzaj)).not.toContain('usuniety');
  });
});

describe('P-SLAD-USUNIECIA • to samo usunięcie na dwóch urządzeniach', () => {
  // Ten sam pomiar usunięty na obu urządzeniach przed synchronizacją. Dane fikcyjne.
  const lista = p => p.advanced.data.measurements;
  const usun = (d, v) => v.deleteMeasurementRow(d.patientId, { key: '132|134.90|28.00', uid: 'm-f-132', dateISO: null });
  describe.each([['ze śladem', undefined], ['bez P-SLAD-USUNIECIA', SEJF_Z_AUDYT]])('%s', (_, zrodla) => {
    it.each(['Usuń pomiar', 'Edytuj wizytę'])('to samo usunięcie na A i B (%s) nie jest konfliktem korekt', async sposob => {
      const d = await dwaUrzadzenia(undefined, 'pro', zrodla);
      const u = v => sposob === 'Usuń pomiar' ? usun(d, v) : d.popraw(v, p => { lista(p).splice(1, 1); });
      zegar(1); await u(d.a);
      zegar(2); await u(d.b);
      await d.sync(d.a, d.b); await d.sync(d.b, d.a);
      const alternatywy = [];
      for (const v of [d.a, d.b]) alternatywy.push((await d.glowa(v))._visitCorrection.alternatives.length);
      zegar(3);
      const zapis = await d.otworzNowa(d.b).then(n => n.zapisz()).then(() => 'zapisano', e => e.code || e.message);
      expect([alternatywy, zapis]).toEqual([[0, 0], 'zapisano']);
    });
  });
});

describe('P-SLAD-USUNIECIA • wybór wersji w konflikcie korekt', () => {
  // Konflikt korekt rozstrzygnięty na wersję, która pomiaru nie znała, gdy główną (późniejszą) korektą jest ta z pomiarem. Dane fikcyjne.
  const lista = p => p.advanced.data.measurements, ma = p => lista(p).some(r => r.uid === 'm-f-nowy');
  it('wybór wersji, która pomiaru nie znała, nie zostawia śladu usunięcia', async () => {
    const d = await dwaUrzadzenia();
    zegar(1); await d.popraw(d.a, p => { p.user.notatka = 'fikcyjna'; });
    zegar(2); await d.popraw(d.b, p => { lista(p).unshift({ ageMonths: 120, ageYears: 10, height: 127, weight: 24, uid: 'm-f-nowy' }); });
    zegar(3); const nowa = await d.otworzNowa(d.b);
    await d.sync(d.a, d.b);
    const row = await d.ostatnia(d.b);
    expect(ma(row.payload)).toBe(true);
    const wersja = klon(row.payload._visitCorrection.alternatives[0].payload);
    expect(ma(wersja)).toBe(false);
    zegar(4); await d.b.updateSnapshotPayload(d.patientId, row.snapshotId, wersja, { expectedVisit: await d.oczekiwana(d.b, row, true) });
    const slad = (await d.glowa(d.b)).removedMeasurements;
    zegar(5); await nowa.zapisz();
    expect([slad, d.pytania.b.flat().map(i => i.rodzaj), ma(await d.glowa(d.b))]).toEqual([undefined, [], true]);
  });
});

describe('P-SLAD-USUNIECIA • jeden pomiar usunięty tutaj, drugi na innym urządzeniu', () => {
  const L=p=>p.advanced.data.measurements, mies=p=>L(p).filter(r=>!r.ghSync).map(r=>r.ageMonths);
  const usun=async(d,v,m)=>{const e=(await v.listPatientTimelineEvents(d.patientId)).find(x=>x.type==='measurement'&&x.rowRef&&x.ageMonths===m);await v.deleteMeasurementRow(d.patientId,e.rowRef)};
  it('pacjent GH: 126 usunięty w formularzu, 138 usunięty na A i przyjęty: 126 nie wraca',async()=>{
    const d=await dwaUrzadzenia(p=>{Object.assign(p.ghTherapyPoints[0],{ageMonths:3,height:136,weight:28.8})});
    zegar(1);const n=await d.otworzNowa(d.b);
    L(n.f).push({ageMonths:135,ageYears:11.25,height:136,weight:28.8,ghSync:true,ghId:'gh-1'});
    L(n.f).splice(L(n.f).findIndex(r=>r.ageMonths===126),1);
    zegar(2);await usun(d,d.a,138);await d.sync(d.a,d.b);
    zegar(3);await n.zapisz();
    expect(d.pytania.b.flat().map(x=>[x.rodzaj,x.pomiar.ageMonths])).toEqual([['usuniety',138]]);
    expect(mies(await d.glowa(d.b))).toEqual([132]);
  });
  it('bez wzrostu rodziców: 132 usunięty tutaj, 138 na A: 132 nie wraca, a komentarz nowej wizyty zostaje',async()=>{
    const d=await dwaUrzadzenia(p=>{L(p).splice(0,1);p.ghTherapyPoints=[];delete p.advanced.motherHeight;Object.assign(p.advanced.data,{currentArrowEnabled:true,currentArrowComment:'stary'})});
    zegar(1);const n=await d.otworzNowa(d.b);
    L(n.f).splice(0,1);Object.assign(n.f.advanced.data,{currentArrowEnabled:true,currentArrowComment:'NOWY',currentHeight:139.6});
    zegar(2);await usun(d,d.a,138);await d.sync(d.a,d.b);
    zegar(3);await n.zapisz();const g=await d.glowa(d.b);
    expect([mies(g),g.advanced.data.currentArrowComment,g.advanced.data.currentHeight]).toEqual([[],'NOWY',139.6]);
  });
});

describe('P-SLAD-USUNIECIA • opis przycisku w oknie', () => {
  const L=p=>p.advanced.data.measurements, mies=p=>L(p).map(r=>r.ageMonths);
  const usun=async(d,v,m)=>{const e=(await v.listPatientTimelineEvents(d.patientId)).find(x=>x.type==='measurement'&&x.rowRef&&x.ageMonths===m);await v.deleteMeasurementRow(d.patientId,e.rowRef)};
  it('Free: okno nie obiecuje, że usunięte pomiary znikną, bo wracają',async()=>{
    const d=await dwaUrzadzenia(p=>{p.growthBasic={data:{measurements:klon(L(p))}}},'free');
    zegar(1);const baza=klon((await d.ostatnia(d.b)).payload),f=klon(baza);delete f._visitCorrection;f.user.weight=30;
    zegar(2);await usun(d,d.a,132);
    zegar(3);const p=klon((await d.ostatnia(d.a)).payload);delete p._visitCorrection;const b2=klon(p),nowy={ageMonths:120,ageYears:10,height:127,weight:24};
    L(p).push(nowy);p.growthBasic.data.measurements.push({...nowy});
    await d.a.savePatient(p,{patientId:d.patientId,dedup:false,baselinePayload:b2});await d.sync(d.a,d.b);
    zegar(4);await d.b.savePatient(f,{patientId:d.patientId,dedup:false,baselinePayload:baza});
    expect(mies(await d.glowa(d.b))).toContain(132);
    const src=readFileSync(new URL('../../vilda_auth_ui.js',import.meta.url),'utf8');
    let okno;const e=(tag,pola,dzieci=[])=>({tag,...pola,dzieci,focus(){}}),body={appendChild:x=>{okno=x},classList:{add(){},remove(){}}};
    Function('i','e','Gr4','Gs_pytanieZapisu', 'conflictLines',['conflictList','Gh2'].map(n=>wytnijFunkcje(src,n)).join('\n')+'\nreturn Gh2')({document:{body},VildaGrowthMode:{free:()=>true,pro:()=>false}},e,String,()=>()=>{},()=>[])({foreign:d.pytania.b[0]});
    expect(JSON.stringify(okno)).not.toContain('usunięte znikają');
  });
});

describe('P-SLAD-USUNIECIA • druga kontrola', () => {
  const lista = p => p.advanced.data.measurements, bezUid = p => { delete lista(p)[1].uid; p.ghTherapyPoints = []; };
  const wKarcie = async (d, v, mies) => {
    const { rowRef } = (await v.listPatientTimelineEvents(d.patientId)).find(e => e.type === 'measurement' && e.rowRef && e.ageMonths === mies);
    await v.deleteMeasurementRow(d.patientId, rowRef);
  };
  const kroki = {
    'dwa usunięcia': async (d, v) => { await wKarcie(d, v, 126); zegar(3); await wKarcie(d, v, 132); },
    'notatka i usunięcie': async (d, v) => { await d.popraw(v, p => { p.user.notatka = 'fikcyjna'; }); zegar(3); await wKarcie(d, v, 132); },
    'usunięcie i ponowne wpisanie': async (d, v) => {
      const wiersz = klon(lista((await d.ostatnia(v)).payload)[1]);
      await wKarcie(d, v, 132); zegar(3); await d.popraw(v, p => { lista(p).push(wiersz); });
    },
  };
  it.each(Object.keys(kroki).flatMap(k => [[k, 'z identyfikatorem', undefined], [k, 'bez identyfikatora', bezUid]]))('%s na obu urządzeniach, pomiar %s: jedna poprawka, bez konfliktu', async (nazwa, _, dane) => {
    const d = await dwaUrzadzenia(dane);
    zegar(1); await kroki[nazwa](d, d.a);
    zegar(4); await kroki[nazwa](d, d.b);
    await d.sync(d.a, d.b); await d.sync(d.b, d.a);
    for (const v of [d.a, d.b]) expect((await d.glowa(v))._visitCorrection.alternatives).toEqual([]);
    zegar(6); await (await d.otworzNowa(d.b)).zapisz();
  });

  it('duplikat usunięty na A w Karcie, a na B w „Edytuj wizytę”: jedna poprawka, bez konfliktu', async () => {
    const d = await dwaUrzadzenia(p => { lista(p).push({ ...lista(p)[1], uid: 'm-f-blizniak' }); });
    zegar(1); await d.a.deleteMeasurementRow(d.patientId, { key: '132|134.90|28.00', uid: 'm-f-blizniak', dateISO: null });
    zegar(2); await d.popraw(d.b, p => { lista(p).splice(lista(p).findIndex(r => r.uid === 'm-f-blizniak'), 1); });
    await d.sync(d.a, d.b); await d.sync(d.b, d.a);
    for (const v of [d.a, d.b]) {
      const glowa = await d.glowa(v);
      expect([glowa._visitCorrection.alternatives, lista(glowa).map(r => r.uid)]).toEqual([[], ['m-f-126', 'm-f-132']]);
    }
    zegar(3); await (await d.otworzNowa(d.b)).zapisz();
  });

  // Formularz ma na B wiek pomiaru, który na A poprawiono w całości: w tym miesiącu w bazie jest już pomiar. Bez identyfikatora mogą to
  // być dwa pomiary, więc zostają oba (P-BRAMA-DWA-OKNA), a okno nie mówi o usunięciu.
  it('pomiar poprawiony na obu urządzeniach na ten sam miesiąc nie znika', async () => {
    const d = await dwaUrzadzenia(bezUid);
    zegar(1); const n = await d.otworzNowa(d.b);
    zegar(2); await d.popraw(d.a, p => { Object.assign(lista(p)[1], { ageMonths: 133, ageYears: 133 / 12, height: 135.5, weight: 28.4 }); });
    await d.sync(d.a, d.b);
    zegar(3); Object.assign(lista(n.f)[1], { ageMonths: 133, ageYears: 133 / 12 }); await n.zapisz();
    expect(d.pytania.b.flat().map(i => i.rodzaj)).toEqual(['dodany']);
    expect(lista(await d.glowa(d.b)).filter(r => r.ageMonths === 133).map(r => [r.height, r.weight]).sort()).toEqual([[134.9, 28], [135.5, 28.4]]);
  });

  it('dawny pomiar, który w Karcie dostał identyfikator przed usunięciem: okno pyta', async () => {
    const d = await dwaUrzadzenia(bezUid);
    zegar(1); const n = await d.otworzNowa(d.b);
    zegar(2); await wKarcie(d, d.a, 138);
    zegar(3); await wKarcie(d, d.a, 132); await d.sync(d.a, d.b);
    zegar(4); await n.zapisz();
    expect(d.pytania.b.flat().map(i => [i.rodzaj, i.pomiar.ageMonths]).sort()).toEqual([['usuniety', 132], ['usuniety', 138]]);
    expect(lista(await d.glowa(d.b)).map(r => r.ageMonths)).toEqual([126]);
  });

  it('pomiar przyjęty z bazy, którego formularz nie przejął, nie jest potem uznany za usunięty', async () => {
    const miesiace = p => lista(p).map(r => r.ageMonths);
    const d = await dwaUrzadzenia(p => { p.ghTherapyPoints = []; });
    const wizyta = async (v, dzien, m) => { const n = await d.otworzNowa(v); n.f.visit.clinicalDateISO = n.f.user.measuredAtISO = dzien; n.f.user.ageMonths = m; return n; };
    zegar(1); const n = await wizyta(d.b, '2026-09-20', 9), stary = klon(n.f.advanced);
    zegar(2); const v2 = await wizyta(d.a, '2026-07-20', 7); await v2.zapisz();
    zegar(3); await (await wizyta(d.a, '2026-08-20', 8)).zapisz(); await d.sync(d.a, d.b);
    zegar(4); const wynik = await n.zapisz(), glowa = klon(await d.glowa(d.b)); delete glowa._visitCorrection;
    zegar(5); const f3 = await wizyta(d.a, '2026-09-25', 9);
    const s2 = (await d.a.getPatient(d.patientId)).snapshots.find(s => s.payload.visit.visitId === v2.visitId);
    await d.a.restoreSnapshotAsNew(d.patientId, s2.snapshotId); await d.sync(d.a, d.b);
    zegar(6); await d.b.savePatient({ ...klon(glowa), advanced: stary }, { patientId: d.patientId, dedup: false, baselinePayload: glowa,
      przyjeteZBazy: { patientId: d.patientId, wiersze: wynik.przyjeteZBazy } });
    await d.sync(d.b, d.a);
    zegar(7); await f3.zapisz();
    expect(d.pytania.a.flat().map(x => x.rodzaj)).not.toContain('usuniety');
    expect(miesiace(await d.glowa(d.a))).toContain(139);
  });
});
