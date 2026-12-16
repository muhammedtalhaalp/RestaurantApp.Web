// Fişin tarayıcıda çizimi (lz-receipt.js). Satırların içeriği sunucuda hazırlanır; testleri ReceiptTests.cs'te.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScript } from './load.mjs';

const { LzReceipt } = loadScript('lz-receipt.js', ['LzReceipt']);
const body = lines => LzReceipt.html(lines, 80).split('<body>')[1];

test('iki yanlı satır, tek metin ve çizgi', () => {
    const h = body([{ t: 'total', a: 'TOPLAM', b: '240,00 ₺' }, { t: 'kind', a: 'HESAP FİŞİ' }, { t: 'hr' }, { t: 'kitem', a: '3', b: 'Çorba' }]);
    assert.match(h, /<div class="total"><span>TOPLAM<\/span><b>240,00 ₺<\/b><\/div><div class="kind">HESAP FİŞİ<\/div><hr>/);
    assert.match(h, /<div class="kitem"><span>3<\/span><span>Çorba<\/span>/);
});

test('dışarıdan gelen metin ve satır türü HTML olarak çalışmaz', () => {
    const h = body([{ t: 'box', a: 'Not: <img src=x onerror=1>' }, { t: 'row', a: '<b>x</b>', b: '<i>y</i>' }, { t: '"><script>', a: 'z' }]);
    assert.doesNotMatch(h, /<img|<i>|<b>x|<script>/);
});
