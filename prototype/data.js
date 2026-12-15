// Drawer prototype, round 10: fake data for one Circle.
// All people, businesses, numbers and addresses are made up. "Today" in the prototype is Mon 14 Dec 2026.
//
// Each project's page is authored below as short text, read once at load into lines with fields
// (kind, words, who has it to do, who it's waiting on, date, who must agree, who added it and when).
// The person never sees this shorthand. Segments after the words, separated by " · ":
//   ## Heading                     plain line                      ✗ Dropped line · why
//   ☐ Tick · Jo (Jo to do)          ✓ Tick · who did it · when
//   ⏳ Who · what · since 2026-12-04 · chased 2026-12-08
//   📅 2026-12-18 · what · agree Jo  → ☐ the next step
//   any line may end with "+jo 2026-12-13" (added by Jo, that day) and "new" (added since Sam last looked).
window.FB_SEED = {
  today: '2026-12-14',

  members: {
    sam: { name: 'Sam' },
    jo: { name: 'Jo' },
    izzy: { name: 'Izzy' },
    theo: { name: 'Theo' },
    ellie: { name: 'Ellie' }
  },

  projects: {
    'p-xmas': {
      title: 'Christmas presents', onlyFor: ['sam', 'jo'],
      text: [
        '## Who',
        'Izzy, Theo, Ellie and Kit',
        '## Ideas',
        '☐ Theo: noise-cancelling headphones, about £35',
        '☐ Theo: Northgate FC away shirt, about £45',
        '☐ Ellie: a book? Something by Clare Linden',
        '☐ Ellie: The Salt Path Atlas, hardback, about £18',
        '☐ Izzy: Polaroid film, i-Type twin pack, about £25',
        '☐ Kit: Northgate FC scarf, about £15',
        'Ellie: the green jumper idea came from Izzy, who saw it on the market',
        '✗ Theo: The Long Walk Home, hardback · he already has it (Theo, Sun)',
        '✗ Ellie: perfume · she is allergic to most of it',
        '✗ Kit: a mug · too dull',
        '## Bought',
        '✓ Izzy: hoodie from her uni shop, size L, £40 · Sam · Fri',
        '✓ Izzy: socks and a mug, £16 · Sam · Wed',
        '✓ Izzy: the same hoodie in size M (wrong size), £40 · Sam · 7 Dec',
        '✓ Izzy: refund for the size M hoodie, £40 back · Sam · Fri',
        '✓ Ellie: green jumper from the market, size 10, £30 · Jo · Tue',
        '✓ Ellie: the same green jumper again, £30 · Sam · Wed',
        '✓ Ellie: candle set, £14 · Sam · Fri',
        '✓ Ellie: Wintering, paperback, £10.99 · Sam · Sat',
        '✓ Stocking fillers for everyone, £22 · Jo · Sat',
        '☐ Ellie: take the second green jumper back to the market stall, money back £30 · Jo',
        '## Wrapping',
        '📅 2026-12-18 · Fri 18 Dec, evening: wrapping together · agree Jo',
        '✓ Wrapping paper and Sellotape · Jo · Sun',
        '## Also',
        '☐ Mulled wine · +jo 2026-12-13 · new'
      ].join('\n'),
      log: [
        { by: 'jo', day: 'Sun', text: "I'll take the second jumper back on Saturday, I'm in town anyway. Put mulled wine on the list too.", at: 60 },
        { by: 'jo', day: 'Sun', text: 'Got the wrapping paper and Sellotape in town.' },
        { by: 'sam', day: 'Sun', text: 'Theo says he already has The Long Walk Home. Dropped it.' },
        { by: 'sam', day: 'Wed', text: "Picked up Ellie's green jumper at the market. Oops, Jo already got it online on Tuesday. One goes back." ,
          replies: [{ by: 'jo', day: 'Wed', text: 'Ha! One of them goes back then.' }, { by: 'sam', day: 'Wed', text: 'Yours or mine?' }] },
        { by: 'jo', day: 'Tue', text: "Ordered Ellie's green jumper online." },
        { by: 'sam', day: 'Fri', text: "Ordered Izzy's hoodie and Ellie's candles online. The size M hoodie refund came through." }
      ]
    },

    'p-bike': {
      title: 'Stolen motorbike',
      text: [
        '## References',
        'Police: crime ref 47/88123/26 · PC Rahman, Eastwick station',
        'Insurer: Shield Direct, 01632 000 845 · policy SD-4471-0938 · claim CL-220931 · handler Priya',
        'Garage: Northgate Motorcycles, Lee, 01632 000 276 · job NM-5512',
        '',
        '## Now',
        '⏳ Priya at Shield Direct · to OK the repair · since 2026-12-12',
        'Lee says Shield Direct approved it on Fri; Priya says not yet. Who said what is in Notes',
        '☐ Book Northgate to start the repair once Priya OKs it',
        '',
        '## The bike',
        'Honda CB500F, red, 2021 · reg WU21 KZP',
        'Taken from the drive overnight, 2 to 3 Dec',
        'Recovered Thu 10 Dec on the Northgate estate: ignition damaged, fairing cracked',
        '',
        '## The claim',
        '✗ Claim it as a total loss · out of date: the bike was found, so it became a repair claim on Fri 11 Dec',
        'Quote from Northgate, £1,184: the PDF is in Notes, Sat',
        '✓ Report it to the police · Sam · 3 Dec',
        '✓ Find the policy number (in the renewal email from March) · Sam · 3 Dec',
        '✓ Start the claim · Sam · 4 Dec',
        '✓ Switch it to a repair claim · Sam · Fri',
        '✓ Arrange for Northgate to collect the bike · Sam · Fri',
        '✓ Send the quote to Priya · Sam · Sat'
      ].join('\n'),
      log: [
        { by: 'sam', day: 'Fri', text: 'Priya (Shield Direct): nothing approved yet, she is waiting for their engineer to look at the photos.' },
        { by: 'sam', day: 'Fri', text: 'Lee (Northgate): Shield Direct have approved it, he says.',
          replies: [{ by: 'jo', day: 'Sun', text: 'Ask Priya to put it in an email before Lee starts?', at: 60 }] },
        { by: 'sam', day: 'Sat', text: 'Sent the quote to Priya.' },
        { by: 'sam', day: 'Sat', file: 'Northgate quote NM-5512.pdf, £1,184' },
        { by: 'sam', day: '11 Dec', text: 'Rang Shield Direct: switched to a repair claim. Handler is Priya.' },
        { by: 'sam', day: '10 Dec', text: 'Police rang: the bike was found on the Northgate estate. Ignition damaged.' },
        { by: 'sam', day: '3 Dec', text: 'Bike gone from the drive this morning. Reported it, ref 47/88123/26.' }
      ]
    },

    'p-security': {
      title: 'Home security', related: ['p-bike'],
      text: [
        '⏳ Dan · to call back about the cameras and the light · since 2026-12-04 · chased 2026-12-08',
        '',
        '## Why',
        'After the bike went: cameras on the drive and a light over the garage door',
        '',
        '## Dan Price, electrician',
        'Recommended by Pat next door · 01632 000 488 · WhatsApp is best',
        '',
        '## What we want',
        'Two cameras: the drive and the back gate',
        'A motion light over the garage door',
        'Budget: up to about £800',
        '',
        '## Ideas',
        'A doorbell camera instead of the drive one? Ask Dan'
      ].join('\n'),
      log: [
        { by: 'sam', day: 'Tue', text: 'WhatsApped Dan again. Read, no reply.' },
        { by: 'sam', day: '9 Dec', text: 'Dan said he would call "this week" about a quote.' },
        { by: 'sam', day: '4 Dec', text: 'Pat says Dan is good but slow. Worth the wait.' }
      ]
    },

    'p-car': {
      title: 'Car warning light',
      text: [
        '→ ☐ Call Smiths Garage',
        '',
        '## What to say',
        'Engine warning light came on, on the bypass last Thursday. It still drives normally. Can they look at it this week or next?',
        '',
        '## The car',
        'Ford Focus 1.0 Titanium, silver, 2019 · reg KX19 HBN · about 48,200 miles',
        'Last time: Hilltop Motors, March, annual service and front brake pads, £180. Hilltop has since closed.',
        '',
        '## Garages',
        'Smiths Garage, Eastwick: 01632 000 214 · Unit 4, Brookside Lane · weekdays 8 to 5.30, Sat mornings',
        'Ridgeway Garage, Millbrook: 01632 000 631 · Pat next door recommends them',
        '',
        '## Then',
        '☐ Drop the car at Smiths Garage',
        '☐ Note what it cost and what was done'
      ].join('\n'),
      log: [
        { by: 'jo', day: 'Sun', text: 'Found the service book. Hilltop did the last service but they have closed, so we need another garage.' },
        { by: 'jo', day: 'Sun', photo: 'V5C log book' },
        { by: 'sam', day: 'Thu', text: 'car light thing', note: 'Captured by voice' }
      ]
    },

    'p-boiler': {
      title: 'Boiler service',
      text: [
        '→ ☐ Call Kingfisher Heating to book the service · Sam',
        'Kingfisher Heating: 01632 000 377',
        '',
        '## The boiler',
        'Halden Combi 30 (from the label photo)',
        'Last service: November last year, Kingfisher, all fine',
        'Warranty runs to 2028 if it is serviced every year'
      ].join('\n'),
      log: [
        { by: 'jo', day: 'Sun', text: 'Due again this month. Sam, can you call them?' },
        { by: 'jo', day: 'Oct', photo: 'Label on the boiler' }
      ]
    },

    'p-bins': {
      title: 'Bins missed',
      text: [
        '→ ☐ Call the council about the missed bins',
        'Council waste team: 01632 000 400 · reference from last time WC-118204',
        'Last time (21 Nov) they said the crew had skipped Pine Close and would flag our address'
      ].join('\n'),
      log: [
        { by: 'sam', day: 'Fri', text: 'Missed again this week.' },
        { by: 'jo', day: '21 Nov', text: 'Rang them. Ref WC-118204. They said the crew had skipped Pine Close.' }
      ]
    },

    'p-dentist': {
      title: 'Dentist check-ups',
      text: [
        "→ ☐ Call Oakfield Dental for Izzy's and Theo's check-ups",
        'Oakfield Dental: 01632 000 552 · 18 Oakfield Road, Millbrook',
        'Izzy is home 19 Dec to 10 Jan, any day except the 24th',
        '',
        '## Booked',
        "📅 2026-12-22 · Tue 22 Dec, 9.00am: Jo's check-up",
        "📅 2026-12-22 · Tue 22 Dec, 9.20am: Sam's check-up",
        '',
        '## Last time',
        'June: one appointment was missed and rebooked. They waived the fee.'
      ].join('\n'),
      log: [
        { by: 'izzy', day: 'Fri', text: "I'm home 19 Dec to 10 Jan, any day works except the 24th." },
        { by: 'jo', day: 'Thu', text: "Booked Sam's and mine for Tue 22 Dec. Izzy and Theo still to do." }
      ]
    },

    'p-sf': {
      title: "Izzy's student finance",
      text: [
        '→ ☐ Send Izzy the household income figures · Sam',
        'The form wants household income for the 2024 to 2025 tax year, from both P60s',
        "The P60s are in the filing box in the study, folder marked 'Tax'"
      ].join('\n'),
      log: [
        { by: 'jo', day: 'Wed', text: "The P60s are in the filing box, 'Tax' folder." },
        { by: 'izzy', day: 'Wed', text: 'The form wants household income. Dad, can you send me the numbers?' }
      ]
    },

    'p-jopresent': {
      title: "Jo's present", onlyFor: ['sam', 'theo', 'ellie'], related: ['p-xmas'],
      text: [
        "→ ☐ Collect the bracelet from Lacey's",
        "Lacey's Jewellers, 7 The Broadway, Millbrook · Mon to Sat, 9.30am to 5pm",
        'Silver bracelet, £85, ref L-2291, already paid · ready from the 15th',
        '',
        '## Ideas',
        'Earrings to go with it?'
      ].join('\n'),
      log: [
        { by: 'sam', day: 'Thu', text: "Ordered the bracelet at Lacey's. Ready to collect from the 15th." }
      ]
    },

    'p-izzy21': {
      title: "Izzy's 21st", onlyFor: ['sam', 'jo', 'theo', 'ellie'],
      text: [
        '→ ☐ Call The Old Mill to book a table for 3 June',
        'The Old Mill: 01632 000 719',
        'All of us plus Kit: seven people',
        "📅 2027-06-03 · Thu 3 Jun 2027: Izzy's 21st birthday",
        '',
        '## Present',
        'Fujifilm X-T30 II camera, about £700. Ellie and Theo are chipping in',
        '☐ Order the camera',
        '☐ Tell Theo and Ellie the plan'
      ].join('\n'),
      log: [
        { by: 'sam', day: 'Sat', text: 'Keep this between us, it is a surprise.' },
        { by: 'jo', day: 'Sat', text: 'For her 21st: a meal at The Old Mill on the 3rd, and a proper camera as her present.' }
      ]
    },

    'p-passport': {
      title: "Jo's passport renewal",
      text: [
        '→ ☐ Get a digital passport photo · Jo',
        'The photo booth at Millbrook station gives a digital code for the online form',
        'Old passport number: 5480 112 93',
        '☐ Fill in the online renewal form',
        '📅 2027-04-14 · Wed 14 Apr 2027: passport expires',
        'Holiday is in August, so get it done well before'
      ].join('\n'),
      log: [
        { by: 'jo', day: 'Sat', photo: 'Old passport, photo page' },
        { by: 'jo', day: 'Sat', text: 'Holiday is in August so I want this done well before.' }
      ]
    }
  },

  // Ideas not yet sorted (newest first). Each is visible only to the person who wrote it until it is sorted.
  ideas: [
    { id: 'i-fence', text: 'The fence blew down last night, should get it replaced', by: 'sam', day: 'today' },
    { id: 'i-rattle', text: 'rattle from the car', by: 'jo', day: 'Sun' },
    { id: 'i-finance', text: 'Need to do a financial review', by: 'sam', day: 'Sat' },
    { id: 'i-camera', text: 'a lens to go with the camera?', by: 'jo', day: 'Sat', onlyFor: ['sam', 'jo', 'theo', 'ellie'] },
    { id: 'i-van', text: 'need a van to move house on the 9th', by: 'theo', day: 'Sat' },
    { id: 'i-lessons', text: 'book more driving lessons for the holidays', by: 'izzy', day: 'Fri' },
    { id: 'i-earrings', text: "earrings to go with Jo's bracelet", by: 'sam', day: 'Thu', onlyFor: ['sam', 'theo', 'ellie'] },
    { id: 'i-noise', text: 'car making a noise when I brake', by: 'sam', day: 'Wed' },
    { id: 'i-insurance', text: 'that thing about the insurance and the letter', by: 'sam', day: 'Tue' },
    { id: 'i-prescription', text: 'repeat prescription', by: 'jo', day: 'Mon' }
  ],

  // The one canned follow-up kept after review: ticking the headphones suggests batteries (stand-in for the AI).
  afterTick: [
    { match: /headphones/i, text: 'Batteries for the headphones' }
  ],

  // Fake dictation for the mic button.
  dictation: 'car making a noise when I brake'
};
