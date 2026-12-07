// audience: who the store mainly sells to, so we can skip it when it clearly won't fit
// chain: a big store or chain (not a small shop), even though it runs on Shopify
export type Store = { name: string; domain: string; category: string; audience?: "women" | "men"; chain?: boolean };

export const CATEGORY_KEYS = [
  "beauty", "fashion", "books", "sports", "tech", "grooming", "home",
  "food", "jewellery", "games", "plants", "art", "outdoor", "baby", "pets",
] as const;

// Lowest price we'll show. Anything cheaper is skipped (this also skips $0 freebies).
export const MIN_PRICE = 5;

// Skip products whose title contains any of these phrases
export const SKIP_PHRASES = [
  "gift card", "giftcard", "e-gift", "free gift", "gift wrap", "gift tag", "gift with purchase",
];

// Skip products whose title contains any of these whole words
export const SKIP_WORDS = [
  "sample", "samples", "échantillon", "tester", "test", "tournament", "ticket", "tickets",
  "workshop", "donation", "shipping", "deposit", "warranty", "insurance", "subscription",
  "gwp", "refill", "replacement", "mystery",
];

// Group A: free Shopify stores
export const SHOPIFY_STORES: Store[] = [
  // Beauty & skincare
  { name: "Cheekbone Beauty", domain: "cheekbonebeauty.com", category: "beauty" },
  { name: "Elate Cosmetics", domain: "elatecosmetics.ca", category: "beauty" },
  { name: "Three Ships", domain: "threeshipsbeauty.com", category: "beauty" },
  { name: "Rocky Mountain Soap Co.", domain: "www.rockymountainsoap.com", category: "beauty" },
  { name: "Saje", domain: "www.saje.com", category: "beauty" },

  // Fashion & accessories
  { name: "Oak + Fort", domain: "oakandfort.com", category: "fashion" },
  { name: "Smash + Tess", domain: "smashtess.com", category: "fashion", audience: "women" },
  { name: "Kotn", domain: "kotn.com", category: "fashion" },
  { name: "Frank And Oak", domain: "www.frankandoak.com", category: "fashion" },
  { name: "tentree", domain: "www.tentree.ca", category: "fashion" },
  { name: "Naked & Famous Denim", domain: "www.nakedandfamousdenim.com", category: "fashion" },
  { name: "Province of Canada", domain: "www.provinceofcanada.com", category: "fashion" },
  { name: "Vessi", domain: "vessi.com", category: "fashion" },
  { name: "Herschel", domain: "herschel.ca", category: "fashion" },

  // Books & stationery
  { name: "Wonder Pens", domain: "wonderpens.ca", category: "books" },
  { name: "The Paper Place", domain: "shop.thepaperplace.ca", category: "books" },
  { name: "Laywine's", domain: "laywines.com", category: "books" },
  { name: "National Gallery Boutique", domain: "boutique.gallery.ca", category: "books" },

  // Sports & fitness
  { name: "Rival Boxing", domain: "rivalboxing.ca", category: "sports" },
  { name: "Flaman Fitness", domain: "flamanfitness.com", category: "sports" },
  { name: "Kit and Ace", domain: "kitandace.com", category: "sports" },
  { name: "Mika Yoga Wear", domain: "mikayogawear.com", category: "sports", audience: "women" },
  { name: "HockeyShot", domain: "hockeyshot.ca", category: "sports" },
  // Canadian hockey chain on Shopify: NHL team gear (jerseys, hoodies, hats) with live prices and stock
  { name: "Pro Hockey Life", domain: "www.prohockeylife.com", category: "sports", chain: true },
  { name: "Halfmoon", domain: "shophalfmoon.com", category: "sports" },
  { name: "Lolë", domain: "www.lolelife.com", category: "sports", audience: "women" },

  // Tech accessories
  { name: "Pela Case", domain: "pelacase.ca", category: "tech" },
  { name: "Deskhero", domain: "deskhero.ca", category: "tech" },
  { name: "Matias", domain: "matias.store", category: "tech" },
  { name: "Mech.land", domain: "mech.land", category: "tech" },

  // Men's grooming
  { name: "Kent of Inglewood", domain: "kentofinglewood.com", category: "grooming", audience: "men" },
  { name: "Rocky Mountain Barber", domain: "rockymountainbarber.com", category: "grooming", audience: "men" },
  { name: "TopHat Beard Co.", domain: "tophatbeardco.com", category: "grooming", audience: "men" },
  { name: "Beard & Brawn", domain: "beardandbrawn.ca", category: "grooming", audience: "men" },
  { name: "The Beard Struggle", domain: "thebeardstruggle.com", category: "grooming", audience: "men" },
  { name: "Bushii", domain: "bushii.com", category: "grooming" },

  // Home & kitchen
  { name: "Vancouver Candle Co.", domain: "www.vancouvercandleco.com", category: "home" },
  { name: "EQ3", domain: "www.eq3.com", category: "home" },
  { name: "Abeego", domain: "abeego.com", category: "home" },
  { name: "Paderno", domain: "www.paderno.com", category: "home" },
  { name: "Umbra", domain: "umbra.com", category: "home" },
  { name: "Hopson Grace", domain: "hopsongrace.com", category: "home" },
  { name: "Fluf", domain: "fluf.ca", category: "home" },

  // Chocolate, snacks & food
  { name: "Phil & Sebastian", domain: "www.philsebastian.com", category: "food" },
  { name: "Pilot Coffee Roasters", domain: "pilotcoffeeroasters.com", category: "food" },
  { name: "DAVIDsTEA", domain: "www.davidstea.com", category: "food" },
  { name: "Laura Secord", domain: "www.laurasecord.ca", category: "food" },
  { name: "Hummingbird Chocolate", domain: "hummingbirdchocolate.com", category: "food" },
  { name: "Cococo", domain: "cococochocolatiers.com", category: "food" },
  { name: "JACEK", domain: "jacekchocolate.com", category: "food" },
  { name: "Silk Road Spice", domain: "silkroadspices.ca", category: "food" },
  { name: "SaltSpring Kitchen", domain: "saltspringkitchen.com", category: "food" },
  { name: "Monogram Coffee", domain: "monogramcoffee.com", category: "food" },

  // Jewellery
  { name: "Hillberg & Berk", domain: "hillbergandberk.com", category: "jewellery", audience: "women" },
  { name: "Pyrrha", domain: "pyrrha.com", category: "jewellery" },
  { name: "Melanie Auld", domain: "melanieauld.com", category: "jewellery", audience: "women" },
  { name: "Dean Davidson", domain: "deandavidson.com", category: "jewellery", audience: "women" },

  // Games & hobbies
  { name: "Board Game Bliss", domain: "www.boardgamebliss.com", category: "games" },
  { name: "Mastermind Toys", domain: "www.mastermindtoys.com", category: "games" },
  { name: "Cobble Hill Puzzles", domain: "cobblehillpuzzles.com", category: "games" },
  { name: "Outset Media", domain: "outsetmedia.com", category: "games" },
  { name: "JaCaRou Puzzles", domain: "jacaroupuzzles.com", category: "games" },

  // Plants
  { name: "Plant", domain: "plantshop.ca", category: "plants" },
  { name: "The Botanist", domain: "thebotanistcalgary.com", category: "plants" },
  { name: "Crown Flora Studio", domain: "crownflorastudio.com", category: "plants" },

  // Art supplies
  { name: "Opus", domain: "opusartsupplies.com", category: "art" },
  { name: "DeSerres", domain: "deserres.ca", category: "art" },

  // Outdoor & camping
  { name: "Taiga Works", domain: "taigaworks.com", category: "outdoor" },
  { name: "VPO", domain: "vpo.ca", category: "outdoor" },
  { name: "Hennessy Hammock", domain: "hennessyhammock.com", category: "outdoor" },

  // Baby
  { name: "Mini Mioche", domain: "www.minimioche.com", category: "baby" },
  { name: "Pehr", domain: "pehr.com", category: "baby" },
  { name: "Loulou Lollipop", domain: "louloulollipop.ca", category: "baby" },
  { name: "Kushies", domain: "kushies.com", category: "baby" },
  { name: "Stonz", domain: "stonzwear.com", category: "baby" },

  // Pets
  { name: "Canada Pooch", domain: "canadapooch.com", category: "pets" },
  { name: "The Foggy Dog", domain: "thefoggydog.com", category: "pets" },
  { name: "RC Pets", domain: "rcpets.com", category: "pets" },
];

