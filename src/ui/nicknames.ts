import { randomBytes } from '../crypto/encoding';
import type { Locale } from '../i18n/translations';

const ADJECTIVES_EN = [
  'Silent', 'Night', 'Shadow', 'Cipher', 'Hidden', 'Distant', 'Cool', 'North',
  'Deep', 'Quiet', 'Swift', 'Calm', 'Cloud', 'Cosmic', 'Digital', 'Free',
];

const NOUNS_EN = [
  'Raven', 'Owl', 'Fox', 'Traveler', 'Scout', 'Wolf', 'Star', 'Wind',
  'Hawk', 'Ocean', 'River', 'Beacon', 'Compass', 'Drift', 'Gull', 'Peak',
];

const ADJECTIVES_TR = [
  'Sessiz', 'Gece', 'Golge', 'Sifreli', 'Gizli', 'Uzak', 'Serin', 'Kuzey',
  'Derin', 'Yalniz', 'Hizli', 'Sakin', 'Bulut', 'Kozmik', 'Dijital', 'Ozgur',
];

const NOUNS_TR = [
  'Kuzgun', 'Baykus', 'Tilki', 'Yolcu', 'Kasif', 'Kurt', 'Yildiz', 'Ruzgar',
  'Kartal', 'Deniz', 'Nehir', 'Fener', 'Pusula', 'Marti', 'Zirve', 'Rota',
];

export function generateRandomNickname(locale: Locale = 'en'): string {
  const bytes = randomBytes(3);
  const adjs = locale === 'tr' ? ADJECTIVES_TR : ADJECTIVES_EN;
  const nouns = locale === 'tr' ? NOUNS_TR : NOUNS_EN;
  const adj = adjs[bytes[0] % adjs.length];
  const noun = nouns[bytes[1] % nouns.length];
  const num = (bytes[2] % 90) + 10;
  return `${adj}${noun}${num}`;
}
