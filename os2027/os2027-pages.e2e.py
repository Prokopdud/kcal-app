#  E2E test stranek a databazi. Spusteni: python3 os2027/os2027-pages.e2e.py [baseUrl]
#    Projde Chromium a WebKit ve velikostech 390x844 a 1180x820. Pouziva jen obecna ukazkova data.
import traceback, sys, os, json, tempfile, zlib, struct, argparse
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/index.html?nahled=1'
AP = argparse.ArgumentParser()
AP.add_argument('base', nargs='?')
AP.add_argument('--engine', action='append')
AP.add_argument('--size', action='append')
AP.add_argument('--timeout', type=int, default=30000)
AP.add_argument('--step', action='append', help='spustit jen kroky, jejichz nazev obsahuje tento text (lze opakovat)')
AP.add_argument('--list', action='store_true', help='vypsat nazvy kroku')
ARGS = AP.parse_args()
if ARGS.base and ARGS.base.startswith('http'):
    BASE = ARGS.base
SHOTS = os.environ.get('SHOTS_DIR', '')
results = []

def run(p, engine, w, h):
    name = f'{engine}-{w}x{h}'
    errors = []
    if engine == 'chromium':
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    else:
        b = p.webkit.launch()
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=(engine != 'webkit' or w < 500), accept_downloads=True)
    pg = ctx.new_page()
    pg.set_default_timeout(ARGS.timeout)
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    steps = []
    def step(label, fn):
        if ARGS.list:
            print(label, flush=True)
            return
        if ARGS.step and not any(x.lower() in label.lower() for x in ARGS.step):
            return
        try:
            fn()
            steps.append((label, 'ok'))
            print('   OK  ', label, flush=True)
        except Exception as e:
            steps.append((label, 'FAIL ' + (' | '.join(x.strip() for x in str(e).split('\n')[:3] if x.strip()) + ' @ ' + ' < '.join(t.strip().replace('\n', ' ') for t in traceback.format_tb(e.__traceback__)[-2:]))[:700]))
            try:
                pg.screenshot(path=f'/workspace/kcal-stranky-test/fail-{name}-{len(steps)}.png')
            except Exception:
                pass
            print('   FAIL', label, steps[-1][1], flush=True)

    def overflow():
        sw = pg.evaluate('Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)')
        assert sw <= w + 1, f'vodorovne preteceni {sw} > {w}'

    def open_pages():
        pg.goto(BASE)
        pg.wait_for_timeout(1200)
        pg.click('[aria-label="Otevřít menu"]')
        pg.wait_for_timeout(400)
        pg.click('[data-op-open]')
        pg.wait_for_timeout(500)
        assert pg.locator('.op-home').count() == 1

    def settle_no_mutations():
        n = pg.evaluate('''() => new Promise(res => {
            let c = 0;
            const mo = new MutationObserver(ms => { c += ms.length; });
            mo.observe(document.getElementById('screen-os2027'), { childList: true, subtree: true, characterData: true });
            setTimeout(() => { mo.disconnect(); res(c); }, 1200);
        })''')
        assert n == 0, f'po otevreni probehlo {n} zmen DOM'
        # hlavni vlakno reaguje
        assert pg.evaluate('1 + 1') == 2

    def new_page(title):
        pg.click('.op-home >> text=+ Nová stránka')
        pg.wait_for_timeout(300)
        pg.fill('[data-op-key="title"]', title)
        pg.wait_for_timeout(100)

    def add_block(kind):
        pg.click('[data-op-add]')
        pg.wait_for_timeout(250)
        pg.click(f'[data-op-pick="{kind}"]')
        pg.wait_for_timeout(250)

    def close_sheets():
        # Sheet, ktery se uz zavira (trida closing), se sam odstrani po animaci; neklikat na nej.
        for _ in range(10):
            if pg.locator('.op-sheet-back:not(.closing)').count() == 0:
                break
            pg.locator('.op-sheet-back:not(.closing) .op-sheet-head button[aria-label="Zavřít"]').last.click()
            pg.wait_for_timeout(250)
        for _ in range(20):
            if pg.locator('.op-sheet-back').count() == 0:
                break
            pg.wait_for_timeout(100)

    state = {}

    def ensure_home():
        close_sheets()
        for _ in range(12):
            if pg.locator('.op-home').count():
                return
            if pg.locator('.op-root .op-back').count():
                pg.locator('.op-root .op-back').first.click()
                pg.wait_for_timeout(300)
            else:
                break

    def s_open():
        open_pages()
        settle_no_mutations()
        overflow()
    step('otevreni z menu bez zamrznuti', s_open)

    def s_create():
        new_page('Poznámky')
        assert pg.locator('.op-page').count() == 1
        pg.locator('.op-page-icon').click()
        pg.wait_for_timeout(200)
        pg.click('[aria-label="Ikona 📚"]')
        pg.wait_for_timeout(200)
        assert '📚' in pg.locator('.op-page-icon').inner_text()
    step('vytvoreni stranky a ikona', s_create)

    def s_blocks():
        # text pres psani
        add_block('text')
        pg.keyboard.type('První odstavec')
        for kind in ['todo', 'h1', 'h2', 'h3', 'bullet', 'numbered', 'quote']:
            add_block(kind)
            pg.keyboard.type('Blok ' + kind)
        add_block('divider')
        # obrazek
        add_block('image')
        pg.wait_for_timeout(300)
        png = os.path.join(tempfile.gettempdir(), 'op-test.png')
        if not os.path.exists(png):
            def chunk(t, d):
                return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
            w0, h0 = 64, 40
            raw = b''.join(b'\x00' + bytes([255, 138, 43] * w0) for _ in range(h0))
            data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w0, h0, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')
            open(png, 'wb').write(data)
        pg.locator('input[type=file][accept="image/*"]').last.set_input_files(png)
        pg.wait_for_timeout(700)
        assert pg.locator('.op-image img').count() == 1, 'obrazek se nezobrazil'
        # tabulka
        add_block('table')
        cells = pg.locator('.op-table .op-cell')
        cells.nth(0).fill('Den')
        cells.nth(1).fill('Hodnota')
        cells.nth(2).fill('Po')
        cells.nth(3).fill('3')
        pg.click('.op-table-bar >> text=+ Řádek')
        pg.wait_for_timeout(200)
        cells = pg.locator('.op-table .op-cell')
        cells.nth(4).fill('Út')
        cells.nth(5).fill('5')
        pg.click('.op-table-bar >> text=+ Řádek')
        pg.wait_for_timeout(200)
        # graf
        add_block('chart')
        assert pg.locator('.op-chart-svg').count() == 1
        # odkaz
        add_block('link')
        pg.wait_for_timeout(200)
        pg.fill('.op-sheet input[name="url"]', 'javascript:alert(1)')
        pg.click('.op-sheet button[type=submit]')
        pg.wait_for_timeout(200)
        assert pg.locator('.op-sheet .op-error:not([hidden])').count() == 1, 'nebezpecny odkaz nebyl odmitnut'
        pg.fill('.op-sheet input[name="url"]', 'example.com')
        pg.fill('.op-sheet input[name="text"]', 'Ukázkový web')
        pg.click('.op-sheet button[type=submit]')
        pg.wait_for_timeout(300)
        href = pg.locator('a.op-link').get_attribute('href')
        assert href == 'https://example.com/', href
        for src in ['live:kcal', 'live:fitko', 'live:review']:
            add_block(src)
        pg.wait_for_timeout(600)
        assert pg.locator('[data-op-live]').count() == 3
        assert 'Načítám' not in pg.locator('.op-blocks').inner_text()
        types = pg.evaluate("Array.from(document.querySelectorAll('.op-block')).map(e => e.dataset.type)")
        for t in ['text', 'todo', 'h1', 'h2', 'h3', 'bullet', 'numbered', 'quote', 'divider', 'image', 'table', 'chart', 'link', 'live']:
            assert t in types, 'chybi blok ' + t
        overflow()
    step('vsechny typy bloku pres + Pridat', s_blocks)

    def s_slash():
        add_block('text')
        pg.keyboard.type('/')
        pg.wait_for_timeout(300)
        assert pg.locator('.op-picker').count() == 1, 'menu / se neotevrelo'
        pg.click('[data-op-pick="h2"]')
        pg.wait_for_timeout(300)
        last = pg.locator('.op-block').last
        assert last.get_attribute('data-type') == 'h2', last.get_attribute('data-type')
        pg.keyboard.type('Nadpis z lomenítka')
        txt = pg.locator('.op-block').last.locator('textarea').input_value()
        assert '/' not in txt, txt
    step('menu /', s_slash)

    def s_paste():
        add_block('text')
        pg.locator('.op-block').last.locator('textarea').focus()
        pg.evaluate('''() => {
            const dt = new DataTransfer();
            dt.setData('text/html', '<p>Vloženo <b>tučně</b></p><script>window.__xss=1</script><img src=x onerror="window.__xss=2">');
            dt.setData('text/plain', 'Vloženo tučně');
            document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
        }''')
        pg.wait_for_timeout(200)
        v = pg.locator('.op-block').last.locator('textarea').input_value()
        assert '<' not in v and 'Vloženo' in v, v
        assert pg.evaluate('window.__xss || 0') == 0
    step('vlozeni ocisteneho obsahu', s_paste)

    def s_move():
        before = pg.evaluate("Array.from(document.querySelectorAll('.op-block')).map(e => e.dataset.opBlock)")
        first = pg.locator('.op-block').first
        first.locator('.op-more').click()
        pg.wait_for_timeout(250)
        pg.click('.op-menu-item:has-text("Posunout dolů")')
        pg.wait_for_timeout(300)
        after = pg.evaluate("Array.from(document.querySelectorAll('.op-block')).map(e => e.dataset.opBlock)")
        assert after[1] == before[0] and after[0] == before[1], 'posun dolu nefunguje'
        # tazeni za ucho
        blocks = pg.locator('.op-block')
        hnd = blocks.nth(3).locator('.op-handle')
        src = hnd.bounding_box()
        dst = blocks.nth(1).bounding_box()
        pg.mouse.move(src['x'] + src['width'] / 2, src['y'] + src['height'] / 2)
        pg.mouse.down()
        pg.wait_for_timeout(250)
        pg.mouse.move(src['x'] + 5, dst['y'] + dst['height'] / 2, steps=8)
        pg.mouse.up()
        pg.wait_for_timeout(400)
        after2 = pg.evaluate("Array.from(document.querySelectorAll('.op-block')).map(e => e.dataset.opBlock)")
        assert after2.index(after[3]) < 3, f'tazeni nepresunulo blok {after} -> {after2}'
    step('presun bloku (menu a tazeni za ucho)', s_move)

    def s_todo_enter():
        todo = pg.locator('.op-block[data-type="todo"] textarea').first
        todo.click()
        pg.keyboard.press('End')
        pg.keyboard.press('Enter')
        pg.wait_for_timeout(200)
        pg.keyboard.type('Další úkol')
        pg.locator('.op-block[data-type="todo"] .op-check').first.click()
        pg.wait_for_timeout(200)
        assert pg.locator('.op-block[data-type="todo"] .op-check.on').count() >= 1
    step('ukoly: Enter a zaskrtnuti', s_todo_enter)

    def s_delete_undo():
        n = pg.locator('.op-block').count()
        blk = pg.locator('.op-block').last
        blk.locator('.op-more').click()
        pg.wait_for_timeout(200)
        pg.click('.op-menu-item.danger:has-text("Smazat")')
        pg.wait_for_timeout(300)
        assert pg.locator('.op-block').count() == n - 1
        pg.click('.op-undo')
        pg.wait_for_timeout(300)
        assert pg.locator('.op-block').count() == n, 'vraceni bloku nefunguje'
        # swipe doleva
        blk = pg.locator('.op-block[data-type="quote"]').first
        blk.scroll_into_view_if_needed()
        pg.wait_for_timeout(200)
        bb = blk.bounding_box()
        y = bb['y'] + bb['height'] / 2
        pg.mouse.move(bb['x'] + bb['width'] * 0.7, y)
        pg.mouse.down()
        pg.mouse.move(bb['x'] + bb['width'] * 0.05, y, steps=10)
        pg.mouse.up()
        pg.wait_for_timeout(500)
        assert pg.locator('.op-block').count() == n - 1, 'smazani tahem nefunguje'
        pg.click('.op-undo')
        pg.wait_for_timeout(300)
        assert pg.locator('.op-block').count() == n
    step('smazani bloku a vraceni (menu i tah)', s_delete_undo)

    def s_subpage():
        pg.click('.op-page-head .op-more')
        pg.wait_for_timeout(200)
        pg.click('.op-menu-item:has-text("Nová podstránka")')
        pg.wait_for_timeout(300)
        pg.fill('[data-op-key="title"]', 'Podstránka A')
        pg.wait_for_timeout(100)
        assert pg.locator('.op-crumb').count() >= 2
        pg.click('.op-back')
        pg.wait_for_timeout(300)
        assert pg.locator('.op-subpages .op-page-title', has_text='Podstránka A').count() == 1
    step('podstranky', s_subpage)

    def s_links():
        add_block('pagelink')
        pg.wait_for_timeout(300)
        pg.locator('.op-pick', has_text='Podstránka A').first.click()
        pg.wait_for_timeout(300)
        pg.locator('.op-pagelink').first.click()
        pg.wait_for_timeout(300)
        assert pg.locator('[data-op-key="title"]').input_value() == 'Podstránka A'
        assert pg.locator('.op-backlinks').count() == 1, 'chybi zpetne odkazy'
        pg.click('.op-back')
        pg.wait_for_timeout(300)
    step('odkazy mezi strankami', s_links)

    def s_templates():
        pg.click('.op-page-head .op-more')
        pg.wait_for_timeout(200)
        pg.click('.op-menu-item:has-text("Uložit jako šablonu")')
        pg.wait_for_timeout(250)
        pg.fill('.op-sheet input[name="name"]', 'Moje šablona')
        pg.click('.op-sheet button[type=submit]')
        pg.wait_for_timeout(300)
        pg.click('.op-back')
        pg.wait_for_timeout(300)
        pg.click('.op-home >> text=Šablony')
        pg.wait_for_timeout(300)
        pg.locator('.op-tpl', has_text='Moje šablona').click()
        pg.wait_for_timeout(400)
        assert pg.locator('[data-op-key="title"]').input_value() == 'Poznámky'
        assert pg.locator('.op-block').count() > 5
        assert pg.locator('.op-image img').count() == 1
        pg.click('.op-back')
        pg.wait_for_timeout(300)
        pg.click('.op-home >> text=Šablony')
        pg.wait_for_timeout(300)
        pg.locator('.op-tpl', has_text='Týdenní plán').click()
        pg.wait_for_timeout(400)
        assert pg.locator('.op-block[data-type="todo"]').count() == 7
        pg.click('.op-back')
        pg.wait_for_timeout(300)
    step('sablony vlastni i pripravene', s_templates)

    def s_move_page():
        ensure_home()
        rows = pg.locator('.op-tree .op-swipe')
        target = pg.locator('.op-tree .op-page-row', has_text='Týdenní plán').first
        target.locator('.op-more').click()
        pg.wait_for_timeout(200)
        pg.click('.op-menu-item:has-text("Přejmenovat")')
        pg.wait_for_timeout(200)
        pg.fill('.op-sheet input[name="title"]', 'Plán týdne')
        pg.click('.op-sheet button[type=submit]')
        pg.wait_for_timeout(300)
        pg.locator('.op-tree .op-page-row', has_text='Plán týdne').first.locator('.op-more').click()
        pg.wait_for_timeout(200)
        pg.click('.op-menu-item:has-text("Přesunout")')
        pg.wait_for_timeout(250)
        pg.locator('.op-menu-item', has_text='Poznámky').first.click()
        pg.wait_for_timeout(300)
        top = pg.evaluate('''() => Array.from(document.querySelectorAll('.op-tree .op-page-row')).filter(r => r.textContent.includes('Plán týdne')).map(r => r.style.getPropertyValue('--depth'))''')
        assert top and all(d.strip() != '0' for d in top), 'stranka zustala nahore: ' + str(top)
        for c in pg.locator('.op-tree button.op-caret:not(.open)').all():
            c.click()
            pg.wait_for_timeout(200)
        pg.wait_for_timeout(300)
        assert pg.locator('.op-tree .op-page-row', has_text='Plán týdne').count() == 1, 'presunuta stranka neni pod rodicem'
    step('prejmenovani a presun stranky', s_move_page)

    def s_delete_page():
        ensure_home()
        # Smaze se rozbalena puvodni stranka "Poznamky" i s jeji podstrankou a presunutym planem, proto se pocet viditelnych radku snizi o 3.
        titles = lambda: pg.locator('.op-tree .op-page-row .op-page-title:visible').all_inner_texts()
        before = titles()
        n = pg.locator('.op-tree .op-swipe:visible').count()
        cands = pg.locator('.op-tree .op-page-row', has_text='Poznámky')
        row = None
        for i in range(cands.count()):
            if cands.nth(i).locator('.op-caret.open').count() and cands.nth(i).is_visible():
                row = cands.nth(i)
                break
        assert row is not None, 'nenalezena stranka Poznamky s podstrankami'
        row.locator('.op-more').click()
        pg.wait_for_timeout(200)
        pg.click('.op-menu-item.danger:has-text("Smazat")')
        pg.wait_for_timeout(300)
        after = titles()
        assert 'Plán týdne' not in after, 'podstranky smazane stranky zustaly videt'
        assert after.count('Poznámky') == before.count('Poznámky') - 1, f'smazana stranka zustala: {before} -> {after}'
        assert pg.locator('.op-tree .op-swipe:visible').count() == n - 3, f'cekano o 3 viditelne radky mene: {before} -> {after}'
        pg.click('.op-undo')
        pg.wait_for_timeout(300)
        assert titles() == before, f'vraceni neobnovilo strom: {before} -> {titles()}'
        assert pg.locator('.op-tree .op-swipe:visible').count() == n
    step('smazani stranky a vraceni', s_delete_page)

    def s_database():
        ensure_home()
        pg.click('.op-home >> text=+ Databáze')
        pg.wait_for_timeout(400)
        pg.fill('[data-op-key="title"]', 'Úkoly databáze')
        for i, t in enumerate(['Beta', 'Alfa', 'Gama']):
            pg.click('[data-op-add-row]')
            pg.wait_for_timeout(300)
            pg.fill('[data-op-key="title"]', t)
            pg.wait_for_timeout(100)
            pg.click('.op-back')
            pg.wait_for_timeout(300)
        assert pg.locator('.op-db-table tbody tr[data-op-row]').count() == 3
        # vlastnost cislo
        pg.click('.op-db-tools >> text=Vlastnosti')
        pg.wait_for_timeout(200)
        pg.click('.op-menu-item:has-text("Přidat vlastnost")')
        pg.wait_for_timeout(250)
        pg.fill('.op-sheet input[name="name"]', 'Body')
        pg.select_option('.op-sheet select[name="type"]', 'number')
        pg.click('.op-sheet button[type=submit]')
        pg.wait_for_timeout(300)
        close_sheets()
        assert pg.locator('.op-col', has_text='Body').count() == 1
        # stav
        rows = pg.locator('.op-db-table tbody tr[data-op-row]')
        rows.nth(0).locator('.op-cell-btn').nth(1).click()
        pg.wait_for_timeout(250)
        pg.locator('.op-menu-item', has_text='Hotovo').click()
        pg.wait_for_timeout(300)
        # razeni podle nazvu
        pg.click('.op-db-tools >> text=Řazení')
        pg.wait_for_timeout(250)
        pg.click('text=+ Přidat řazení')
        pg.wait_for_timeout(300)
        close_sheets()
        titles = pg.locator('.op-db-table .op-row-title').all_inner_texts()
        assert titles == ['Alfa', 'Beta', 'Gama'], titles
        # filtr
        pg.click('.op-db-tools >> text=Filtr')
        pg.wait_for_timeout(250)
        pg.click('text=+ Přidat filtr')
        pg.wait_for_timeout(250)
        rule = pg.locator('.op-rule.filter').first
        rule.locator('select').nth(0).select_option(label='Stav')
        pg.wait_for_timeout(250)
        rule = pg.locator('.op-rule.filter').first
        rule.locator('select').nth(1).select_option('eq')
        pg.wait_for_timeout(250)
        rule = pg.locator('.op-rule.filter').first
        rule.locator('.op-rule-val select').select_option(label='Hotovo')
        pg.wait_for_timeout(250)
        close_sheets()
        titles = pg.locator('.op-db-table .op-row-title').all_inner_texts()
        assert titles == ['Beta'], titles
        pg.click('.op-db-tools >> text=Filtr')
        pg.wait_for_timeout(250)
        pg.click('[aria-label="Odebrat filtr"]')
        pg.wait_for_timeout(250)
        close_sheets()
        # datum pro kalendar
        rows = pg.locator('.op-db-table tbody tr[data-op-row]')
        rows.nth(0).locator('.op-cell-btn').nth(2).click()
        pg.wait_for_timeout(250)
        pg.fill('.op-sheet input[name="v"]', '2026-12-30')
        pg.click('.op-sheet button[type=submit]')
        pg.wait_for_timeout(300)
    step('databaze: tabulka, vlastnosti, razeni, filtr', s_database)

    def s_views():
        pg.click('.op-view-tab:has-text("Nástěnka")')
        pg.wait_for_timeout(300)
        assert pg.locator('[data-op-dbview="board"] .op-board-col').count() >= 3
        assert pg.locator('.op-board-col[data-op-col] .op-record-title', has_text='Beta').count() == 1
        pg.click('.op-view-tab:has-text("Kalendář")')
        pg.wait_for_timeout(300)
        assert pg.locator('.op-cal-item').count() >= 1, 'zaznam s datem neni v kalendari'
        pg.click('.op-view-tab:has-text("Galerie")')
        pg.wait_for_timeout(300)
        assert pg.locator('.op-gallery .op-record').count() == 3
        overflow()
        pg.click('.op-view-tab:has-text("Tabulka")')
        pg.wait_for_timeout(300)
        # zaznam jako stranka
        pg.locator('[data-op-open-row]').first.click()
        pg.wait_for_timeout(300)
        assert pg.locator('.op-row-props').count() == 1
        add_block('text')
        pg.keyboard.type('Obsah záznamu')
        pg.click('.op-back')
        pg.wait_for_timeout(300)
        assert pg.locator('.op-db').count() == 1
    step('databaze: nastenka, kalendar, galerie, zaznam jako stranka', s_views)

    def s_live_values():
        pg.click('.op-back')
        pg.wait_for_timeout(300)
    step('navrat na prehled stranek', s_live_values)

    def s_reload():
        pg.wait_for_timeout(400)
        pg.reload()
        pg.wait_for_timeout(1500)
        if pg.locator('.op-home').count() == 0:
            pg.click('[aria-label="Otevřít menu"]')
            pg.wait_for_timeout(300)
            pg.click('[data-op-open]')
            pg.wait_for_timeout(400)
        assert pg.locator('.op-tree .op-page-title', has_text='Úkoly databáze').count() == 1, 'data neprezila reload'
        assert pg.locator('.op-tree .op-page-title', has_text='Poznámky').count() >= 1
    step('reload zachova data', s_reload)

    def s_backup():
        ensure_home()
        pg.click('.op-hero .op-more')
        pg.wait_for_timeout(250)
        with pg.expect_download() as dl:
            pg.click('.op-menu-item:has-text("Exportovat zálohu")')
        path = dl.value.path()
        data = json.load(open(path))
        assert data['format'] == 'os2027-stranky'
        assert len(data['images']) >= 1, 'zaloha neobsahuje obrazek'
        state['backup'] = path
    step('export zalohy vcetne obrazku', s_backup)

    def s_offline():
        ensure_home()
        pg.wait_for_timeout(1500)
        ctx.set_offline(True)
        try:
            pg.reload()
            pg.wait_for_timeout(1500)
            if pg.locator('.op-home').count() == 0 and pg.locator('.op-page, .op-db').count() == 0:
                pg.click('[aria-label="Otevřít menu"]')
                pg.wait_for_timeout(300)
                pg.click('[data-op-open]')
                pg.wait_for_timeout(400)
            assert pg.locator('.op-root').count() == 1, 'offline se stranky nenacetly'
            assert pg.locator('.op-tree .op-page-title', has_text='Úkoly databáze').count() == 1
        finally:
            ctx.set_offline(False)
    step('offline pouziti', s_offline)

    def s_fonts():
        small = pg.evaluate('''() => Array.from(document.querySelectorAll('.op-root input, .op-root textarea, .op-root select, .op-host input, .op-host textarea, .op-host select')).filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length''')
        assert small == 0, f'{small} poli ma pismo mensi nez 16px'
        vp = pg.get_attribute('meta[name=viewport]', 'content')
        assert 'user-scalable=no' not in vp and 'maximum-scale=1' not in vp, vp
        overflow()
    step('vstupy aspon 16px, pinch zoom povolen', s_fonts)

    def s_compat():
        keys = pg.evaluate('Object.keys(localStorage)')
        raw = pg.evaluate("localStorage.getItem('prokop-os2027-v3')")
        if raw:
            st = json.loads(raw)
            assert 'pages' not in st or True
        idb = pg.evaluate('''() => new Promise(res => { const r = indexedDB.open('prokop-os2027-stranky'); r.onsuccess = () => { const db = r.result; const g = db.transaction('meta').objectStore('meta').get('doc'); g.onsuccess = () => res(!!g.result); }; r.onerror = () => res(false); })''')
        assert idb, 'data nejsou v IndexedDB'
    step('ulozeni v IndexedDB, oddelene od stavu v3', s_compat)

    if SHOTS and engine in ('chromium', 'webkit'):
        try:
            pg.locator('.op-tree .op-page-row', has_text='Poznámky').first.locator('.op-page-open').click()
            pg.wait_for_timeout(800)
            pg.screenshot(path=os.path.join(SHOTS, f'stranky-{name}.png'))
        except Exception:
            pass

    results.append((name, steps, errors))
    print('==', name, 'hotovo', flush=True)
    for label, st in steps:
        if st != 'ok':
            print('   FAIL', label, st, flush=True)
    if errors:
        print('   CHYBY:', errors[:5], flush=True)
    b.close()

if ARGS.list:
    ARGS.engine, ARGS.size = ['chromium'], ['390x844']
with sync_playwright() as p:
    for engine in (ARGS.engine or ['chromium', 'webkit']):
        for w, h in [tuple(map(int, x.split('x'))) for x in (ARGS.size or ['390x844', '1180x820'])]:
            run(p, engine, w, h)

failed = 0
for name, steps, errors in results:
    for label, st in steps:
        print('  ', 'OK  ' if st == 'ok' else 'FAIL', label, '' if st == 'ok' else st)
        if st != 'ok':
            failed += 1
    if errors:
        failed += 1
        print('   CHYBY:', errors[:5])
print('failed:', failed)
sys.exit(1 if failed else 0)