// Big Canadian retailers that offer in-store pickup (for the "Pickup option" badge)
export const PICKUP_RETAILERS = new Set([
  "bestbuy.ca", "canadiantire.ca", "indigo.ca", "sportchek.ca", "staples.ca", "shoppersdrugmart.ca",
  "londondrugs.com", "toysrus.ca", "mec.ca", "atmosphere.ca", "petvalu.ca", "simons.ca", "roots.com",
  "sephora.com", "canadacomputers.com", "memoryexpress.com", "golftown.com", "sportinglife.ca",
  "runningroom.com", "lululemon.com", "kitchenstuffplus.com", "leevalley.com", "structube.com",
  "urbanbarn.com", "deserres.ca", "purdys.com", "birks.com", "peoplesjewellers.com", "401games.ca",
  "aritzia.com", "goldenacre.ca", "campersvillage.com",
]);

// Group B: big retailers searched with Tavily (uses credits)
export const TAVILY_RETAILERS: Record<string, string[]> = {
  beauty: ["sephora.com", "shoppersdrugmart.ca", "well.ca"],
  fashion: ["aritzia.com", "simons.ca", "roots.com"],
  books: ["indigo.ca", "staples.ca", "bookoutlet.ca"],
  sports: ["sportchek.ca", "sportinglife.ca", "runningroom.com", "lululemon.com", "golftown.com"],
  tech: ["bestbuy.ca", "canadacomputers.com", "memoryexpress.com", "londondrugs.com", "dbrand.com", "staples.ca", "visions.ca"],
  grooming: ["shoppersdrugmart.ca"],
  home: ["canadiantire.ca", "leevalley.com", "structube.com", "urbanbarn.com", "kitchenstuffplus.com"],
  food: ["purdys.com", "rogerschocolates.com", "bernardcallebaut.com"],
  jewellery: ["birks.com", "mejuri.com", "peoplesjewellers.com"],
  games: ["401games.ca", "toysrus.ca"],
  plants: ["goldenacre.ca", "homedepot.ca", "rona.ca"],
  art: ["deserres.ca", "currys.com", "michaels.com"],
  outdoor: ["mec.ca", "altitude-sports.com", "campersvillage.com", "atmosphere.ca"],
  baby: ["snugglebugz.ca", "toysrus.ca"],
  pets: ["petvalu.ca", "petsmart.ca"],
};

