using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using RestaurantApp.Web.Data;

namespace RestaurantApp.Web.Helpers
{
    // Masa listelerinin ortak sırası: önce alanlar (FloorPlanSections.SortOrder, ör. Salon sonra Bahçe),
    // alanın içinde ada göre; adlardaki sayılar sayı gibi sıralanır (Masa-2, Masa-10'dan önce).
    public static class TableOrder
    {
        private static readonly StringComparer Turkish = StringComparer.Create(CultureInfo.GetCultureInfo("tr-TR"), true);

        public static List<AppTables> Sort(RestaurantAppDBEntities db, int companyId, IEnumerable<AppTables> tables)
        {
            var sections = db.FloorPlanSections.Where(s => s.CompanyId == companyId)
                .OrderBy(s => s.SortOrder).ThenBy(s => s.Id).Select(s => s.Section).ToList();
            return Sort(tables, sections);
        }

        // Listede olmayan alanlar sona, kendi aralarında ada göre gelir
        public static List<AppTables> Sort(IEnumerable<AppTables> tables, List<string> sections)
        {
            return tables
                .OrderBy(t => Index(sections, SectionOf(t)))
                .ThenBy(SectionOf, Turkish)
                .ThenBy(t => NaturalKey(t.TableNumber), Turkish)
                .ThenBy(t => t.TableId)
                .ToList();
        }

        private static int Index(List<string> sections, string name)
        {
            int i = sections.FindIndex(s => Turkish.Equals(s, name));
            return i < 0 ? int.MaxValue : i;
        }

        private static string SectionOf(AppTables t)
        {
            return string.IsNullOrWhiteSpace(t.Section) ? "Salon" : t.Section.Trim();
        }

        private static string NaturalKey(string name)
        {
            return Regex.Replace(name ?? "", @"\d+", m => m.Value.PadLeft(10, '0'));
        }
    }
}
