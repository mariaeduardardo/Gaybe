const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const origin = 'https://gaybe.test';
const root = path.join(__dirname, '..');
const tx = (id, description, category, amount_cents, date = '2026-12-08', type = 'expense') =>
  ({ id, description, category, amount_cents, date, type });
const seed = {
  accounts: [], goal_members: [], goal_contributions: [],
  goals: [{ id: 'g1', name: 'Viagem', target_cents: 100000, saved_cents: 25000, user_id: 'test' }],
  transactions: [
    tx('1', 'Compras', 'Mercado', 7500),
    tx('2', 'Ônibus', 'Transporte', 2500),
    tx('3', 'Pagamento', 'Salário', 30000, '2026-12-09', 'income'),
    tx('4', 'Mês anterior', 'Mercado', 5000, '2026-11-09'),
    tx('5', 'Categoria só com espaços', '   ', 2000),
    tx('6', 'Categoria nula', null, 1000),
  ],
};

let browser;
before(async () => {
  const channel = process.env.PLAYWRIGHT_CHANNEL;
  browser = await chromium.launch(channel ? { channel } : {});
});
after(async () => browser?.close());

async function mobile(t, device, initialView) {
  const { defaultBrowserType, ...profile } = devices[device];
  const context = await browser.newContext({
    ...profile, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block',
  });
  const errors = [];
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, [], 'erros JavaScript na página');
  });
  // Nunca acesse o Supabase, fontes externas ou qualquer outro serviço durante o teste.
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const filename = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!/^[\w.-]+$/.test(filename) || filename.startsWith('.')) return route.abort();
    return route.fulfill({ path: path.join(root, filename) });
  });
  await context.addInitScript((fixture) => {
    const rows = structuredClone(fixture);
    window.testWrites = [];
    window.supabase = {
      createClient: () => ({
        auth: { getSession: async () => ({ data: { session: { user: { id: 'test' } } } }) },
        from: (table) => ({
          select: () => {
            const result = { data: structuredClone(rows[table]), error: null };
            return { order: async () => result, then: (ok, fail) => Promise.resolve(result).then(ok, fail) };
          },
          update: (values) => ({
            eq: async (key, id) => {
              const row = rows[table].find((item) => item[key] === id);
              if (!row) throw new Error('Registro de teste não encontrado');
              Object.assign(row, values);
              window.testWrites.push({ table, id, values });
              return { error: null };
            },
          }),
        }),
      }),
    };
  }, seed);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(5000);
  await page.goto(`${origin}/#${initialView}`, { waitUntil: 'domcontentloaded' });
  return page;
}

for (const device of ['iPhone SE', 'Pixel 7']) {
  test(`${device}: editar uma meta sem preencher prazo`, async (t) => {
    const page = await mobile(t, device, 'metas');
    const goal = page.locator('.dream-card');
    const dialog = page.locator('#dialog');
    await goal.getByRole('button', { name: 'Editar meta' }).tap();
    const deadline = dialog.locator('#f-deadline');
    assert.equal(await deadline.inputValue(), '');
    assert.equal(await deadline.evaluate((field) => field.validity.valueMissing), false);
    await dialog.locator('#f-target').fill('1200');
    await dialog.locator('#f-saved').fill('600');
    await dialog.getByRole('button', { name: /Salvar/ }).tap();
    await goal.locator('.dream-values').getByText('50%', { exact: true }).waitFor();
    await goal.getByText('Sem prazo', { exact: true }).waitFor();
    assert.equal(await dialog.isVisible(), false);
    const writes = await page.evaluate(() => window.testWrites);
    assert.equal(writes.length, 1);
    const [{ table, id, values }] = writes;
    assert.deepEqual([table, id, values.target_cents, values.saved_cents, values.deadline],
      ['goals', 'g1', 120000, 60000, null]);
    await goal.getByRole('heading', { name: 'Viagem' }).tap();
    await dialog.getByRole('button', { name: 'Editar card' }).tap();
    assert.equal(await dialog.locator('#f-target').inputValue(), '1200');
    assert.equal(await dialog.locator('#f-saved').inputValue(), '600');
    assert.equal(await deadline.inputValue(), '');
    await deadline.fill('2027-07-01');
    await dialog.getByRole('button', { name: /Salvar/ }).tap();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => window.testWrites.at(-1).values.deadline), '2027-07-01');
  });

  test(`${device}: totais, filtros e privacidade em Movimentos`, async (t) => {
    const page = await mobile(t, device, 'inicio');
    await page.locator('#mobile-nav').getByRole('link', { name: 'Movimentos' }).tap();
    const month = page.locator('#mov-month');
    await month.fill('2026-12');
    const list = page.locator('.mov-list');
    const labels = () => list.locator('.row-main strong').allTextContents();
    assert.match(await page.locator('.mov-summary').innerText(), /300,00[\s\S]*130,00/);
    assert.match(await page.getByRole('img', { name: /Distribuição dos gastos/ }).innerText(), /130,00/);
    const legend = page.locator('.mov-legend');
    await legend.getByRole('button', { name: /Mercado/ }).tap();
    assert.deepEqual(await labels(), ['Compras']);
    await page.getByRole('button', { name: 'Limpar filtro' }).tap();
    assert.equal((await labels()).length, 5);
    await page.locator('.mov-category-cards').getByRole('button', { name: /Transporte/ }).tap();
    assert.deepEqual(await labels(), ['Ônibus']);
    await month.fill('2026-11');
    assert.deepEqual(await labels(), ['Mês anterior']);
    assert.equal(await page.getByRole('button', { name: 'Limpar filtro' }).count(), 0);
    await month.fill('2026-10');
    await list.getByText('Nenhum movimento neste mês').waitFor();
    await month.fill('2026-12');
    await page.getByRole('button', { name: 'Ocultar valores' }).tap();
    await page.getByText('Valores ocultos', { exact: true }).waitFor();
    assert.doesNotMatch(await page.locator('.mov-page').innerText(), /R\$|\d+%/);
    await page.getByRole('button', { name: 'Mostrar valores' }).tap();
    await legend.getByRole('button', { name: /Sem categoria/ }).tap();
    assert.deepEqual(await labels(), ['Categoria só com espaços', 'Categoria nula']);
    assert.equal(await list.locator('.row-main small').filter({ hasText: /Sem categoria/ }).count(), 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  });
}
