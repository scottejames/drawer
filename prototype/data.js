// Drawer prototype, round 2: fake data for one Household.
// All businesses, numbers and addresses are fictional. "Today" in the prototype is Mon 14 Dec 2026.
window.FB_SEED = {
  today: '2026-12-14',

  members: {
    sam: { name: 'Sam' },
    jo: { name: 'Jo' },
    izzy: { name: 'Izzy' },
    theo: { name: 'Theo' },
    ellie: { name: 'Ellie' }
  },

  // Things the Household has a lasting relationship with.
  // aliases: words that name it in an Ask. role: things that can stand in for each other ("the one to use").
  things: {
    car: { name: 'The car', kind: 'Vehicle', aliases: ['car', 'focus'] },
    smiths: { name: 'Smiths Garage (Eastwick)', short: 'Smiths Garage', kind: 'Business', role: 'garage', preferred: true, aliases: ['smiths', 'garage'] },
    ridgeway: { name: 'Ridgeway Garage', short: 'Ridgeway Garage', kind: 'Business', role: 'garage', aliases: ['ridgeway', 'garage'] },
    hilltop: { name: 'Hilltop Motors', short: 'Hilltop Motors', kind: 'Business', role: 'garage', retired: true, aliases: ['hilltop'] },
    boiler: { name: 'The boiler', kind: 'Appliance', aliases: ['boiler'] },
    kingfisher: { name: 'Kingfisher Heating', short: 'Kingfisher Heating', kind: 'Business', aliases: ['kingfisher', 'heating', 'engineer'] },
    dentist: { name: 'Oakfield Dental Practice', short: 'Oakfield Dental', kind: 'Business', aliases: ['dentist', 'dental', 'oakfield'] },
    council: { name: 'Council waste team', kind: 'Business', aliases: ['council', 'bins', 'bin'] },
    lacey: { name: "Lacey's Jewellers", kind: 'Business', hiddenFrom: ['jo'], aliases: ['lacey', 'laceys', 'jeweller', 'jewellers'] },
    oldmill: { name: 'The Old Mill (restaurant)', short: 'The Old Mill', kind: 'Business', hiddenFrom: ['izzy'], aliases: ['old mill', 'mill', 'restaurant'] }
  },

  // Facts belong to a Thing (or to a Project when thing is null).
  // suggestion: set = AI-made, not yet accepted; shows its source and an Accept tap.
  facts: {
    'car-reg': { thing: 'car', label: 'Reg', value: 'KX19 HBN', by: 'jo', day: 'Sun' },
    'car-make': { thing: 'car', label: 'Make and model', value: 'Ford Focus 1.0 Titanium, silver, 2019', by: 'jo', day: 'Sun' },
    'car-v5c': { thing: 'car', label: 'Log book (V5C)', value: 'Photo of the V5C', type: 'photo', by: 'jo', day: 'Sun' },
    'car-mileage': { thing: 'car', label: 'Mileage', value: 'About 48,200', by: 'jo', day: 'Sun' },
    'car-lasttime': { thing: 'car', label: 'Last time', value: 'Hilltop Motors, March: annual service and front brake pads, £180. Hilltop has since closed.', by: 'jo', day: 'Sun' },

    'smiths-phone': { thing: 'smiths', label: 'Phone', value: '01632 000 214', type: 'tel', suggestion: { source: "Smiths Garage's own website (Eastwick branch page)" } },
    'smiths-addr': { thing: 'smiths', label: 'Address', value: 'Unit 4, Brookside Lane, Eastwick', type: 'addr', suggestion: { source: "Smiths Garage's own website" } },
    'smiths-hours': { thing: 'smiths', label: 'Open', value: 'Mon to Fri 8am to 5.30pm, Sat mornings', suggestion: { source: "Smiths Garage's own website" } },

    'ridgeway-phone': { thing: 'ridgeway', label: 'Phone', value: '01632 000 631', type: 'tel', by: 'jo', day: 'Sat' },
    'ridgeway-addr': { thing: 'ridgeway', label: 'Address', value: '2 Ridgeway Road, Millbrook', type: 'addr', by: 'jo', day: 'Sat' },
    'ridgeway-note': { thing: 'ridgeway', label: 'Why', value: 'Recommended by Pat next door: fair prices, honest about what needs doing.', by: 'jo', day: 'Sat' },

    'hilltop-phone': { thing: 'hilltop', label: 'Phone', value: '01632 000 118', type: 'tel', by: 'sam', day: 'Mar' },

    'car-say': { thing: null, project: 'p-car', label: 'What to say', value: 'Engine warning light came on, on the bypass last Thursday. It still drives normally. Can they look at it this week or next?', by: 'jo', day: 'Sun' },

    'boiler-model': { thing: 'boiler', label: 'Make and model', value: 'Halden Combi 30 (from the label photo)', by: 'jo', day: 'Oct' },
    'boiler-last': { thing: 'boiler', label: 'Last service', value: 'November last year, Kingfisher Heating, all fine', by: 'sam', day: 'Nov 2025' },
    'boiler-warranty': { thing: 'boiler', label: 'Warranty', value: 'Runs to 2028 if it is serviced every year', suggestion: { source: 'Halden warranty page, matched to the model on the label photo' } },
    'kingfisher-phone': { thing: 'kingfisher', label: 'Phone', value: '01632 000 377', type: 'tel', by: 'sam', day: 'Nov 2025' },

    'dentist-phone': { thing: 'dentist', label: 'Phone', value: '01632 000 552', type: 'tel', by: 'jo', day: 'Jun' },
    'dentist-addr': { thing: 'dentist', label: 'Address', value: '18 Oakfield Road, Millbrook', type: 'addr', by: 'jo', day: 'Jun' },
    'dentist-izzy': { thing: null, project: 'p-dentist', label: 'Izzy is home', value: '19 Dec to 10 Jan, any day except the 24th', by: 'izzy', day: 'Fri' },
    'dentist-lasttime': { thing: null, project: 'p-dentist', label: 'Last time', value: 'June: one appointment was missed and rebooked. They waived the fee.', by: 'jo', day: 'Jun' },

    'council-phone': { thing: 'council', label: 'Phone', value: '01632 000 400', type: 'tel', by: 'jo', day: '21 Nov' },
    'council-ref': { thing: null, project: 'p-bins', label: 'Reference from last time', value: 'WC-118204', by: 'jo', day: '21 Nov' },
    'council-lasttime': { thing: null, project: 'p-bins', label: 'Last time', value: 'They said the crew had skipped Pine Close and they would flag our address.', by: 'jo', day: '21 Nov' },

    'passport-number': { thing: null, project: 'p-passport', label: 'Old passport number', value: '5480 112 93', by: 'jo', day: 'Sat' },
    'passport-booth': { thing: null, project: 'p-passport', label: 'Where to get the photo', value: 'The photo booth at Millbrook station gives a digital code for the online form', suggestion: { source: 'Passport photo booth finder' } },

    'fence-where': { thing: null, project: 'p-fence', label: 'Which panel', value: 'Back fence, third panel from the shed. Posts look fine.', by: 'sam', day: '9 Nov' },
    'fence-size': { thing: null, project: 'p-fence', label: 'Likely size', value: 'Most panels here are 6ft by 5ft. Worth measuring first.', suggestion: { source: 'Photo in the Log, compared with standard panel sizes' } },

    'sf-needs': { thing: null, project: 'p-sf', label: 'What the form needs', value: 'Household income for the 2024 to 2025 tax year, from both P60s', by: 'izzy', day: 'Wed' },
    'sf-where': { thing: null, project: 'p-sf', label: 'Where the P60s are', value: "Filing box in the study, folder marked 'Tax'", by: 'jo', day: 'Wed' },

    'xmas-theo': { thing: null, project: 'p-xmas', label: 'Theo asked for', value: "'The Long Walk Home' (hardback)", by: 'ellie', day: 'Sat' },
    'xmas-ellie': { thing: null, project: 'p-xmas', label: 'Which jumper', value: 'The green one on the knitwear stall, size 10', by: 'izzy', day: 'Fri' },

    'lacey-ref': { thing: 'lacey', label: 'Order', value: 'Silver bracelet, ref L-2291, already paid', by: 'sam', day: 'Thu' },
    'lacey-addr': { thing: 'lacey', label: 'Address', value: '7 The Broadway, Millbrook', type: 'addr', by: 'sam', day: 'Thu' },
    'lacey-hours': { thing: 'lacey', label: 'Open', value: 'Mon to Sat, 9.30am to 5pm', suggestion: { source: "Lacey's shop listing" } },

    'oldmill-phone': { thing: 'oldmill', label: 'Phone', value: '01632 000 719', type: 'tel', by: 'jo', day: 'Sat' },
    'm21-who': { thing: null, project: 'p-izzy21', label: 'Who is coming', value: 'All of us plus Kit: seven people', by: 'jo', day: 'Sat' },
    'm21-camera': { thing: null, project: 'p-izzy21', label: 'The camera', value: 'Fujifilm X-T30 II, about £700. Ellie and Theo are chipping in.', by: 'jo', day: 'Sat' }
  },

  // Steps. ctx: phone | out | computer | home (one context each).
  // briefing: only what the action needs. more: the rest, behind "More".
  // givenTo/givenBy: Giving a Step. takenBy: Taking a Step.
  steps: {
    's-car-call': { project: 'p-car', title: 'Call Smiths Garage', ctx: 'phone',
      briefing: ['smiths-phone', 'car-say', 'car-reg', 'car-lasttime'], more: ['car-make', 'car-mileage', 'smiths-addr', 'smiths-hours'] },
    's-car-drop': { project: 'p-car', title: 'Drop the car at Smiths Garage', ctx: 'out',
      briefing: ['smiths-addr', 'car-reg'], more: ['smiths-hours'] },
    's-car-note': { project: 'p-car', title: 'Note what it cost and what was done', ctx: 'phone', briefing: [] },

    's-xmas-theo': { project: 'p-xmas', title: "Order Theo's book", ctx: 'computer', briefing: ['xmas-theo'] },
    's-xmas-ellie': { project: 'p-xmas', title: "Buy Ellie's green jumper at the market", ctx: 'out', takenBy: 'izzy', briefing: ['xmas-ellie'] },
    's-xmas-wrap': { project: 'p-xmas', title: 'Wrap everything', ctx: 'home', briefing: [] },

    's-jo-collect': { project: 'p-jopresent', title: "Collect the bracelet from Lacey's", ctx: 'out',
      briefing: ['lacey-ref', 'lacey-addr'], more: ['lacey-hours'] },

    's-passport-photo': { project: 'p-passport', title: 'Get a digital passport photo', ctx: 'out', takenBy: 'jo', briefing: ['passport-booth'] },
    's-passport-form': { project: 'p-passport', title: 'Fill in the online renewal form', ctx: 'computer', briefing: ['passport-number'] },

    's-dentist-call': { project: 'p-dentist', title: "Call Oakfield Dental for Izzy's and Theo's check-ups", ctx: 'phone',
      briefing: ['dentist-phone', 'dentist-izzy', 'dentist-lasttime'], more: ['dentist-addr'] },

    's-boiler-call': { project: 'p-boiler', title: 'Call Kingfisher Heating to book the service', ctx: 'phone', givenTo: 'sam', givenBy: 'jo',
      briefing: ['kingfisher-phone', 'boiler-model', 'boiler-last'], more: ['boiler-warranty'] },

    's-fence-measure': { project: 'p-fence', title: 'Measure the gap for the new panel', ctx: 'home', briefing: ['fence-where'], more: ['fence-size'] },
    's-fence-buy': { project: 'p-fence', title: 'Order a replacement panel', ctx: 'computer', briefing: ['fence-size'] },

    's-bins-call': { project: 'p-bins', title: 'Call the council about the missed bins', ctx: 'phone',
      briefing: ['council-phone', 'council-ref', 'council-lasttime'] },

    's-sf-send': { project: 'p-sf', title: 'Send Izzy the household income figures', ctx: 'computer', givenTo: 'sam', givenBy: 'jo',
      briefing: ['sf-needs', 'sf-where'] },

    's-21-table': { project: 'p-izzy21', title: 'Call The Old Mill to book a table for 3 June', ctx: 'phone', briefing: ['oldmill-phone', 'm21-who'] },
    's-21-camera': { project: 'p-izzy21', title: 'Order the camera', ctx: 'computer', briefing: ['m21-camera'] },
    's-21-tell': { project: 'p-izzy21', title: 'Tell Theo and Ellie the plan', ctx: 'phone', briefing: ['m21-who'] }
  },

  // Projects. plan = ordered Step ids; the Next Step is the first not done.
  // keywords: plain words used to spot an Idea that belongs to this Project (duplicates).
  // Log entries: newest first. kind 'sys' and 'done' are system lines, shown as secondary.
  projects: {
    'p-car': { title: 'Car warning light', things: ['car', 'smiths', 'hilltop'],
      keywords: ['car', 'engine', 'warning', 'light', 'garage', 'brake', 'noise', 'rattle', 'mot', 'tyre', 'clutch'],
      plan: ['s-car-call', 's-car-drop', 's-car-note'],
      log: [
        { by: 'jo', day: 'Sun', text: 'Found the service book. Hilltop did the last service but they have closed, so I asked the Drawer for another garage.' },
        { by: 'jo', day: 'Sun', photo: 'V5C log book' },
        { by: 'jo', day: 'Sun', kind: 'sys', text: 'Made this a Project from the Inbox' },
        { by: 'sam', day: 'Thu', text: 'car light thing', note: 'Captured by voice' }
      ] },
    'p-xmas': { title: 'Christmas presents', tags: ['Christmas'], things: [],
      keywords: ['christmas', 'xmas', 'present', 'gift', 'wrap', 'wrapping', 'stocking'],
      events: [{ date: '2026-12-24', what: 'Ellie and Kit arrive' }],
      plan: ['s-xmas-theo', 's-xmas-ellie', 's-xmas-wrap'],
      blocks: { 's-xmas-wrap': 'Wrapping is Blocked by buying' },
      log: [
        { by: 'ellie', day: 'Sat', text: 'Theo wants The Long Walk Home. Kit and I are here on the 24th.' },
        { by: 'izzy', day: 'Fri', text: "I'll get Ellie the green jumper from the market." }
      ] },
    'p-jopresent': { title: "Jo's present", tags: ['Christmas'], hiddenFrom: ['jo'], things: ['lacey'],
      keywords: ['bracelet', 'lacey', 'earrings', 'jewellery', 'necklace'],
      related: ['p-xmas'],
      plan: ['s-jo-collect'],
      log: [
        { by: 'sam', day: 'Thu', text: "Ordered the bracelet at Lacey's. Ready to collect from the 15th." }
      ] },
    'p-passport': { title: "Jo's passport renewal", things: [],
      keywords: ['passport'],
      events: [{ date: '2027-04-14', what: 'Passport expires' }],
      plan: ['s-passport-photo', 's-passport-form'],
      log: [
        { by: 'jo', day: 'Sat', photo: 'Old passport, photo page' },
        { by: 'jo', day: 'Sat', text: 'Holiday is in August so I want this done well before.' }
      ] },
    'p-dentist': { title: 'Dentist check-ups', things: ['dentist'],
      keywords: ['dentist', 'dental', 'checkup', 'teeth', 'hygienist'],
      events: [
        { date: '2026-12-22', time: '9.00am', what: "Jo's check-up" },
        { date: '2026-12-22', time: '9.20am', what: "Sam's check-up" }
      ],
      plan: ['s-dentist-call'],
      log: [
        { by: 'izzy', day: 'Fri', text: "I'm home 19 Dec to 10 Jan, any day works except the 24th." },
        { by: 'jo', day: 'Thu', text: "Booked Sam's and mine for Tue 22 Dec. Izzy and Theo still to do." }
      ] },
    'p-boiler': { title: 'Boiler service', things: ['boiler', 'kingfisher'],
      keywords: ['boiler', 'heating', 'radiator', 'kingfisher'],
      plan: ['s-boiler-call'],
      log: [
        { by: 'jo', day: 'Sun', text: 'Due again this month. Number and model are in the Briefing.' },
        { by: 'jo', day: 'Oct', photo: 'Label on the boiler' }
      ] },
    'p-fence': { title: 'Fence panel', things: [], lastTouched: '9 Nov',
      keywords: ['fence', 'panel'],
      plan: ['s-fence-measure', 's-fence-buy'],
      log: [
        { by: 'sam', day: '9 Nov', photo: 'The gap in the back fence' },
        { by: 'sam', day: '9 Nov', text: 'Blew down in the storm. Third panel from the shed.' }
      ] },
    'p-bins': { title: 'Bins missed', things: ['council'],
      keywords: ['bins', 'bin', 'council', 'collection', 'recycling'],
      plan: ['s-bins-call'],
      log: [
        { by: 'sam', day: 'Fri', text: 'Missed again this week.' },
        { by: 'jo', day: '21 Nov', text: 'Rang them. Ref WC-118204. They said the crew had skipped Pine Close.' }
      ] },
    'p-sf': { title: "Izzy's student finance", things: [],
      keywords: ['student', 'finance', 'p60', 'income'],
      plan: ['s-sf-send'],
      log: [
        { by: 'jo', day: 'Wed', text: "The P60s are in the filing box, 'Tax' folder." },
        { by: 'izzy', day: 'Wed', text: 'The form wants household income. Dad, can you send me the numbers?' }
      ] },
    'p-izzy21': { title: "Izzy's 21st", hiddenFrom: ['izzy'], things: ['oldmill'],
      keywords: ['21st', 'birthday', 'camera', 'party', 'mill'],
      events: [{ date: '2027-06-03', what: "Izzy's 21st birthday" }],
      plan: ['s-21-table', 's-21-camera', 's-21-tell'],
      log: [
        { by: 'sam', day: 'Sat', text: 'Keep this between us, it is a surprise.' },
        { by: 'jo', day: 'Sat', text: 'For her 21st: a meal at The Old Mill on the 3rd, and a proper camera as her present.' }
      ] }
  },

  // Ideas waiting in the Inbox (newest first). hiddenFrom: never shown to those Members.
  ideas: [
    { id: 'i-rattle', text: 'rattle from the car', by: 'jo', day: 'Sun' },
    { id: 'i-camera', text: 'a lens to go with the camera?', by: 'jo', day: 'Sat', hiddenFrom: ['izzy'] },
    { id: 'i-van', text: 'need a van to move house on the 9th', by: 'theo', day: 'Sat' },
    { id: 'i-earrings', text: "earrings to go with Jo's bracelet", by: 'sam', day: 'Thu', hiddenFrom: ['jo'] },
    { id: 'i-insurance', text: 'that thing about the insurance and the letter', by: 'sam', day: 'Tue' },
    { id: 'i-prescription', text: 'repeat prescription', by: 'jo', day: 'Mon' }
  ],

  // Canned AI-drafted first Steps, picked by keyword when an Idea is promoted.
  // {garage} is replaced with the garage marked as the one to use.
  firstSteps: [
    { match: /insurance|renewal|letter/i, title: 'Find the renewal letter and take a photo of it', source: 'the words in the Idea' },
    { match: /prescription|gp|surgery/i, title: 'Order the repeat prescription online', source: 'the words in the Idea' },
    { match: /van|move|moving/i, title: 'Get two van hire quotes online for the Saturday', source: 'the words in the Idea' },
    { match: /car|garage|noise|rattle|mot|brake/i, title: 'Call {garage}', source: '{garage} is the garage marked as the one to use' },
    { match: /boiler|heating/i, title: 'Call Kingfisher Heating', source: 'Kingfisher Heating did the last boiler service' },
    { match: /.*/, title: 'Write down the first small thing that would move this on', source: 'a general first Step, as the Idea is short' }
  ],

  // Real actions already in the Household's history. Since-lines are worded from these per person.
  activity: [
    { t: 1, day: 'Wed', by: 'jo', kind: 'give', step: 's-sf-send', to: 'sam' },
    { t: 2, day: 'Thu', by: 'sam', kind: 'note', project: 'p-jopresent' },
    { t: 3, day: 'Fri', by: 'izzy', kind: 'note', project: 'p-dentist' },
    { t: 4, day: 'Sat', by: 'ellie', kind: 'note', project: 'p-xmas' },
    { t: 5, day: 'Sat', by: 'jo', kind: 'note', project: 'p-izzy21' },
    { t: 6, day: 'Sun', by: 'jo', kind: 'give', step: 's-boiler-call', to: 'sam' }
  ],

  // Fake dictation for the mic button.
  dictation: 'car making a noise when I brake'
};
