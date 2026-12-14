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
}
