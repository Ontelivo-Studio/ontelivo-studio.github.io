# FitPro

Web + mobilna (PWA) aplikacija za personalne trenere i njihove klijente.

- **Trener:** klijenti, članarine (mesečna / paket, uplate, dug, pauza), termini (nedeljni prikaz,
  ponavljanje, grupni treninzi, liste čekanja), planovi treninga, radno vreme.
- **Klijent:** početna sa sledećim treningom i svim akcijama na jednom mestu, zakazivanje u tri
  dodira (dan → vreme → potvrda), pomeranje treninga, otkazivanje sa jasnom posledicom (kasno
  otkazivanje troši trening iz paketa), lista čekanja, grupni treninzi, plan i težina, izvoz u kalendar.

Stack: React + TypeScript + Vite + vite-plugin-pwa, Supabase (prijava, baza, realtime).

## Pokretanje

```
npm install
npm run dev
```

Bez `.env` fajla aplikacija radi u **demo režimu**: bez prijave, svi podaci su u browseru.

## Povezivanje sa Supabase-om (pravi nalozi)

1. Napravi besplatan projekat na https://supabase.com.
2. U projektu otvori **SQL Editor**, nalepi ceo `supabase/schema.sql` i klikni **Run**.
3. U **Project Settings → API** kopiraj *Project URL* i *anon public* ključ.
4. Napravi fajl `.env` (vidi `.env.example`):
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=...
   ```
5. U **Authentication → URL Configuration** upiši adresu na kojoj je aplikacija (i `http://localhost:5173` za razvoj).
6. `npm run dev`. Prvo se registruj kao **trener**.

### Kako se klijent povezuje

Trener upiše klijentov mejl. Klijent se registruje kao „klijent” **istim mejlom** i nalog se
automatski poveže. Redosled nije bitan.

### Bezbednost

- Trener vidi i menja samo svoje podatke (Row Level Security).
- Klijent vidi samo svoje termine, grupne treninge svog trenera i zauzeta vremena (bez imena drugih).
- Klijent ništa ne menja direktno nego kroz serverske funkcije `client_*`, koje proveravaju
  radno vreme, zauzetost, pauzu članarine, kasno otkazivanje i listu čekanja.
- `anon` ključ je javan po dizajnu; zaštitu daju pravila u bazi.

## Build

```
npm run build   # dist/ može na bilo koji statički hosting (GitHub Pages, Netlify, Vercel)
```
