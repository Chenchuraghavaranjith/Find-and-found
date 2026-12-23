// ===== Categories =====
const CATEGORIES = {
  "ID Card":     "🪪",
  "Wallet":      "👛",
  "Mobile Phone":"📱",
  "Laptop":      "💻",
  "Keys":        "🔑",
  "Bag":         "🎒",
  "Books":       "📚",
  "Accessories": "⌚",
  "Other":       "📦"
};

const STORAGE_KEY = "smart_lost_found_items_v1";

// helper: date string N days ago
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

// ===== Sample data (so the site looks alive on first run) =====
function getSampleItems() {
  return [
    {
      id: "s1", type: "lost", title: "Blue College ID Card", category: "ID Card",
      description: "Blue lanyard ID card with my photo. Name on card starts with R. Lost near the library.",
      location: "Library", date: daysAgo(1), image: "", reward: "Treat at canteen",
      contact: { name: "Ravi Teja", phone: "9876500001", email: "ravi@example.com" },
      pin: "1234", question: "", answer: "", status: "active", createdAt: Date.now() - 86400000
    },
    {
      id: "s2", type: "found", title: "College ID Card with blue lanyard", category: "ID Card",
      description: "Found an ID card with a blue lanyard near the library reading hall.",
      location: "Library", date: daysAgo(1), image: "", reward: "",
      contact: { name: "Sneha", phone: "9876500002", email: "" },
      pin: "1234", question: "What is the first letter of the name on the card?", answer: "R",
      status: "active", createdAt: Date.now() - 80000000
    },
    {
      id: "s3", type: "lost", title: "Black Samsung Phone", category: "Mobile Phone",
      description: "Black Samsung phone with cracked screen guard and a green cover. Lost in canteen.",
      location: "Canteen", date: daysAgo(2), image: "", reward: "₹500",
      contact: { name: "Kiran", phone: "9876500003", email: "" },
      pin: "1234", question: "", answer: "", status: "active", createdAt: Date.now() - 170000000
    },
    {
      id: "s4", type: "found", title: "Brown leather wallet", category: "Wallet",
      description: "Brown leather wallet found on a bench. Has some cards inside.",
      location: "CSE Block", date: daysAgo(3), image: "", reward: "",
      contact: { name: "Anil", phone: "9876500004", email: "anil@example.com" },
      pin: "1234", question: "Which photo is kept inside the wallet?", answer: "dog",
      status: "active", createdAt: Date.now() - 250000000
    },
    {
      id: "s5", type: "lost", title: "HP Laptop Charger", category: "Accessories",
      description: "Black HP laptop charger with a white tape on the wire.",
      location: "Lab 3", date: daysAgo(5), image: "", reward: "",
      contact: { name: "Priya", phone: "9876500005", email: "" },
      pin: "1234", question: "", answer: "", status: "resolved", createdAt: Date.now() - 430000000
    },
    {
      id: "s6", type: "found", title: "Bunch of keys with a red keychain", category: "Keys",
      description: "3 keys with a red football keychain found near the parking area.",
      location: "Parking", date: daysAgo(2), image: "", reward: "",
      contact: { name: "Security Office", phone: "9876500006", email: "" },
      pin: "1234", question: "What shape is the keychain?", answer: "football",
      status: "active", createdAt: Date.now() - 160000000
    }
  ];
}

// ===== Storage helpers =====
function loadItems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { console.warn("Could not read storage", e); }
  const sample = getSampleItems();
  saveItems(sample);
  return sample;
}

function saveItems(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch (e) {
    console.warn("Could not save (storage full?)", e);
    return false;
  }
}