// Display names for big retailers (their products are stored by web address, like "bestbuy.ca")
const RETAILER_NAMES: Record<string, string> = {
  "sephora.com": "Sephora", "shoppersdrugmart.ca": "Shoppers Drug Mart", "well.ca": "Well.ca",
  "aritzia.com": "Aritzia", "simons.ca": "Simons", "roots.com": "Roots", "indigo.ca": "Indigo",
  "staples.ca": "Staples", "bookoutlet.ca": "BookOutlet", "sportchek.ca": "Sport Chek",
  "prohockeylife.com": "Pro Hockey Life", "sportinglife.ca": "Sporting Life", "runningroom.com": "Running Room",
  "lululemon.com": "lululemon", "golftown.com": "Golf Town", "bestbuy.ca": "Best Buy",
  "canadacomputers.com": "Canada Computers", "memoryexpress.com": "Memory Express", "londondrugs.com": "London Drugs",
  "dbrand.com": "dbrand", "visions.ca": "Visions Electronics", "canadiantire.ca": "Canadian Tire",
  "leevalley.com": "Lee Valley", "structube.com": "Structube", "urbanbarn.com": "Urban Barn",
  "kitchenstuffplus.com": "Kitchen Stuff Plus", "purdys.com": "Purdys", "rogerschocolates.com": "Rogers' Chocolates",
  "bernardcallebaut.com": "Bernard Callebaut", "birks.com": "Birks", "mejuri.com": "Mejuri",
  "peoplesjewellers.com": "Peoples Jewellers", "401games.ca": "401 Games", "toysrus.ca": "Toys\"R\"Us",
  "goldenacre.ca": "Golden Acre", "homedepot.ca": "Home Depot", "rona.ca": "RONA", "deserres.ca": "DeSerres",
  "currys.com": "Currys", "michaels.com": "Michaels", "mec.ca": "MEC", "altitude-sports.com": "Altitude Sports",
  "campersvillage.com": "Campers Village", "atmosphere.ca": "Atmosphere", "snugglebugz.ca": "Snuggle Bugz",
  "petvalu.ca": "Pet Valu", "petsmart.ca": "PetSmart",
};

// The store name to show people ("Best Buy", not "bestbuy.ca")
export function storeName(store: string): string {
  return RETAILER_NAMES[store.replace(/^www\./, "")] ?? store;
}
