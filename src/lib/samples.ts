import type { ListingCategory } from "@/types/forensics";

export interface SamplePreset {
  id: string;
  label: string;
  badge: string;
  badgeTone: "danger" | "warning" | "safe";
  category: ListingCategory;
  askingPrice: string;
  location: string;
  description: string;
  svgMockup: string;
  imageName: string;
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "penang-room-scam",
    label: "Suspicious RM450 Bayan Lepas Room",
    badge: "Room · Bayan Lepas",
    badgeTone: "danger",
    category: "Room / Property Rental",
    askingPrice: "450",
    location: "Bayan Lepas / Queensbay, Penang",
    description:
      "URGENT RENT!! Master bedroom with private bathroom + 1 covered carpark near Queensbay Mall & FIZ. Fully furnished, brand new IKEA deco, high floor sea view, FREE 500Mbps WiFi + utilities included! Only RM450/month because owner posted overseas in Singapore. Many people asking—transfer RM300 booking deposit first to lock unit and reserve viewing slot this weekend. Direct WhatsApp only, no agent.",
    imageName: "bayan-lepas-room-listing.png",
    svgMockup: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#e2e8f0"/>
          <stop offset="100%" stop-color="#cbd5e1"/>
        </linearGradient>
        <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#d6b892"/>
          <stop offset="100%" stop-color="#b89268"/>
        </linearGradient>
      </defs>
      <rect width="800" height="520" fill="url(#bg)"/>
      <!-- Luxury condo room illustration -->
      <rect x="0" y="340" width="800" height="180" fill="url(#floor)"/>
      <!-- Big window with sea view -->
      <rect x="430" y="55" width="320" height="230" fill="#7dd3fc" stroke="#334155" stroke-width="8"/>
      <line x1="590" y1="55" x2="590" y2="285" stroke="#334155" stroke-width="5"/>
      <rect x="434" y="210" width="312" height="71" fill="#0284c7" opacity="0.55"/>
      <!-- Bed -->
      <rect x="70" y="215" width="310" height="150" rx="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="3"/>
      <rect x="70" y="175" width="310" height="50" rx="6" fill="#475569"/>
      <rect x="95" y="195" width="110" height="45" rx="8" fill="#ffffff" stroke="#cbd5e1"/>
      <rect x="235" y="195" width="110" height="45" rx="8" fill="#ffffff" stroke="#cbd5e1"/>
      <!-- Cropped stock watermark clue -->
      <g opacity="0.32" transform="rotate(-18 400 260)">
        <text x="150" y="230" font-family="Arial, sans-serif" font-size="34" font-weight="bold" fill="#0f172a">PROPERTY PORTAL STOCK</text>
        <text x="230" y="305" font-family="Arial, sans-serif" font-size="26" font-weight="bold" fill="#0f172a">SHOWROOM RENDER</text>
      </g>
      <!-- Listing overlay header -->
      <rect x="18" y="18" width="310" height="84" rx="10" fill="#0f172a" opacity="0.88"/>
      <text x="34" y="48" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#4ade80">RM 450 / month</text>
      <text x="34" y="72" font-family="Arial, sans-serif" font-size="14" fill="#f8fafc">Queensbay Master Room • Free Wifi+Park</text>
      <text x="34" y="90" font-family="Arial, sans-serif" font-size="12" fill="#fbbf24">⚠ Pay RM300 booking before viewing</text>
      <!-- Cropped bottom-right edge watermark -->
      <rect x="640" y="478" width="150" height="32" rx="4" fill="#0f172a" opacity="0.7"/>
      <text x="652" y="499" font-family="Arial, sans-serif" font-size="13" fill="#e2e8f0">iProperty_2021_cut</text>
    </svg>`,
  },
  {
    id: "cheap-iphone-caution",
    label: "Too-Cheap Used iPhone 15 Pro",
    badge: "Phone · Komtar",
    badgeTone: "warning",
    category: "Electronics / Gadgets",
    askingPrice: "1850",
    location: "Komtar / Prangin Mall, George Town",
    description:
      "iPhone 15 Pro 256GB Natural Titanium MY set. Condition 99% like new, lady user, barely used. Battery health 100%, Face ID working, no scratch at all. Letting go cheap RM1,850 fast deal today only because upgrading. Box lost when moving house. COD Komtar or can post Lalamove after full transfer.",
    imageName: "iphone-15-pro-listing.png",
    svgMockup: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
      <rect width="800" height="520" fill="#1e293b"/>
      <!-- Table background -->
      <rect x="40" y="40" width="720" height="440" rx="18" fill="#f1f5f9"/>
      <!-- Phone front only (no back/sides/settings screenshot) -->
      <rect x="285" y="75" width="230" height="385" rx="34" fill="#0f172a" stroke="#64748b" stroke-width="6"/>
      <rect x="301" y="92" width="198" height="350" rx="24" fill="#3b82f6"/>
      <rect x="364" y="102" width="72" height="18" rx="9" fill="#0f172a"/>
      <!-- Stock wallpaper look -->
      <circle cx="400" cy="255" r="78" fill="#93c5fd" opacity="0.45"/>
      <text x="342" y="195" font-family="Arial, sans-serif" font-size="40" font-weight="bold" fill="#ffffff">9:41</text>
      <!-- Missing proof callout inside screenshot -->
      <rect x="30" y="385" width="235" height="78" rx="10" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/>
      <text x="45" y="410" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#92400e">Single Front Photo Only</text>
      <text x="45" y="430" font-family="Arial, sans-serif" font-size="12" fill="#78350f">No Battery Health screenshot</text>
      <text x="45" y="447" font-family="Arial, sans-serif" font-size="12" fill="#78350f">No Box / IMEI / Rear Camera</text>
      <!-- Price tag -->
      <rect x="545" y="65" width="190" height="82" rx="12" fill="#0f172a"/>
      <text x="565" y="98" font-family="Arial, sans-serif" font-size="24" font-weight="bold" fill="#fbbf24">RM 1,850</text>
      <text x="565" y="124" font-family="Arial, sans-serif" font-size="13" fill="#e2e8f0">Fast Deal Today Only</text>
    </svg>`,
  },
  {
    id: "legit-keyboard",
    label: "Legit Used Keychron Keyboard",
    badge: "Keyboard · USM",
    badgeTone: "safe",
    category: "Electronics / Gadgets",
    askingPrice: "260",
    location: "USM / Gelugor, Penang",
    description:
      "Keychron K2 Pro QMK/VIA wireless mechanical keyboard (Brown switches, Aluminum frame). Bought 8 months ago from Impulse Gaming, receipt available. Minor shine on spacebar keycap (shown in photo). Comes with original box, USB-C cable, extra Mac/Win keycaps, and keycap puller. Prefer COD at USM / Sungai Dua so buyer can test Bluetooth and all keys on the spot.",
    imageName: "keychron-k2-pro-listing.png",
    svgMockup: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
      <rect width="800" height="520" fill="#f8fafc"/>
      <rect x="40" y="35" width="720" height="450" rx="16" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="2"/>
      <!-- Desk mat -->
      <rect x="85" y="110" width="630" height="295" rx="14" fill="#334155"/>
      <!-- Keyboard -->
      <rect x="145" y="170" width="380" height="165" rx="12" fill="#1e293b" stroke="#94a3b8" stroke-width="4"/>
      <rect x="165" y="190" width="340" height="24" rx="4" fill="#64748b"/>
      <rect x="165" y="222" width="340" height="24" rx="4" fill="#94a3b8"/>
      <rect x="165" y="254" width="340" height="24" rx="4" fill="#94a3b8"/>
      <rect x="225" y="286" width="160" height="24" rx="4" fill="#f97316"/>
      <!-- Original box & receipt -->
      <rect x="550" y="145" width="140" height="190" rx="8" fill="#0f172a" stroke="#475569" stroke-width="2"/>
      <text x="570" y="185" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#f8fafc">Keychron</text>
      <text x="570" y="208" font-family="Arial, sans-serif" font-size="13" fill="#94a3b8">K2 Pro Box</text>
      <!-- Handwritten sticky note verification -->
      <rect x="95" y="55" width="230" height="72" rx="4" fill="#fef08a" stroke="#eab308" stroke-width="2"/>
      <text x="110" y="83" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#713f12">@ahmad_usm</text>
      <text x="110" y="106" font-family="Arial, sans-serif" font-size="13" fill="#713f12">COD Sungai Dua • Receipt OK</text>
      <!-- Price badge -->
      <rect x="555" y="55" width="160" height="48" rx="10" fill="#166534"/>
      <text x="580" y="86" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#ffffff">RM 260</text>
    </svg>`,
  },
];
