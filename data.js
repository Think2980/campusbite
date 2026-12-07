/* Sample data for the CampusBite class prototype.
   endMin and othersAt are demo minutes after 7:15 PM. Prices are in cents.
   Pickup spots, allergens, usual prices and weights are invented sample values. */
window.CB_DATA = [
  { id: "bowl", name: "Chicken & rice bowl", place: "Clohan", spot: "Front register", category: "Reheatable",
    price: 400, usualPrice: 950, portions: 4, endMin: 30, weightLb: 1.0, allergens: ["Soy"], othersAt: [6, 14],
    desc: "Grilled chicken, rice and broccoli. Chilled, ready to reheat." },
  { id: "veg", name: "Roasted broccoli & carrots", place: "Clohan", spot: "Front register", category: "Vegetables",
    price: 200, usualPrice: 500, portions: 6, endMin: 20, weightLb: 0.6, allergens: [], othersAt: [10],
    desc: "A side of roasted broccoli florets and sliced carrots, packed to reheat." },
  { id: "fruit", name: "Berry & melon cup", place: "McEwen", spot: "Grab-and-go cooler", category: "Fruit",
    price: 150, usualPrice: 425, portions: 8, endMin: 35, weightLb: 0.5, allergens: [], othersAt: [5, 12, 20],
    desc: "Strawberries, blueberries and honeydew. Chilled, ready to eat." },
  { id: "frozen", name: "Frozen chicken breasts (3)", place: "Lakeside", spot: "Pickup shelf by the exit", category: "Frozen meat",
    price: 350, usualPrice: 800, portions: 3, endMin: 45, weightLb: 1.2, allergens: [], othersAt: [],
    desc: "Three raw boneless breasts, frozen. Cook thoroughly before eating." },
  { id: "penne", name: "Tomato & mozzarella penne", place: "McEwen", spot: "Grab-and-go cooler", category: "Reheatable",
    price: 375, usualPrice: 900, portions: 5, endMin: 60, weightLb: 0.9, allergens: ["Wheat", "Milk"], othersAt: [8, 25],
    desc: "A tray of baked penne with tomato sauce and mozzarella. Chilled, ready to reheat." },
  { id: "beans", name: "Green beans & sweet potatoes", place: "Lakeside", spot: "Pickup shelf by the exit", category: "Vegetables",
    price: 175, usualPrice: 500, portions: 5, endMin: 40, weightLb: 0.6, allergens: [], othersAt: [15],
    desc: "A side of green beans and roasted sweet potato cubes, packed to reheat." },
  { id: "sandwich", name: "Crispy chicken sandwich", place: "Billy D’s", spot: "Pickup counter", category: "Ready to eat",
    price: 350, usualPrice: 775, portions: 3, endMin: 25, weightLb: 0.5, allergens: ["Wheat", "Egg", "Milk", "Soy"], othersAt: [3, 9, 20],
    desc: "Fried chicken with pickles on a bun. Ready to eat." },
  { id: "biscuit", name: "Egg & cheddar biscuit", place: "Biscuitville", spot: "Pickup counter", category: "Reheatable",
    price: 225, usualPrice: 525, portions: 4, endMin: 15, weightLb: 0.35, allergens: ["Wheat", "Milk", "Egg"], othersAt: [7],
    desc: "An egg and cheddar breakfast biscuit. Chilled, ready to reheat." }
];
