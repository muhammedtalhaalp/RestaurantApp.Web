using System;
using System.Collections.Generic;

namespace RestaurantApp.Web.Helpers
{
    // Ana sayfa kartları (Views/Shared/_HomeCards.cshtml) ve Admin, Garson, Kasiyer için sol menü (_Layout).
    // İkisi de bu listeden çizilir: gruplar, sıra, ad ve simge hep aynıdır. Yeni sayfa yalnız buraya eklenir.
    public static class HomeMenu
    {
        public class Card
        {
            public string Title { get; set; }
            public string Description { get; set; }
            public string Url { get; set; }
            public string Icon { get; set; }
            public string Badge { get; set; }

            // Açık sayfa bu kartın sayfası mı? "/X/Index" kartı X'in bütün sayfalarını kapsar.
            public bool IsCurrent(string controller, string action)
            {
                var parts = Url.Trim('/').Split('/');
                return string.Equals(parts[0], controller, StringComparison.OrdinalIgnoreCase)
                    && (parts[1] == "Index" || string.Equals(parts[1], action, StringComparison.OrdinalIgnoreCase));
            }
        }

        public class Group
        {
            public string Title { get; set; }
            public string Icon { get; set; }
            public List<Card> Cards { get; set; }
        }

        public class QuickAction
        {
            public string Label { get; set; }
            public string Url { get; set; }
            public string Icon { get; set; }
        }

        public class Page
        {
            public string RoleLabel { get; set; }
            public List<QuickAction> Actions { get; set; }
            public List<Group> Groups { get; set; }
        }

        public static Page ForAdmin()
        {
            return new Page
            {
                RoleLabel = "Yönetici",
                Actions = new List<QuickAction>
                {
                    new QuickAction { Label = "Sipariş al", Url = "/Order/POS", Icon = "fa-cash-register" },
                },
                Groups = new List<Group>
                {
                    new Group
                    {
                        Title = "Yönetim", Icon = "fa-sliders",
                        Cards = new List<Card>
                        {
                            new Card { Title = "Kontrol Paneli", Url = "/Admin/Dashboard", Icon = "fa-sliders",
                                Description = "Menüdeki kategori ve ürünleri yönetin; fiyat, görsel ve stok durumunu tek ekrandan güncelleyin." },
                            new Card { Title = "Maliyet Hesaplama", Url = "/Cost/Index", Icon = "fa-calculator", Badge = "Yeni",
                                Description = "Gramaj ve aylık giderlerden ürünlerin gerçek maliyetini çıkarın, satış fiyatınızı buna göre belirleyin." },
                            new Card { Title = "Personel Yönetimi", Url = "/Admin/StaffManagement", Icon = "fa-users-gear",
                                Description = "Garson, kasiyer, mutfak ve kurye hesaplarını ekleyin; rollerini ve aktiflik durumlarını yönetin." },
                            new Card { Title = "Masa Yönetimi", Url = "/Admin/TableManagement", Icon = "fa-chair",
                                Description = "Masaları ve alanları (salon, bahçe, kat) ekleyin, düzenleyin, aktif ya da pasif yapın." },
                            new Card { Title = "Kroki Yönetimi", Url = "/Admin/FloorPlanManagement", Icon = "fa-map",
                                Description = "Salonunuzun krokisini çizin; masaları gerçek yerlerine yerleştirip kasaya yayınlayın." },
                            new Card { Title = "Ürün Reçeteleri", Url = "/Kitchen/Recipes", Icon = "fa-book-open",
                                Description = "Şef reçeteleri, porsiyon gramajları, pişirme süreleri ve hazırlık adımları." },
                            new Card { Title = "QR Menü", Url = "/Admin/QrMenu", Icon = "fa-qrcode",
                                Description = "Menünün QR kodunu yazdırıp masalara koyun, logonuzu yükleyin; misafir menüyü telefonundan açsın." },
                            new Card { Title = "Fiş Yazıcı", Url = "/Receipt/Index", Icon = "fa-print", Badge = "Yeni",
                                Description = "Hesap ve mutfak fişinin görünümünü ayarlayın; siparişler mutfak yazıcısından kendiliğinden çıksın." }
                        }
                    },
                    new Group
                    {
                        Title = "Siparişler", Icon = "fa-receipt",
                        Cards = new List<Card>
                        {
                            new Card { Title = "Sipariş Takip", Url = "/Order/OrderTracking", Icon = "fa-bell-concierge",
                                Description = "Mutfaktan çıkan ve servis bekleyen hazır siparişleri canlı izleyin." },
                            new Card { Title = "Paket Servis", Url = "/Delivery/Index", Icon = "fa-motorcycle",
                                Description = "Telefon, gel-al ve platform siparişleri tek panoda; kurye ataması ve gün sonu kurye kasası." }
                        }
                    },
                    new Group
                    {
                        Title = "Raporlar", Icon = "fa-chart-simple",
                        Cards = new List<Card>
                        {
                            new Card { Title = "Ciro ve Grafikler", Url = "/Admin/FinancialReports", Icon = "fa-chart-line",
                                Description = "Günlük, haftalık ve aylık ciro, ödeme türleri, en çok satanlar ve kanal bazında net kazanç." },
                            new Card { Title = "Gün Sonu", Url = "/DailyReport/Index", Icon = "fa-cash-register", Badge = "Yeni",
                                Description = "Günün satışları, nakit / kart / online tahsilat, iade ve iptaller; kasayı sayıp günü kapatın, geçmiş günlere bakın." },
                            new Card { Title = "Satış Tahmini", Url = "/Forecast/Index", Icon = "fa-arrow-trend-up", Badge = "Yeni",
                                Description = "Geçmiş satışlara göre ertesi gün hangi üründen kaç porsiyon satılabileceğini ve gereken malzemeyi görün." },
                            new Card { Title = "Mutfak Raporu", Url = "/Admin/KitchenReport", Icon = "fa-receipt",
                                Description = "Günlük mutfak siparişleri, ürün detayları ve saatlik akış." },
                            new Card { Title = "Mutfak Performansı", Url = "/Kitchen/Performance", Icon = "fa-chart-pie",
                                Description = "Ortalama hazırlama süreleri, hedef süreye uyum ve saatlik mutfak yoğunluğu." }
                        }
                    }
                }
            };
        }

