# Propojení osobního systému 2027

Každou věc zapíšete jednou a aplikace ji použije v denním review, plánu dne, stromu dovedností i cílech. Stav všech zdrojů najdete v menu **Propojení**.

## Jak se data ukládají

- Tabulka `link_observations` drží jednu hodnotu pro každý den, pole a zdroj, včetně času. Opakované odeslání nevytvoří duplicitu a starší hodnota nepřepíše novější.
- Z těchto hodnot se skládá jeden denní záznam. U každého pole je vidět hodnota, zdroj, čas a ostatní nahlášené hodnoty.

### Pravidla při neshodě

1. Ruční hodnota (z aplikace nebo z Obsidianu) má vždy přednost před automatickou (Zdraví, Anki).
2. Když upravíte hodnotu, kterou jste viděli, platí vaše nová úprava.
3. Když se stejné pole změnilo nezávisle v aplikaci i v Obsidianu, zůstane původní hodnota a v Propojení vyberete, která platí.
4. Dříve uložené review v aplikaci se nepřepíše. Rozdíl se ukáže v Propojení.
5. Při uložení review se jako ruční úprava berou jen pole, která jste změnili nebo na která jste klepli.
6. Ruční nastavení energie, dovednosti ve stromu nebo cíle má přednost před automatikou. Smazaná automatická položka se znovu nepřidá.

Vymazání hodnoty se mezi zdroji nepřenáší.

## Nasazení na server (jednou)

Nic z toho se nespouští samo.

1. Spusťte migraci `supabase/migrations/20261230120000_link_layer.sql`.
2. Nasaďte funkce: `supabase functions deploy link-ingest link-calendar --project-ref fsbuccsnbwxjxzshfndu`.
3. Pro obnovu kalendáře i při zavřené aplikaci nastavte tajemství `LINK_CRON_SECRET` (aspoň 24 znaků) a naplánujte volání:

```sql
-- Uložte stejné tajemství do Vaultu pod názvem link_cron_secret.
select cron.schedule('link-calendar', '*/30 * * * *', $$
  select net.http_post(
    url := 'https://fsbuccsnbwxjxzshfndu.supabase.co/functions/v1/link-calendar',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'link_cron_secret')),
    body := '{}'::jsonb
  );
$$);
```

Bez tohoto kroku se kalendář obnoví při otevření aplikace, pokud je starší než 30 minut.

## Obsidian

1. Zkopírujte `obsidian-plugin/bundle/main.js` a `obsidian-plugin/bundle/manifest.json` do `.obsidian/plugins/prokop-sync/` ve vaultu.
2. Zapněte plugin Prokop Sync a přihlaste se v jeho nastavení.
3. Zapněte **Zapisovat úpravy z aplikace do poznámek**. Ve výchozím stavu je zápis vypnutý.

Plugin mění jen dotčené řádky frontmatteru a obsah sekce `## 📝 Poznámka ke dni`. Spánek zapisuje s desetinnou čárkou. Nové poznámky nezakládá. Synchronizace běží po otevření Obsidianu, po úpravě poznámky a každých 5 minut, dokud je Obsidian otevřený.

## Google Kalendář

1. Na webu Google Kalendáře otevřete **Nastavení**, vyberte svůj kalendář a zkopírujte **Tajná adresa ve formátu iCal**.
2. Vložte ji v Propojení u Google Kalendáře.

Adresa zůstává jen na serveru. Zkoušky se poznají podle slov v názvu (zkouška, zápočet, test, kolokvium, přijímačky). Složitější měsíční opakování typu „první pondělí“ se nerozbalí přesně.

## Anki

1. V Propojení vytvořte token pro Anki.
2. Na počítači s Windows spusťte při otevřeném Anki:

```powershell
powershell -ExecutionPolicy Bypass -File .\anki-sync.ps1 -Setup
```

3. Pro pravidelné odesílání přidejte do Plánovače úloh spouštění `anki-sync.ps1` bez `-Setup`, například každou hodinu.

Skript používá jen čtecí akce AnkiConnect. Opakování z AnkiMobile na iPadu se objeví až po synchronizaci přes AnkiWeb do počítače.

## Apple Zdraví

Webová aplikace nemůže číst data ze Zdraví přímo. Posílá je zkratka v aplikaci Zkratky na iPhonu.

1. V Propojení vytvořte token pro Apple Zdraví.
2. Ve Zkratkách založte novou zkratku a přidejte:
   1. **Formátovat datum**: aktuální datum, vlastní formát `yyyy-MM-dd`. Uložte jako `Den`.
   2. **Najít vzorky Zdraví**: typ Kroky, datum zahájení je dnes, seskupit podle dne. **Získat podrobnosti vzorku Zdraví** › Hodnota. Uložte jako `Kroky`.
   3. **Najít vzorky Zdraví**: typ Analýza spánku, datum zahájení za poslední 1 den. Přidejte filtry, aby hodnota nebyla V posteli ani Bdění. **Získat podrobnosti vzorku Zdraví** › Doba trvání. **Vypočítat statistiku** › Součet. Převeďte na minuty akcí **Převést měření** a uložte jako `Spanek`.
   4. **Najít vzorky Zdraví**: typ Hmotnost, datum zahájení je dnes, seřadit od nejnovějšího, limit 1. **Získat podrobnosti vzorku Zdraví** › Hodnota. Uložte jako `Vaha`.
   5. **Získat obsah URL**: `https://fsbuccsnbwxjxzshfndu.supabase.co/functions/v1/link-ingest`, metoda POST, hlavička `x-link-token` s vaším tokenem, tělo JSON s poli `source` = `health`, `day` = Den, `steps` = Kroky, `sleep_minutes` = Spanek, `weight_kg` = Vaha.
3. Spusťte zkratku jednou ručně a povolte přístup ke Zdraví.
4. V záložce Automatizace vytvořte automatizaci **Denní doba**, například v 9:00 a 21:00, zvolte **Spustit ihned** a vyberte tuto zkratku.

Volitelně lze poslat i `kcal_burned` a `run_km`. Prázdné hodnoty se ignorují.

Omezení:

- Data přijdou jen tehdy, když zkratka proběhne. Při zamčeném iPhonu nemusí být data Zdraví dostupná.
- Spánek se zapíše jen tehdy, když ho do Zdraví ukládají hodinky nebo jiná aplikace.
- Pokud kroky měří iPhone i Apple Watch, porovnejte první výsledek s aplikací Zdraví. Při zdvojení omezte vzorky na jeden zdroj.
- Názvy akcí se mohou podle verze iOS mírně lišit.

## Cíle

Běh (km), čtení (strany), malování a psaní zapisujte v Denním review v části **Aktivity pro cíle**, nebo v Obsidianu do polí `beh`, `cteni`, `malovani` a `psani`. Odpovídající cíl se napojí sám a přičítá záznamy ode dne napojení. Tlačítko + u napojeného cíle zapíše hodnotu do dnešního dne.

## Testy

```
node --test os2027/*.test.js obsidian-plugin/*.test.js gym/*.test.js supabase/functions/link.test.mjs
```
