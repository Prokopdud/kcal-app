/* Prokop Sync — směr Obsidian → appka (sleep_logs).
   Souhrn tréninku zpátky do poznámky je pozdější krok a tady není.
   Do nastavení patří jen veřejný (publishable) klíč, nikdy service-role. */
const { Plugin, PluginSettingTab, Setting, Notice, requestUrl } = require('obsidian');
const parse = require('./parse.js');
const reviewSync = require('./review-sync-plugin.js');

const DEFAULT_SETTINGS = {
  supabaseUrl: 'https://fsbuccsnbwxjxzshfndu.supabase.co',
  publishableKey: 'sb_publishable_KIVx0elWKBlTPR0NroqF2w_tm0oWz9Q',
  email: '',
  refreshToken: '',
  userId: '',
  dailyFolder: '03 Kalendář/Denní poznámky',
};

module.exports = class ProkopSync extends Plugin {
  async onload() {
    await this.loadSettings();
    this.password = '';
    this.accessToken = '';
    this.accessExp = 0;
    this.timers = new Map();
    this.addSettingTab(new ProkopSettingTab(this.app, this));
    this.reviewSync = reviewSync.install(this, require('obsidian'));
    this.addCommand({
      id: 'sync-fitko',
      name: 'Synchronizovat Fitko',
      callback: () => this.syncRecent(true),
    });
    this.registerEvent(this.app.vault.on('modify', (file) => this.onFile(file)));
    this.app.workspace.onLayoutReady(() => {
      void this.syncRecent(false);
    });
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    const data = Object.assign({}, this.settings);
    await this.saveData(data);
  }

  dayFromFile(file) {
    if (!file || file.extension !== 'md') return null;
    if (/conflict/i.test(file.path)) return null;
    const match = file.name.match(/^(\d{4}-\d{2}-\d{2})\.md$/);
    if (!match) return null;
    const folder = String(this.settings.dailyFolder || '').replace(/\\/g, '/').replace(/\/$/, '');
    const parent = file.parent && file.parent.path && file.parent.path !== '/' ? file.parent.path : '';
    if (parent === folder || parent === '') return match[1];
    return null;
  }

  onFile(file) {
    const day = this.dayFromFile(file);
    if (!day) return;
    clearTimeout(this.timers.get(file.path));
    this.timers.set(file.path, setTimeout(() => {
      void this.syncFile(file, false);
    }, 4000));
  }

  async syncRecent(announce) {
    if (!this.settings.refreshToken && !this.accessToken) {
      if (announce) new Notice('Prokop Sync: nejdřív se přihlas v nastavení.');
      return;
    }
    const folder = String(this.settings.dailyFolder || '').replace(/\\/g, '/').replace(/\/$/, '');
    const files = this.app.vault.getMarkdownFiles().filter((file) => {
      const day = this.dayFromFile(file);
      if (!day) return false;
      const parent = file.parent && file.parent.path && file.parent.path !== '/' ? file.parent.path : '';
      if (parent !== folder && parent !== '') return false;
      return day >= daysAgo(120);
    });
    let ok = 0;
    for (const file of files) {
      const done = await this.syncFile(file, announce);
      if (done) ok += 1;
    }
    if (announce) new Notice(`Prokop Sync: odesláno ${ok} dní.`);
  }

  async syncFile(file, announce) {
    const day = this.dayFromFile(file);
    if (!day) return false;
    const text = await this.app.vault.read(file);
    const fm = parse.parseFrontmatter(text);
    if (!fm) return false;
    const fields = parse.fieldsFromFrontmatter(fm);
    try {
      await this.upsertSleep(day, fields, file.stat && file.stat.mtime);
      return true;
    } catch (err) {
      console.error(err);
      if (announce) new Notice('Prokop Sync: ' + (err.message || 'synchronizace selhala'));
      return false;
    }
  }

  async login(email, password) {
    const data = await this.auth({ grant: 'password', email, password });
    this.accessToken = data.access_token;
    this.accessExp = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    this.settings.email = email;
    this.settings.refreshToken = data.refresh_token || '';
    this.settings.userId = (data.user && data.user.id) || jwtSub(data.access_token);
    this.password = '';
    await this.saveSettings();
  }

  async logout() {
    this.accessToken = '';
    this.accessExp = 0;
    this.settings.refreshToken = '';
    this.settings.userId = '';
    await this.saveSettings();
  }

  async access() {
    if (this.accessToken && this.accessExp - 60000 > Date.now()) return this.accessToken;
    if (!this.settings.refreshToken) throw new Error('nejsi přihlášený');
    const data = await this.auth({ grant: 'refresh_token', refresh_token: this.settings.refreshToken });
    this.accessToken = data.access_token;
    this.accessExp = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    if (data.refresh_token) this.settings.refreshToken = data.refresh_token;
    this.settings.userId = this.settings.userId || jwtSub(data.access_token);
    await this.saveSettings();
    return this.accessToken;
  }

  async auth(body) {
    const base = this.settings.supabaseUrl.replace(/\/$/, '');
    const key = this.settings.publishableKey;
    if (!base || !key) throw new Error('chybí adresa nebo veřejný klíč');
    if (/service_role/i.test(key)) throw new Error('service-role klíč do pluginu nepatří');
    const grant = body.grant === 'password' ? 'password' : 'refresh_token';
    const payload = grant === 'password'
      ? { email: body.email, password: body.password }
      : { refresh_token: body.refresh_token };
    const res = await requestUrl({
      url: `${base}/auth/v1/token?grant_type=${grant}`,
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      throw: false,
    });
    const data = res.json || {};
    if (res.status >= 400) throw new Error(data.error_description || data.msg || 'přihlášení selhalo');
    return data;
  }

  async upsertSleep(day, fields, mtime) {
    const token = await this.access();
    const userId = this.settings.userId || jwtSub(token);
    if (!userId) throw new Error('chybí user id');
    const base = this.settings.supabaseUrl.replace(/\/$/, '');
    const row = {
      user_id: userId,
      day,
      sleep_hours: fields.sleep_hours,
      energy: fields.energy,
      mood: fields.mood,
      stress: fields.stress,
      trained_manual: fields.trained_manual,
      steps: fields.steps,
      source: 'obsidian',
      source_mtime: mtime ? new Date(mtime).toISOString() : new Date().toISOString(),
    };
    const res = await requestUrl({
      url: `${base}/rest/v1/sleep_logs?on_conflict=user_id,day`,
      method: 'POST',
      headers: {
        apikey: this.settings.publishableKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(row),
      throw: false,
    });
    if (res.status >= 400) {
      const msg = (res.json && (res.json.message || res.json.error)) || 'zápis sleep_logs selhal';
      throw new Error(msg);
    }
  }
};

class ProkopSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl('h2', { text: 'Prokop Sync' });
    containerEl.createEl('p', {
      text: 'Posílá spanek, energii, náladu, stres, kroky a ruční trenink z denní poznámky do sleep_logs. Text poznámky se neposílá. Souhrn tréninku zpátky do poznámky tahle verze nezapisuje.',
    });

    new Setting(containerEl)
      .setName('Složka denních poznámek')
      .setDesc('Vault Prokop na iCloudu. Plugin hledá i YYYY-MM-DD.md v kořeni vaultu.')
      .addText((text) => text
        .setValue(this.plugin.settings.dailyFolder)
        .onChange(async (value) => {
          this.plugin.settings.dailyFolder = value.trim();
          await this.plugin.saveSettings();
        }));

    reviewSync.settings(containerEl, this.plugin, Setting);

    new Setting(containerEl)
      .setName('Adresa Supabase')
      .addText((text) => text
        .setValue(this.plugin.settings.supabaseUrl)
        .onChange(async (value) => {
          this.plugin.settings.supabaseUrl = value.trim();
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Veřejný klíč')
      .setDesc('Stejný publishable klíč jako v config.js. Service-role sem nepatří.')
      .addText((text) => text
        .setValue(this.plugin.settings.publishableKey)
        .onChange(async (value) => {
          this.plugin.settings.publishableKey = value.trim();
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('E-mail')
      .addText((text) => text
        .setValue(this.plugin.settings.email)
        .onChange(async (value) => {
          this.plugin.settings.email = value.trim();
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Heslo')
      .setDesc('Jen pro přihlášení. Do nastavení se neukládá, zůstane jen obnovovací token v tomhle zařízení.')
      .addText((text) => {
        text.inputEl.type = 'password';
        text.setPlaceholder('heslo jako v kcal appce');
        text.onChange((value) => { this.plugin.password = value; });
      });

    new Setting(containerEl)
      .setName(this.plugin.settings.refreshToken ? `Přihlášeno (${this.plugin.settings.email || 'účet'})` : 'Nepřihlášeno')
      .addButton((btn) => btn.setButtonText('Přihlásit').setCta().onClick(async () => {
        try {
          await this.plugin.login(this.plugin.settings.email, this.plugin.password);
          new Notice('Prokop Sync: přihlášeno');
          this.display();
        } catch (err) {
          new Notice(err.message || 'Přihlášení selhalo');
        }
      }))
      .addButton((btn) => btn.setButtonText('Odhlásit').onClick(async () => {
        await this.plugin.logout();
        new Notice('Prokop Sync: odhlášeno');
        this.display();
      }))
      .addButton((btn) => btn.setButtonText('Synchronizovat').onClick(() => this.plugin.syncRecent(true)));
  }
}

function jwtSub(token) {
  try {
    const part = String(token || '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = part + '='.repeat((4 - (part.length % 4)) % 4);
    const json = JSON.parse(atob(pad));
    return json.sub || '';
  } catch (err) {
    return '';
  }
}

function daysAgo(count) {
  const date = new Date();
  date.setDate(date.getDate() - count);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}