        // Garson ve Kasiyer (Order/Index)
        public static Page ForStaff(string role)
        {
            var page = new Page
            {
                RoleLabel = string.IsNullOrWhiteSpace(role) ? "Personel" : role,
                Actions = new List<QuickAction>
                {
                    new QuickAction { Label = "Sipariş al", Url = "/Order/POS", Icon = "fa-cash-register" },
                },
                Groups = new List<Group>
                {
                    new Group
                    {
                        Title = "Siparişler", Icon = "fa-receipt",
                        Cards = new List<Card>
                        {
                            new Card { Title = "Sipariş Yönetimi", Url = "/Order/POS", Icon = "fa-utensils",
                                Description = "Masa seçin, ürünleri sepete ekleyin ve siparişi mutfağa gönderin; ödemeyi buradan alın." },
                            new Card { Title = "Sipariş Takip", Url = "/Order/OrderTracking", Icon = "fa-bell-concierge",
                                Description = "Mutfaktan çıkan hazır siparişleri anlık izleyin, servis ettiklerinizi onaylayın." },
                            new Card { Title = "Paket Servis", Url = "/Delivery/Index", Icon = "fa-motorcycle",
                                Description = "Telefon, gel-al ve platform siparişlerini takip edin; kurye atayın, teslimatı tamamlayın." }
                        }
                    },
                    new Group
                    {
                        Title = "Salon", Icon = "fa-chair",
                        Cards = new List<Card>
                        {
                            new Card { Title = "Masa Kontrolü", Url = "/Table/TableControl", Icon = "fa-chair",
                                Description = "Salondaki masaların doluluğunu görün, kalkan müşterilerin masalarını tek tıkla boşaltın." }
                        }
                    }
                }
            };

            // Kasiyer gün sonunu da görür ve kasayı kapatır (sol menüdeki gibi)
            if (role == "Kasiyer")
            {
                page.Groups.Add(new Group
                {
                    Title = "Kasa", Icon = "fa-cash-register",
                    Cards = new List<Card>
                    {
                        new Card { Title = "Gün Sonu", Url = "/DailyReport/Index", Icon = "fa-cash-register",
                            Description = "Günün satış ve tahsilatlarını görün, kasayı sayıp günü kapatın." },
                        new Card { Title = "Fiş Yazıcı", Url = "/Receipt/Index", Icon = "fa-print",
                            Description = "Bu bilgisayara bağlı fiş yazıcısının kâğıt ve otomatik basma ayarı." }
                    }
                });
            }
            return page;
        }

        public static string Greeting(DateTime now)
        {
            int h = now.Hour;
            if (h >= 5 && h < 12) return "Günaydın";
            if (h >= 12 && h < 18) return "İyi günler";
            return "İyi akşamlar";
        }
    }
}
