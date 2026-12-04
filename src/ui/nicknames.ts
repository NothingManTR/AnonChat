import { randomBytes } from '../crypto/encoding';

const ADJECTIVES = [
  'Sessiz', 'Gece', 'Golge', 'Sifreli', 'Gizli', 'Uzak', 'Serin', 'Kuzey',
  'Derin', 'Yalniz', 'Hizli', 'Sakin', 'Bulut', 'Kozmik', 'Dijital', 'Ozgur',
];

const NOUNS = [
  'Kuzgun', 'Baykus', 'Tilki', 'Yolcu', 'Kasif', 'Kurt', 'Yildiz', 'Ruzgar',
  'Kartal', 'Deniz', 'Nehir', 'Fener', 'Pusula', 'Golge', 'Marti', 'Zirve',
];

export function generateRandomNickname(): string {
  const bytes = randomBytes(3);
  const adj = ADJECTIVES[bytes[0] % ADJECTIVES.length];
  const noun = NOUNS[bytes[1] % NOUNS.length];
  const num = (bytes[2] % 90) + 10;
  return `${adj}${noun}${num}`;
}

export const PUBLIC_ROOMS: ReadonlyArray<{ slug: string; title: string; desc: string }> = [
  { slug: 'genel', title: '#genel', desc: 'Serbest Türkçe anonim sohbet' },
  { slug: 'teknoloji', title: '#teknoloji', desc: 'Yazılım, gizlilik, açık kaynak' },
  { slug: 'gece-sohbeti', title: '#gece-sohbeti', desc: 'Gece kuşları ve uzun muhabbetler' },
  { slug: 'ingilizce', title: '#ingilizce', desc: 'English & global open lounge' },
];
