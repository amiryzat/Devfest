import type { ForensicsReport } from "@/types/forensics";

type Fallback = Omit<ForensicsReport, "analyzedAt">;

// Hand-written reports for the 3 bundled sample cases. Served ONLY when live Gemini is unavailable,
// and always labelled as an offline sample in the UI.
export const FALLBACK_REPORTS: Record<string, Fallback> = {
  "penang-room-scam": {
    trustScore: 12,
    riskLevel: "HIGH_RISK",
    verdictHeadline: "Classic booking-fee scam: stock showroom photos, an overseas owner and RM300 demanded before any viewing.",
    summaryForSpeech:
      "High risk. Do not transfer any money. The photos look like a showroom render taken from a property portal, the price is about half the Queensbay market rate, and the owner wants a three hundred ringgit booking deposit before you can see the room.",
    redFlags: [
      {
        severity: "high",
        category: "Payment / Deposit",
        title: "RM300 'booking deposit' before viewing",
        explanation:
          "Asking for money to 'lock the unit' or 'reserve a viewing slot' before you have seen the room or met the owner is the most common room-rental scam pattern in Malaysia.",
      },
      {
        severity: "high",
        category: "Visual Anomaly",
        title: "Photo carries portal / showroom watermarks",
        explanation:
          "The image shows faded 'PROPERTY PORTAL STOCK' / 'SHOWROOM RENDER' text and a cropped 'iProperty_2021' tag, so the photo was likely lifted from another listing.",
      },
      {
        severity: "high",
        category: "Pricing",
        title: "Price about half of the area market rate",
        explanation:
          "A master room with private bathroom, carpark, WiFi and utilities near Queensbay usually rents for RM700-1,200. RM450 all-in is a bait price.",
      },
      {
        severity: "medium",
        category: "Vague Claims",
        title: "Owner 'posted overseas', WhatsApp only",
        explanation:
          "An owner who cannot meet you, no unit number and no agent is a setup that makes it impossible to verify they really own or rent the unit.",
      },
      {
        severity: "medium",
        category: "Vague Claims",
        title: "Urgency pressure",
        explanation: "'URGENT' and 'many people asking' are designed to make you pay before thinking.",
      },
    ],
    photoVsTextCheck: [
      {
        claim: "High floor sea view",
        observation: "The 'sea' in the window is a flat blue block, consistent with a render, not a real Queensbay view.",
        status: "contradiction",
      },
      {
        claim: "Master bedroom with private bathroom",
        observation: "No bathroom is shown in any photo.",
        status: "unverified",
      },
      {
        claim: "Covered carpark and building near Queensbay Mall",
        observation: "No building exterior, lobby, or carpark photo is provided.",
        status: "unverified",
      },
      {
        claim: "Brand new IKEA furnished",
        observation: "Furniture is visible, but the photo carries stock/render watermarks.",
        status: "contradiction",
      },
    ],
    missingProof: [
      "Building name and unit number you can check on Google Maps",
      "Live video walk-through with today's date written on paper",
      "Bathroom, window view and carpark photos",
      "Owner's name matching the tenancy agreement or utility bill",
      "A physical or video-call viewing before any payment",
    ],
    verificationQuestions: [
      {
        id: "q1",
        targetIssue: "Stock photos",
        en: "Hi! I'm interested in the room. Before we arrange anything, could you send a quick 10-second video of the room and window view with a paper showing today's date? Just to make sure it's the same unit, thanks!",
        ms: "Hai! Saya berminat dengan bilik ini. Sebelum kita atur apa-apa, boleh hantar video 10 saat bilik dan pemandangan tingkap dengan kertas yang tulis tarikh hari ini? Cuma nak pastikan unit yang sama, terima kasih!",
        manglish: "Hi boss! Interested in the room ah. Before anything, can send a short 10-sec video of the room and window view with a paper showing today's date? Just want to confirm is the same unit lah, thanks!",
      },
      {
        id: "q2",
        targetIssue: "Booking deposit",
        en: "I'm happy to pay the deposit after viewing the room in person or on a live video call. Could we do a viewing first this weekend?",
        ms: "Saya sedia bayar deposit selepas tengok bilik secara bersemuka atau melalui panggilan video langsung. Boleh kita buat viewing dulu hujung minggu ini?",
        manglish: "Can pay deposit after I see the room ya, in person or video call also can. This weekend can do viewing first ah?",
      },
      {
        id: "q3",
        targetIssue: "Owner identity",
        en: "Could you share the building name and unit number, and the name on the tenancy agreement? I'd like to check before meeting.",
        ms: "Boleh kongsi nama bangunan dan nombor unit, serta nama dalam perjanjian sewa? Saya nak semak dulu sebelum berjumpa.",
        manglish: "Can share the condo name and unit number? And the name on the tenancy agreement also. Want to check first before meet up, thanks ah.",
      },
    ],
    safeChecklist: [
      "Never pay a 'booking' or 'viewing' fee before you have seen the room and held the keys.",
      "Reverse-search the photo with Google Lens to see if it appears on iProperty, PropertyGuru or another listing.",
      "Check the bank account number on Semak Mule (semakmule.rmp.gov.my) before any transfer.",
      "Only sign a tenancy agreement after meeting the owner or agent and seeing their IC matches the agreement.",
      "Pay deposits by traceable bank transfer, never to a third party's account.",
    ],
  },

  "cheap-iphone-caution": {
    trustScore: 46,
    riskLevel: "CAUTION",
    verdictHeadline: "Price is roughly half the market rate and the only photo hides everything that proves condition.",
    summaryForSpeech:
      "Proceed with caution. One thousand eight hundred and fifty ringgit is far below the usual price for a used iPhone 15 Pro. There is only one front photo, no box, no battery health screenshot and no IMEI, and the seller offers delivery only after full transfer.",
    redFlags: [
      {
        severity: "high",
        category: "Pricing",
        title: "Price far below market",
        explanation:
          "A used iPhone 15 Pro 256GB in Malaysia usually sells for RM3,500-4,300. RM1,850 suggests a locked, stolen, refurbished or non-existent phone.",
      },
      {
        severity: "high",
        category: "Payment / Deposit",
        title: "'Lalamove after full transfer'",
        explanation: "If you pay first and the phone is fake or never sent, you have no protection. Insist on COD with testing.",
      },
      {
        severity: "medium",
        category: "Visual Anomaly",
        title: "Single front photo with stock wallpaper",
        explanation:
          "Only the front screen is shown with a 9:41 stock-style lock screen. The back, frame, cameras and edges, where damage hides, are not shown.",
      },
      {
        severity: "medium",
        category: "Vague Claims",
        title: "'Box lost' and 'today only'",
        explanation: "No box means no matching IMEI to verify, and 'today only' pressures you to skip checks.",
      },
    ],
    photoVsTextCheck: [
      { claim: "Battery health 100%", observation: "No Settings > Battery screenshot is provided.", status: "unverified" },
      { claim: "No scratch at all", observation: "Back, frame and camera module are not shown.", status: "unverified" },
      { claim: "MY set, Face ID working", observation: "No IMEI or 'About' screen shown to confirm the model or region.", status: "unverified" },
      { claim: "Natural Titanium colour", observation: "The back of the phone is not visible, so the colour cannot be confirmed.", status: "unverified" },
    ],
    missingProof: [
      "Settings > General > About screenshot showing model and IMEI",
      "Settings > Battery > Battery Health screenshot",
      "Photos of the back, frame, cameras and all four corners",
      "Proof that Find My / Activation Lock is off",
      "Purchase receipt or warranty status (checkcoverage.apple.com)",
    ],
    verificationQuestions: [
      {
        id: "q1",
        targetIssue: "IMEI & battery",
        en: "Hi! Still available? Could you send screenshots of Settings > About (with IMEI) and Battery Health? Thanks!",
        ms: "Hai! Masih ada? Boleh hantar tangkapan skrin Settings > About (dengan IMEI) dan Battery Health? Terima kasih!",
        manglish: "Hi, still got ah? Can send screenshot of Settings > About with the IMEI and Battery Health? Thanks boss!",
      },
      {
        id: "q2",
        targetIssue: "Hidden damage",
        en: "Could you also send photos of the back, the sides and the camera area? I'd like to see all the corners.",
        ms: "Boleh juga hantar gambar bahagian belakang, tepi dan kamera? Saya nak tengok semua bucu.",
        manglish: "Can send also photo of the back, sides and camera part ah? Want to see all the corners also.",
      },
      {
        id: "q3",
        targetIssue: "Payment method",
        en: "Can we do COD at Komtar so I can test it and sign it in to my own Apple ID before paying?",
        ms: "Boleh kita COD di Komtar supaya saya boleh uji dan log masuk Apple ID saya sebelum bayar?",
        manglish: "Can COD at Komtar? I test first and log in my Apple ID, then I pay on the spot lah.",
      },
    ],
    safeChecklist: [
      "Meet at a busy public place (e.g. inside Komtar) and pay only after testing.",
      "Check the IMEI on the phone (*#06#) matches the seller's screenshot and is not blacklisted.",
      "Confirm Find My iPhone is off and you can sign in with your own Apple ID before paying.",
      "Test Face ID, cameras, speakers, charging port and SIM/eSIM on the spot.",
      "Never pay in full before delivery for a price this far below market.",
    ],
  },

  "legit-keyboard": {
    trustScore: 88,
    riskLevel: "LOW_RISK",
    verdictHeadline: "Well-documented listing: realistic price, original box, receipt, honest wear note and COD with testing.",
    summaryForSpeech:
      "Low risk. The price is realistic for a used Keychron K2 Pro, the seller shows the original box and a handwritten name note, mentions minor wear honestly, and offers cash on delivery at USM so you can test it first.",
    redFlags: [
      {
        severity: "low",
        category: "Vague Claims",
        title: "Receipt mentioned but not shown",
        explanation: "The seller says a receipt is available. Ask to see it before meeting so you can confirm the purchase date and store.",
      },
      {
        severity: "low",
        category: "Visual Anomaly",
        title: "Spacebar shine not clearly visible",
        explanation: "The listing mentions spacebar shine. Ask for a close-up to confirm it is only cosmetic.",
      },
    ],
    photoVsTextCheck: [
      { claim: "Comes with original box", observation: "A Keychron K2 Pro box is visible in the photo.", status: "verified" },
      { claim: "Seller is a USM student, COD Sungai Dua", observation: "A handwritten note with the seller's handle and COD location is in the photo.", status: "verified" },
      { claim: "Receipt available", observation: "The receipt itself is not shown.", status: "unverified" },
      { claim: "Extra keycaps, cable and puller included", observation: "Accessories are not visible in the photo.", status: "unverified" },
    ],
    missingProof: [
      "Photo of the receipt from Impulse Gaming",
      "Close-up of the spacebar and switches",
      "Photo of the included cable, keycaps and puller",
    ],
    verificationQuestions: [
      {
        id: "q1",
        targetIssue: "Receipt",
        en: "Hi! Keyboard looks great. Could you send a quick photo of the receipt? Thanks!",
        ms: "Hai! Papan kekunci nampak bagus. Boleh hantar gambar resit? Terima kasih!",
        manglish: "Hi! Keyboard looks solid. Can send a photo of the receipt ah? Thanks!",
      },
      {
        id: "q2",
        targetIssue: "Accessories",
        en: "Could you show the cable, extra keycaps and puller in one photo so I know everything is included?",
        ms: "Boleh tunjuk kabel, keycap tambahan dan puller dalam satu gambar supaya saya tahu semuanya ada?",
        manglish: "Can snap one photo with the cable, extra keycaps and puller? Just to confirm all included ya.",
      },
      {
        id: "q3",
        targetIssue: "Testing at COD",
        en: "Can I bring my laptop to the COD to test Bluetooth and every key before paying?",
        ms: "Boleh saya bawa laptop masa COD untuk uji Bluetooth dan semua kekunci sebelum bayar?",
        manglish: "I bring my laptop during COD to test Bluetooth and all the keys first, can?",
      },
    ],
    safeChecklist: [
      "Bring a laptop or phone to the COD and test Bluetooth, wired mode and every key (e.g. with an online key tester).",
      "Check the serial number on the box matches the keyboard.",
      "Meet in a public spot on campus during the day.",
      "Pay by DuitNow or cash only after testing.",
    ],
  },
};
