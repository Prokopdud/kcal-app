# Prokop Sync

Malý plugin do Obsidianu. Čte denní poznámku a pošle vybraná pole frontmatteru do tabulky `sleep_logs` v projektu kcal-app. Text poznámky se neposílá. Souhrn tréninku zpátky do poznámky tahle verze **nezapisuje** (další krok podle návrhu).

Veřejný klíč je předvyplněný (stejný jako `config.js`). Service-role klíč do pluginu nepatří a plugin ho odmítne.

## Co se posílá

| Pole v poznámce | Kam |
| --- | --- |
| `spanek` | `sleep_hours` — desetinné hodiny, `9,5` i `9.5` = 9,5 h (9 h 30 min). `9,30` je 9,3 h. |
| `energie`, `nalada`, `stres` | 1–10 |
| `trenink` | `0` / `1` |
| `kroky` | celé číslo |

`kcal`, `anki` a `trava` se nemění. Když pole ve frontmatteru smažeš, v `sleep_logs` se zapíše null. Smazání celé poznámky řádek v databázi nesmaže.

Složka denních poznámek je v nastavení. Výchozí je `03 Kalendář/Denní poznámky`. Plugin k tomu hledá `YYYY-MM-DD.md` i v kořeni vaultu (třeba dnešní poznámka). Soubory s „conflict“ v názvu přeskakuje.

## Instalace (až později, ručně)

1. V Obsidianu vypni Restricted mode (Nastavení → Community plugins), jinak plugin na iPhonu a iPadu nenaběhne.
2. Otevři vault **Prokop** (iCloud). Složka pluginů je `.obsidian/plugins/` uvnitř vaultu. Na Macu bývá vault v iCloudu jako `Obsidian/Prokop`.
3. Založ `.obsidian/plugins/prokop-sync/` a zkopíruj do ní z tohohle repa soubory `manifest.json`, `main.js` a `parse.js`. Nic se nesestavuje.
4. V Obsidianu plugin zapni, zkontroluj složku denních poznámek a přihlas se e-mailem a heslem jako v kcal appce. Heslo se neukládá, zůstane jen obnovovací token v datech pluginu na tom zařízení.
5. V Supabase musí běžet migrace `supabase/migrations/20261215120200_sleep_logs.sql` (a před ní jádro Fitka). Bez ní zápis spadne na chybějící tabulku.
6. Synchronizace běží po otevření Obsidianu, pár sekund po uložení denní poznámky a příkazem **Synchronizovat Fitko**.

Odhlášení v nastavení pluginu token smaže.

## Obousměrné denní review (verze 0.2)

Pro instalaci použijte sestavené soubory ze složky `bundle/`. Po úpravě zdrojů je znovu sestavte příkazem `node obsidian-plugin/build.js`.
Zápis zpět do poznámek je ve výchozím stavu vypnutý. Podrobnosti jsou v `integrations/README.md`.
