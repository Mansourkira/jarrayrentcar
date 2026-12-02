// ============================================================
//  AGENCY SETTINGS & CAR LIST — edit this file to update the site
// ============================================================

export const AGENCY = {
  name: "Jarray Rent Car",
  phone: "+216 50 733 299",
  whatsapp: "21650733299",         // TODO: confirm this number is on WhatsApp
  email: "jarrayrent@gmail.com",
  address: "Avenue Habib Thameur, Houmt Souk 4180, Djerba",
  mapQuery: "VVH9+QG Houmt Souk",  // Google plus code of the agency, used for the map
  instagram: "#",
  facebook: "https://www.facebook.com/profile.php?id=61589340667273",
  currency: "DT",
  // Cloudflare dashboard → Analytics & Logs → Web Analytics → Add site → copy the token
  cfAnalyticsToken: "",            // TODO: paste token to enable visit statistics
};

// Rental conditions shown in the "Conditions" section — TODO: confirm every value with the agency
const TODO = "[À CONFIRMER]";
export const RENTAL = {
  deposit: "1000 à 3000",  // varies per car, see CARS[].deposit
  minAge: TODO,           // e.g. "21"
  licenceYears: "2",
  insuranceExcess: TODO,  // franchise in DT (what the client pays max. in case of damage)
  fuel: "same",           // "same" = return with the same fuel level, "full" = full-to-full
  extraDriver: TODO,      // price per day in DT, e.g. "10" — or "0" if free
  babySeat: TODO,         // price per day in DT
  delivery: TODO,         // delivery outside the airport, e.g. "0" or "20"
};

// Pickup / return locations shown in the booking form
export const LOCATIONS = [
  "Aéroport Djerba-Zarzis (DJE)",
  "Houmt Souk",
  "Zone Touristique Midoun",
  "Aghir",
  "Port d'Ajim",
  "Livraison à l'hôtel",
];

// Cars — `price`/`deposit` here are only defaults: the live values are edited in the admin page (stored in the database).
// `gallery` = all photos shown in the photo viewer (first one = card image). Photos live in public/cars. Prices are DT per day. `deposit` = caution (DT).
// category: "eco" | "compact" | "suv" | "premium"   ·   fuel is optional ("essence" | "diesel")
export const CARS = [
  {
    id: "picanto-bm",
    name: "Kia Picanto",
    category: "eco",
    price: 100, deposit: 1000,
    image: "/cars/picanto-bm.jpg",
    gallery: ["/cars/picanto-bm.jpg", "/cars/gallery/picanto-bm-2.jpg", "/cars/gallery/picanto-bm-3.jpg"],
    seats: 5, doors: 5, gearbox: "manual", ac: true,
  },
  {
    id: "picanto-bo",
    name: "Kia Picanto",
    category: "eco",
    price: 110, deposit: 1000,
    image: "/cars/picanto-bo.jpg",
    gallery: ["/cars/picanto-bo.jpg", "/cars/gallery/picanto-bo-2.jpg", "/cars/gallery/picanto-bo-3.jpg"],
    seats: 5, doors: 5, gearbox: "auto", ac: true,
  },
  {
    id: "clio5-bm",
    name: "Renault Clio 5",
    category: "compact",
    price: 130, deposit: 1500,
    image: "/cars/clio5-bm.jpg",
    gallery: ["/cars/clio5-bm.jpg", "/cars/gallery/clio5-bm-2.jpg", "/cars/gallery/clio5-bm-3.jpg", "/cars/gallery/clio5-bm-4.jpg", "/cars/gallery/clio5-bm-5.jpg", "/cars/gallery/clio5-bm-6.jpg"],
    seats: 5, doors: 5, gearbox: "manual", ac: true,
  },
  {
    id: "shine-bm",
    name: "Dongfeng Shine",
    category: "premium",
    price: 170, deposit: 2000,
    image: "/cars/shine-bm.jpg",
    gallery: ["/cars/shine-bm.jpg", "/cars/gallery/shine-bm-2.jpg", "/cars/gallery/shine-bm-3.jpg"],
    seats: 5, doors: 4, gearbox: "manual", ac: true,
  },
  {
    id: "shine-bo",
    name: "Dongfeng Shine",
    category: "premium",
    price: 200, deposit: 3000,   // full-option version
    image: "/cars/shine-bo.jpg",
    gallery: ["/cars/shine-bo.jpg", "/cars/gallery/shine-bo-2.jpg"],
    seats: 5, doors: 4, gearbox: "auto", ac: true,
  },
  {
    // Photo: stock picture (Wikimedia Commons, CC BY-SA 4.0), credited in the footer
    id: "emgrand-bm",
    name: "Geely Emgrand",
    category: "premium",
    price: 180, deposit: 2000,
    image: "/cars/emgrand-bm.jpg",
    gallery: ["/cars/emgrand-bm.jpg", "/cars/gallery/emgrand-bm-2.jpg", "/cars/gallery/emgrand-bm-3.jpg"],
    seats: 5, doors: 4, gearbox: "manual", ac: true,
  },
];
