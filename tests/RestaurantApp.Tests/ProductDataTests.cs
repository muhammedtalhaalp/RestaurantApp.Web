using System.Linq;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using Newtonsoft.Json.Linq;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Tests
{
    // AppProducts.Description düz metin ya da reçete JSON'u olabilir (CLAUDE.md, ProductDescription)
    [TestClass]
    public class ProductDescriptionTests
    {
        private const string Recipe = "{\"hasRecipe\":true,\"productDesc\":\"Közde patlıcan\",\"ingredients\":\"2 patlıcan\\n100 g yoğurt\",\"chefTip\":\"Sıcak servis\"}";

        [TestMethod]
        public void Plain_text_is_shown_as_is()
        {
            Assert.AreEqual("Ev yapımı", ProductDescription.Text("  Ev yapımı "));
            Assert.IsFalse(ProductDescription.HasRecipe("Ev yapımı"));
            Assert.AreEqual("", ProductDescription.Text(null));
        }

        [TestMethod]
        public void Recipe_json_shows_only_the_menu_text()
        {
            Assert.IsTrue(ProductDescription.HasRecipe(Recipe));
            Assert.AreEqual("Közde patlıcan", ProductDescription.Text(Recipe));
            Assert.AreEqual("2 patlıcan\n100 g yoğurt", ProductDescription.Ingredients(Recipe));
        }

        [TestMethod]
        public void Changing_the_text_keeps_the_recipe()
        {
            var updated = JObject.Parse(ProductDescription.WithText(Recipe, " Yeni açıklama "));
            Assert.AreEqual("Yeni açıklama", (string)updated["productDesc"]);
            Assert.AreEqual("Sıcak servis", (string)updated["chefTip"]);
            Assert.IsTrue((bool)updated["hasRecipe"]);
        }

        [TestMethod]
        public void Removing_the_recipe_keeps_the_menu_text()
        {
            Assert.AreEqual("Közde patlıcan", ProductDescription.WithoutRecipe(Recipe));
            Assert.IsNull(ProductDescription.WithoutRecipe("{\"hasRecipe\":true,\"productDesc\":\"\"}"));
        }

        [TestMethod]
        public void Text_that_only_looks_like_json_is_plain_text()
        {
            Assert.AreEqual("{bozuk", ProductDescription.Text("{bozuk"));
            Assert.AreEqual("{yarım}", ProductDescription.WithText("{yarım}", "{yarım}"));
        }
    }

    [TestClass]
    public class AllergenTests
    {
        [TestMethod]
        public void Parse_keeps_only_known_keys_in_fixed_order()
        {
            var keys = Allergens.Parse("sut, bilinmeyen ,gluten");
            CollectionAssert.AreEqual(new[] { "gluten", "sut" }, keys.ToArray());
            Assert.AreEqual(0, Allergens.Parse(null).Count);
        }

        [TestMethod]
        public void Suggests_from_ingredients_ignoring_turkish_letters()
        {
            var s = Allergens.Suggest("Kek", "2 YUMURTA\n200 g un\n1 su bardağı süt");
            CollectionAssert.Contains(s, "yumurta");
            CollectionAssert.Contains(s, "gluten");
            CollectionAssert.Contains(s, "sut");
        }

        [TestMethod]
        public void Peanut_is_not_reported_as_tree_nut()
        {
            var s = Allergens.Suggest("Salata", "50 g yer fıstığı");
            CollectionAssert.Contains(s, "yerfistigi");
            CollectionAssert.DoesNotContain(s, "sertkabuklu");
        }
    }

    [TestClass]
    public class IngredientTextTests
    {
        [TestMethod]
        public void Suggestion_drops_amounts_notes_and_repeats()
        {
            Assert.AreEqual("Dana kıyma, kuru soğan, yumurta, tuz, vanilin, limon, sarımsak, un, maydanoz", IngredientText.Suggest(
                "Harç için:\n- 150 g Dana kıyma (dış, yağsız)\n20 gr Kuru Soğan\n0,25 adet Yumurta (kapatmak için)\n5 g Tuz\n3 g tuz (sos)\n" +
                "1 paket vanilin (5 g)\n2 Adet Limon (servis için)\n2-3 diş sarımsak\n1 1/2 su bardağı un\nyarım demet maydanoz, ince doğranmış"));
        }

        [TestMethod]
        public void Line_without_amount_may_hold_several_ingredients()
        {
            Assert.AreEqual("Tuz, karabiber, kimyon", IngredientText.Suggest("tuz, karabiber, kimyon\r\n"));
            Assert.AreEqual("Biber, lavaş, gravyer", IngredientText.Suggest("biber\nlavaş\ngravyer"));   // birim ve sayı gibi başlayan adlar
            Assert.AreEqual("", IngredientText.Suggest(null));
        }

        [TestMethod]
        public void Menu_list_marks_only_confirmed_allergens()
        {
            var list = IngredientText.ForMenu("Kruton (un, maya), süt,\ntuz", "gluten");
            CollectionAssert.AreEqual(new[] { "Kruton (un, maya)", "süt", "tuz" }, list.Select(i => i.name).ToArray());
            CollectionAssert.AreEqual(new[] { "Gluten" }, list[0].notes);
            Assert.AreEqual(0, list[1].notes.Count);
            Assert.AreEqual(0, IngredientText.ForMenu(null, "sut").Count);
        }

        [TestMethod]
        public void Alcohol_and_pork_are_marked()
        {
            var list = IngredientText.ForMenu("kırmızı şarabı, jambon, dana jambon, alkolsüz bitki özü", "");
            CollectionAssert.AreEqual(new[] { "Alkol" }, list[0].notes);
            CollectionAssert.AreEqual(new[] { "Domuz ürünü" }, list[1].notes);
            Assert.AreEqual(0, list[2].notes.Count + list[3].notes.Count);
        }
    }
}
