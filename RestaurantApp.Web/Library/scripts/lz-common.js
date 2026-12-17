// Bütün sayfaların ortak işlevleri (_Layout ve _PanelLayout yükler; jQuery'den sonra).

// Kullanıcının yazdığı metin (sipariş notu, iade sebebi, ad, adres, reçete…) HTML'e her zaman bununla
// eklenir; yoksa metindeki <script>/<img onerror> başka bir kullanıcının ekranında çalışır.
// Tek tanım budur; layout'u olmayan QR menü kendi kopyasını taşır. Tırnakları da kaçırır.
function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Marka yükleme simgesi (lezzet-ui.css .lz-loader). small = tablo satırı / modal içi için yan yana küçük hâli.
function lzLoader(text, small) {
    return '<div class="lz-loader' + (small ? ' lz-loader-sm' : '') + '" role="status">'
        + '<span class="lz-loader-mark"><i><span class="lz-logo"></span></i></span>'
        + '<span class="lz-loader-text">' + escapeHtml(text || "Yükleniyor…") + '</span></div>';
}
