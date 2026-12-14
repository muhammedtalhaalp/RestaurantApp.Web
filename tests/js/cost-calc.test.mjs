// Maliyet Hesaplama formülleri (cost-calculation.js). Çalıştırma: node --test tests/js
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadScript } from './load.mjs';

const { CostCalc, RecipeImport } = loadScript('cost-calculation.js', ['CostCalc', 'RecipeImport']);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg ?? ''} ${a} ≠ ${b}`);

const ingredients = {
    1: { unit: 'kg', unitPrice: 300, wastePercent: 25 },   // et, %25 fire
    2: { unit: 'adet', unitPrice: 4, wastePercent: 0 },    // ekmek
};
const data = {
    settings: { vatPercent: 10, defaultProfitPercent: 25, monthlyPortions: 1000 },
    expenses: [{ monthlyAmount: 30000 }, { monthlyAmount: 10000 }],
    sales: { totalPortions: 0, days: 30 },
};

test('fire dahil net fiyat: 300 ₺/kg, %25 fire → 400 ₺/kg', () => {
    near(CostCalc.netUnitPrice(ingredients[1]), 400);
    near(CostCalc.lineCost(ingredients[1], 150), 60, '150 g');
    near(CostCalc.lineCost(ingredients[2], 2), 8, '2 adet');
});

test('porsiyon maliyeti, sabit gider payı ve önerilen fiyat', () => {
    const r = CostCalc.calc({ yield: 2, profitPercent: null, items: [{ ingredientId: 1, quantity: 300 }, { ingredientId: 2, quantity: 2 }] }, data, ingredients);
    near(r.ingredient, (120 + 8) / 2, 'malzeme');
    near(r.overhead, 40000 / 1000, 'aylık gider / aylık porsiyon');
    near(r.full, 104);
    near(r.suggested, 104 * 1.25 * 1.10, 'kâr sonra KDV');
    assert.equal(r.rounded, 145, '143 ₺ → 5\'in katına yukarı');
});

test('kartın kendi kâr oranı varsayılanı ezer', () => {
    const r = CostCalc.calc({ yield: 1, profitPercent: 0, items: [] }, data, ingredients);
    assert.equal(r.profitPercent, 0);
});

test('aylık porsiyon elle girilmemişse son satışlardan', () => {
    const d = { ...data, settings: { ...data.settings, monthlyPortions: null }, sales: { totalPortions: 450, days: 15 } };
    const mp = CostCalc.monthlyPortions(d);
    assert.equal(mp.value, 900);
    assert.equal(mp.source, 'sales');
    near(CostCalc.overheadPerPortion({ ...d, sales: { totalPortions: 0, days: 30 } }), 0, 'satış yoksa gider payı 0');
});

test('fiyat yuvarlama: 50 ₺ altı tam lira, üstü 5\'in katı', () => {
    assert.equal(CostCalc.roundPrice(12.01), 13);
    assert.equal(CostCalc.roundPrice(50), 50);
    assert.equal(CostCalc.roundPrice(50.2), 55);
    assert.equal(CostCalc.roundPrice(0), 0);
});

test('menü fiyatında kâr ve gıda maliyeti (fiyat KDV dahil)', () => {
    const r = { full: 100, ingredient: 60, vatPercent: 10 };
    const a = CostCalc.atPrice(r, 165);
    near(a.profit, 50);
    near(a.foodCost, 40);
});

test('platform: komisyon KDV dahil fiyattan, ambalaj maliyete', () => {
    const r = { full: 100, ingredient: 60, vatPercent: 10, profitPercent: 25 };
    const c = CostCalc.atChannel(r, 20, 5, 220);
    near(c.commission, 44);
    near(c.profit, 200 - 44 - 5 - 100);
    assert.equal(CostCalc.channelPrice(r, 95, 0), null, 'komisyon fiyatın tamamını yiyorsa fiyat önerilmez');
});

test('reçete satırları okunur', () => {
    const p = s => { const r = RecipeImport.parse(s); return [r.name, r.amount, r.kind]; };
    assert.deepEqual(p('100 g pirinç'), ['pirinç', 100, 'kutle']);
    assert.deepEqual(p('1 paket vanilin (5 g)'), ['vanilin', 5, 'kutle']);
    assert.deepEqual(p('2 yumurta'), ['yumurta', 2, 'sayi']);
    assert.equal(RecipeImport.parse('1 litre süt').amount, 1000);
    assert.equal(RecipeImport.parse('tuz').amount, null, 'miktarsız satır okunamaz');
});

test('malzeme eşleştirme: en uzun içerilen ad kazanır', () => {
    const list = [{ name: 'Şeker' }, { name: 'Toz Şeker' }, { name: 'Un' }];
    assert.equal(RecipeImport.match('toz şeker', list).name, 'Toz Şeker');
    assert.equal(RecipeImport.match('esmer şeker', list).name, 'Şeker');
    assert.equal(RecipeImport.match('süt', list), null);
});
