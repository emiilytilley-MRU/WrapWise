// Works out who a product is made for (women, men, kids) from everything the store tells us:
// the title, the product type, the tags and the URL. Shopify stores rarely put "women's" in
// the title ("The Ruby Crew Sweater"), but they almost always tag it ("Women", "gender:female")
// or put it in the product type ("Womens Tops") or the link (/products/womens-ruby-crew).

// clothing: it's something worn that comes in men's and women's versions (sweater, jeans, shoes...)
export type Audience = { women: boolean; men: boolean; kids: boolean; unisex: boolean; clothing: boolean };

// Words that say who it's for (English and French, since many Canadian stores are bilingual)
const WOMEN_WORDS = /\b(women|womens|woman|womans|ladies|lady|ladys|girl|girls|female|femme|femmes|maternity)\b/;
const MEN_WORDS = /\b(men|mens|man|mans|male|homme|hommes|boy|boys|gentleman|gentlemens|gentlemen)\b/;
// Only trusted in the title ("Gift for Him"), since stores tag lots of things "for her" loosely
const WOMEN_TITLE_WORDS = /\b(for her|her|hers|mom|moms|mother|bride|bridal)\b/;
const MEN_TITLE_WORDS = /\b(for him|him|his|dad|dads|father|groom)\b/;

// Products that are almost always made for one gender, even when the store doesn't say so.
// Only used when the store gives no gender words at all.
const WOMEN_ITEMS =
  /\b(dress|dresses|skirt|skirts|blouse|blouses|bra|bras|bralette|bralettes|lingerie|bikini|bikinis|camisole|cami|leggings|pantyhose|heels|stilettos|purse|purses|clutch|handbag|handbags|crossbody|romper|bodysuit|scrunchie|scrunchies|lipstick|lip gloss|mascara|eyeliner|eyeshadow|blush|nail polish|earring|earrings|anklet|claw clip)\b/;
const MEN_ITEMS =
  /\b(beard|beards|moustache|mustache|aftershave|after shave|boxer brief|boxer briefs|cufflink|cufflinks|necktie|bow tie)\b/;

const KIDS_WORDS =
  /\b(kid|kids|child|children|childrens|toddler|toddlers|baby|babies|infant|infants|newborn|youth|junior|juniors|boy|boys|girl|girls|enfant|enfants|bebe|bébé|ages? \d+|\d+ \d+ ?(mo|months|yrs|years))\b/;

// Clothing and shoes come in men's and women's cuts, so the store must say who it's for.
// Hats, toques, scarves, mitts and socks are left out because they're usually unisex.
const CLOTHING =
  /\b(sweater|sweaters|crewneck|crew neck|cardigan|cardigans|pullover|hoodie|hoodies|sweatshirt|sweatshirts|shirt|shirts|t shirt|tank top|polo|blouse|turtleneck|henley|jacket|jackets|coat|coats|parka|parkas|anorak|vest|vests|blazer|pants|jeans|trousers|chinos|shorts|joggers|sweatpants|leggings|overshirt|shacket|pajama|pajamas|pyjama|pyjamas|robe|swimsuit|swim trunks|underwear|boxers|shoes|sneakers|sneaker|boots|loafers|sandals|slippers|runners)\b/;

const UNISEX_WORDS = /\b(unisex|gender neutral|all genders|non binary)\b/;

// Phrases that contain a gender word but aren't about gender
const FALSE_FRIENDS = /\b(lady grey|earl grey|mother of pearl|man made|batman|superman|pac man)\b/g;

function clean(text: string): string {
  // "Women's", "Women’s", "womens-sweater", "gender:female" all become plain words
  return text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/'s\b/g, "s")
    .replace(/[_:/\-|,.()]+/g, " ")
    .replace(FALSE_FRIENDS, " ");
}

export function audienceOf(parts: { title: string; productType?: string; tags?: string; url?: string }): Audience {
  const title = clean(parts.title);
  // Store labels: product type, tags and the URL path (not the domain)
  let path = "";
  try {
    path = parts.url ? new URL(parts.url).pathname : "";
  } catch {
    path = "";
  }
  const labels = clean(`${parts.productType ?? ""} ${parts.tags ?? ""} ${path}`);
  const all = `${title} ${labels}`;

  const saysWomen = WOMEN_WORDS.test(all) || WOMEN_TITLE_WORDS.test(title);
  const saysMen = MEN_WORDS.test(all) || MEN_TITLE_WORDS.test(title);

  let women = saysWomen;
  let men = saysMen;
  // No gender words anywhere: fall back to what the product is
  if (!saysWomen && !saysMen) {
    women = WOMEN_ITEMS.test(title);
    men = MEN_ITEMS.test(title);
  }

  const unisex = UNISEX_WORDS.test(all) || (women && men);
  const kids = KIDS_WORDS.test(title) || /\b(kid|kids|baby|toddler|youth|enfant|enfants|bebe|bébé)\b/.test(labels);

  const clothing = CLOTHING.test(title) || CLOTHING.test(clean(parts.productType ?? ""));

  return { women, men, kids, unisex, clothing };
}

// Says why the product is clearly made for someone other than this person, or null if it fits
export function wrongAudience(
  a: Audience,
  person: { gender?: string | null; ageRange?: string | null; occasion?: string | null }
): "gender" | "age" | null {
  if (!a.unisex) {
    if (person.gender === "Man" && a.women) return "gender";
    if (person.gender === "Woman" && a.men) return "gender";
    // Clothing or shoes the store doesn't label at all could be either cut, so skip it
    // (a plain "Crewneck Sweater" from a store that sells both is often the women's one)
    if ((person.gender === "Man" || person.gender === "Woman") && a.clothing && !a.women && !a.men) return "gender";
  }
  // Kids' products are only right for kids (or a baby-related occasion)
  const isChild = person.ageRange === "Under 13";
  const babyOccasion = /baby|shower|christening|baptism/i.test(person.occasion ?? "");
  if (a.kids && person.ageRange && !isChild && !babyOccasion) return "age";
  return null;
}

// A short label for the Review Analyst, so it knows who the store made the product for
export function audienceLabel(a: Audience): string {
  if (a.unisex) return "unisex";
  const who = [a.women ? "women" : "", a.men ? "men" : "", a.kids ? "kids" : ""].filter(Boolean);
  return who.length ? who.join(", ") : "not stated";
}
