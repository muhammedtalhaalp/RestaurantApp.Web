// PDD kaydı: geriye-donuk-2026-10-28-01 (docs/prompts, geriye dönük)
// Değiştiren kayıtlar: 2026-12-09-02, 2026-12-16-01, 2026-12-17-01, 2026-12-17-03, 2026-12-19-01, 2026-12-20-01
/// Türkçe para biçimi: 1234.5 -> "1.234,50 ₺"
String formatMoney(num value) {
  final negative = value < 0;
  final parts = value.abs().toStringAsFixed(2).split('.');
  final digits = parts[0];

  final grouped = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) grouped.write('.');
    grouped.write(digits[i]);
  }
  return '${negative ? '-' : ''}$grouped,${parts[1]} ₺';
}

/// Tarih ve saat (sunucunun yerel saati): bugünse "14:05", değilse "09.12.2026 14:05".
String formatDateTime(DateTime value, {DateTime? now}) {
  String two(int n) => n.toString().padLeft(2, '0');
  final time = '${two(value.hour)}:${two(value.minute)}';
  final today = now ?? DateTime.now();
  if (value.year == today.year && value.month == today.month && value.day == today.day) return time;
  return '${two(value.day)}.${two(value.month)}.${value.year} $time';
}

/// Yalnız tarih: "09.12.2026".
String formatDate(DateTime value) {
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(value.day)}.${two(value.month)}.${value.year}';
}

/// Haftanın günü: "Çarşamba".
String formatWeekday(DateTime value) =>
    const ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'][value.weekday - 1];

/// Geçen süre: 45 -> "45 dk", 135 -> "2 sa 15 dk", 3000 -> "2 gün"
String formatMinutes(int? minutes) {
  if (minutes == null) return '';
  if (minutes >= 1440) return '${minutes ~/ 1440} gün';
  if (minutes >= 60) return '${minutes ~/ 60} sa ${minutes % 60} dk';
  return '$minutes dk';
}

/// Ad soyadın baş harfleri: "Ahmet Yılmaz" -> "AY"
String initials(String fullName) {
  final words = fullName.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
  if (words.isEmpty) return '?';
  final first = String.fromCharCode(words.first.runes.first);
  final last = words.length > 1 ? String.fromCharCode(words.last.runes.first) : '';
  return (first + last).toUpperCase();
}

/// Arama anahtarı: büyük-küçük harf ve Türkçe harf ayrımı kalkar ("İçli Köfte" -> "icli kofte").
String searchKey(String text) {
  const from = 'İIıŞşĞğÜüÖöÇçÂâÎîÛû';
  const to = 'iiissgguuooccaaiiuu';
  final result = StringBuffer();
  for (final char in text.trim().split('')) {
    final i = from.indexOf(char);
    result.write(i < 0 ? char.toLowerCase() : to[i]);
  }
  return result.toString();
}

/// Yüzde değişim: 12.46 -> "+%12,5", -3 -> "−%3", 0 -> "%0"
String formatChange(double percent) {
  final number = formatDecimal(percent.abs());
  if (number == '0') return '%0';
  return '${percent > 0 ? '+' : '−'}%$number';
}

/// En fazla bir ondalık: 12.46 -> "12,5", 8 -> "8"
String formatDecimal(double value) {
  final rounded = value.toStringAsFixed(1);
  return (rounded.endsWith('.0') ? rounded.substring(0, rounded.length - 2) : rounded).replaceAll('.', ',');
}

/// Malzeme miktarı: 2.35 kg -> "2,4 kg", 0.35 kg -> "350 g", 0.2 lt -> "200 ml", 3.2 adet -> "4 adet" (yukarı).
String formatAmount(double value, String unit) {
  if (unit == 'kg' && value < 0.9995) return '${(value * 1000).round()} g';
  if (unit == 'lt') return value < 0.9995 ? '${(value * 1000).round()} ml' : '${formatDecimal(value)} litre';
  if (unit == 'adet') return '${value.ceil()} adet';
  return '${formatDecimal(value)} $unit';
}
