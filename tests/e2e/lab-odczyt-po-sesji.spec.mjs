import { test } from '@playwright/test';
import { sprawdzOdczytPoSesji } from '../support/lab-odczyt-po-sesji.mjs';

test('Lab odczytuje oczekujący wynik po zakończeniu przywracania sesji', sprawdzOdczytPoSesji);
