// Nazwa produktu dla testów: z tools/marka/marka.json, żeby zmiana nazwy nie wymagała poprawiania testów
// i żeby asercja „tego napisu nie ma” nie przechodziła tylko dlatego, że szuka dawnej nazwy (docs/MARKA.md).
import fs from 'node:fs';
import { wartosciMarki } from './marka.mjs';

export const { nazwa, krotka, etykieta, program, planPro } = wartosciMarki(JSON.parse(fs.readFileSync(new URL('../../tools/marka/marka.json', import.meta.url), 'utf8')));

/** Tekst jako dosłowny fragment wyrażenia regularnego. */
export const doslownie = (tekst) => tekst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
