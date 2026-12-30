// P-13.2 – AC-1.6, AC-8.5
// Arayüz kuralları (05-arayuz-kurallari.md, bölüm 6): para, tarih ve arama biçimleri.
import 'package:flutter_test/flutter_test.dart';
import 'package:lezzet_kurye/core/format.dart';

void main() {
  test('AC-1.6 OT-01 para Türkçe biçimde: binlik nokta, kuruş virgül, ₺', () {
    expect(formatMoney(1234.5), '1.234,50 ₺');
    expect(formatMoney(0), '0,00 ₺');
    expect(formatMoney(999), '999,00 ₺');
    expect(formatMoney(1250000), '1.250.000,00 ₺');
    expect(formatMoney(-75.25), '-75,25 ₺');
  });

  test('AC-1.6 OT-02 tarih: bugünse yalnız saat, değilse gün.ay.yıl saat', () {
    final now = DateTime(2026, 12, 24, 18, 0);
    expect(formatDateTime(DateTime(2026, 12, 24, 9, 5), now: now), '09:05');
    expect(formatDateTime(DateTime(2026, 12, 23, 14, 30), now: now), '23.12.2026 14:30');
    expect(formatDate(DateTime(2027, 1, 1)), '01.01.2027');
    expect(formatWeekday(DateTime(2026, 12, 24)), 'Perşembe');
  });

  test('AC-1.6 OT-03 arama Türkçe harfleri ve büyük/küçük harfi ayırmaz', () {
    expect(searchKey('İçli Köfte'), 'icli kofte');
    expect(searchKey('  ŞİŞ  '), 'sis');
    expect(searchKey('Çiğ Börek').contains(searchKey('cig')), isTrue);
  });

  test('AC-8.5 OT-04 süre, yüzde ve miktar biçimleri', () {
    expect(formatMinutes(45), '45 dk');
    expect(formatMinutes(135), '2 sa 15 dk');
    expect(formatMinutes(3000), '2 gün');
    expect(formatMinutes(null), '');
    expect(formatChange(12.46), '+%12,5');
    expect(formatChange(-3), '−%3');
    expect(formatChange(0.01), '%0');
    expect(formatAmount(0.35, 'kg'), '350 g');
    expect(formatAmount(2.35, 'kg'), '2,4 kg');
    expect(formatAmount(0.2, 'lt'), '200 ml');
    expect(formatAmount(3.2, 'adet'), '4 adet');
  });

  test('AC-1.6 OT-05 baş harfler: ad ve soyadın ilk harfi', () {
    expect(initials('Ahmet Yılmaz'), 'AY');
    expect(initials('  ayşe  '), 'A');
    expect(initials('Mehmet Ali Kaya'), 'MK');
    expect(initials(''), '?');
  });
}
