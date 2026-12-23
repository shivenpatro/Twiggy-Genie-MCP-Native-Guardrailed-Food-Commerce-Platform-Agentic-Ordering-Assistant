export const CUISINE_META: Record<
  string,
  { image: string; accent: string; tagline: string }
> = {
  Biryani: {
    image: "/images/biryani.jpg",
    accent: "from-amber-500/35 to-orange-600/10",
    tagline: "Slow-cooked saffron handis",
  },
  "South Indian": {
    image: "/images/south-indian.jpg",
    accent: "from-emerald-500/30 to-amber-500/10",
    tagline: "Crisp dosas & filter comfort",
  },
  "North Indian": {
    image: "/images/north-indian.jpg",
    accent: "from-orange-500/35 to-rose-600/10",
    tagline: "Charred tandoor & rich gravies",
  },
  Chinese: {
    image: "/images/chinese.jpg",
    accent: "from-rose-500/30 to-orange-500/10",
    tagline: "High-flame wok & momos",
  },
  "Street Food": {
    image: "/images/street-food.jpg",
    accent: "from-yellow-500/30 to-orange-500/10",
    tagline: "Tangy chaat & late cravings",
  },
  Healthy: {
    image: "/images/healthy.jpg",
    accent: "from-emerald-500/30 to-teal-500/10",
    tagline: "Clean bowls & balanced plates",
  },
  Seafood: {
    image: "/images/seafood.jpg",
    accent: "from-sky-500/30 to-orange-500/10",
    tagline: "Coastal curries & masala catch",
  },
  Desserts: {
    image: "/images/desserts.jpg",
    accent: "from-fuchsia-500/25 to-amber-500/10",
    tagline: "Warm brownies & mithai",
  },
};

export function getCuisineImage(cuisine?: string): string {
  if (!cuisine) return "/images/biryani.jpg";
  return CUISINE_META[cuisine]?.image || "/images/north-indian.jpg";
}

export const ALL_CUISINES = Object.keys(CUISINE_META);
