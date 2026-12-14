# Kcal

Osobní kalorický deník. Přihlášený deník, vlastní potraviny, voda, váha a cíle jsou v Supabase (projekt `kcal-app`). Vzhled přehledu je tmavý: černé pozadí, šedé karty, zelený akcent.

Živý web na GitHub Pages se touhle větví nemění. https://prokopdud.github.io/kcal-app/ pořád ukazuje `main`.

## Náhled

```bash
python3 -m http.server 3000
```

- http://localhost:3000/ — přihlášení, deník v účtu
- http://localhost:3000/?nahled=1 — stejné obrazovky s ukázkovými daty, nic se nezapisuje do Supabase

Site URL v Supabase pro e-mail je `http://localhost:3000`. Jinou adresu přidej v Authentication → URL Configuration. Nový účet se potvrzuje e-mailem.

## Co umí tahle větev

- Sken EAN z Přehledu, z hledání jídla i ze zásob. Pořadí: `foods.barcode` (sdílené i vlastní), pak Open Food Facts. Nalezený výrobek se uloží jako soukromá potravina (`owner_id`, `source = off`, značka, kategorie, obrázek). Neznámý kód otevře formulář s předvyplněným EAN.
- Kamera: `BarcodeDetector`, jinak ZXing 0.19 v prohlížeči, plus ruční EAN a fotka. Na iPhonu (Safari i Firefox) musí být stránka na HTTPS a povolený fotoaparát.
- Zásoby v `pantry_items`: přidat (hledání nebo sken), upravit množství, jednotku a spotřebu, smazat. Řazení podle data, odznaky Prošlé a Do 3 dnů.
- Hledání potravin po 50 záznamech, shoda i na značce (`name_search`). Obrázek se načítá lazy, bez něj je emoji.

## SQL, které je potřeba spustit ručně

Soubor `supabase/migrations/20261214_meals_and_food_display.sql` se sám nespouští. Dokud neběží, jdou zapsat snídaně, oběd a večeře. Dopolední svačina, odpolední svačina a druhá večeře potřebují rozšířenou kontrolu `diary_meal_check`. Stará hodnota `svacina` v omezení zůstává, aby `main` nepřestal zapisovat svačinu. Sloupce `category` a `image_url` na živém projektu už jsou; migrace je jen doplní, kdyby chyběly.

Sůl (5 g) a cukry (50 g) v kroužcích jsou orientační cíle, neukládají se do `user_goals`. Aktivita (spálené kcal) zůstává v prohlížeči, ne v účtu.
