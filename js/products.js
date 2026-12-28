/* PRODUCT LIST - DEMO RATES. Change `price` here (rupees per 1 kg, or per 1 litre when unit is "L").
   `sizes` are the pack sizes on sale, in kg or litres. `img` is the file name in images/products/. */
(function () {
  const b = (en, te) => ({ en, te });

  window.CATEGORIES = [
    { id: "grains", name: b("Rice, pulses & millets", "బియ్యం, పప్పులు, చిరుధాన్యాలు") },
    { id: "spices", name: b("Spices & powders", "మసాలాలు & పొడులు") },
    { id: "sweet", name: b("Jaggery (Bellam)", "బెల్లం") },
    { id: "oils", name: b("Oils", "నూనెలు") },
    { id: "honey", name: b("Honey & ghee", "తేనె & నెయ్యి") },
    { id: "ready", name: b("Ready mixes", "రెడీ మిక్స్‌లు") }
  ];

  const dry = b("Keep in an airtight container in a cool, dry place. Use a dry spoon.", "గాలి చొరబడని డబ్బాలో చల్లని, పొడి చోట ఉంచండి. పొడి చెంచా వాడండి.");
  const oilStore = b("Close the lid tightly and keep away from sunlight.", "మూత గట్టిగా పెట్టి, ఎండ తగలని చోట ఉంచండి.");
  const oilTip = b("Natural oil may look cloudy or leave a little sediment at the bottom.", "సహజ నూనె కొంచెం మసకగా కనిపించవచ్చు లేదా అడుగున కొద్దిగా మడ్డి ఉండవచ్చు.");
  const PACK = [0.25, 0.5, 1];
  const OIL = [0.5, 1, 5];

  const P = (id, cat, en, te, price, sizes, about, use, store, extra = {}) =>
    ({ id, cat, name: b(en, te), price, unit: "kg", sizes, about, use, store, img: id, ...extra });

  window.PRODUCTS = [
    /* Rice, pulses, millets */
    P("rice", "grains", "Desi Vari Rice", "దేశీ వరి బియ్యం", 110, [1, 5, 10, 25],
      b("Rice from traditional (desi) paddy varieties.", "సంప్రదాయ దేశీ వరి రకాల బియ్యం."),
      b("Wash, soak for 30 minutes and cook. It may need a little more water than polished rice.", "కడిగి 30 నిమిషాలు నానబెట్టి వండండి. పాలిష్ బియ్యం కంటే కొంచెం ఎక్కువ నీరు పట్టవచ్చు."), dry, { keywords: "vali vari paddy biyyam" }),
    P("pulses", "grains", "Pulses (Pappulu)", "పప్పులు", 180, [0.5, 1, 5],
      b("Everyday dals for home cooking.", "ఇంటి వంటకు రోజువారీ పప్పులు."),
      b("Wash and soak before cooking.", "వండే ముందు కడిగి నానబెట్టండి."), dry,
      { variants: [b("Toor dal", "కందిపప్పు"), b("Moong dal", "పెసరపప్పు"), b("Urad dal", "మినపప్పు"), b("Chana dal", "శనగపప్పు")] }),
    P("millet-powder", "grains", "Millets Powder", "చిరుధాన్యాల పిండి", 180, PACK,
      b("Flour made from millets.", "చిరుధాన్యాలతో చేసిన పిండి."),
      b("Use for java (porridge), roti or mixed into dosa batter.", "జావ, రొట్టెలు లేదా దోశ పిండిలో కలపడానికి వాడండి."), dry, { keywords: "ragi jowar korra sajja siridhanyalu" }),

    /* Spices and powders */
    P("chilli", "spices", "Dry Mirchi", "ఎండు మిర్చి", 350, PACK,
      b("Whole sun-dried red chillies.", "ఎండలో ఎండబెట్టిన ఎర్ర మిరపకాయలు."),
      b("Use in tempering, chutneys and fresh grinding.", "తాలింపు, పచ్చళ్లు, పొడి కొట్టడానికి వాడండి."), dry, { keywords: "red chilli mirapakayalu" }),
    P("chilli-powder", "spices", "Mirchi Powder", "కారం పొడి", 450, PACK,
      b("Ground red chillies.", "ఎర్ర మిరపకాయల పొడి."),
      b("Use in curries, fries and pickles.", "కూరలు, వేపుళ్లు, పచ్చళ్లలో వాడండి."), dry, { keywords: "karam mirapa" }),
    P("masala", "spices", "Masala Powder", "మసాలా పొడి", 800, [0.1, 0.25, 0.5],
      b("A blend of roasted whole spices.", "వేయించిన సుగంధ ద్రవ్యాల మిశ్రమం."),
      b("Add a small spoon near the end of cooking.", "వంట చివర్లో ఒక చిన్న చెంచా వేయండి."), dry, { keywords: "garam masala" }),
    P("turmeric", "spices", "Turmeric Powder", "పసుపు", 300, PACK,
      b("Powder ground from dried turmeric roots.", "ఎండబెట్టిన పసుపు కొమ్ముల పొడి."),
      b("Use in cooking and in warm milk.", "వంటల్లో మరియు వేడి పాలలో వాడండి."), dry, { keywords: "pasupu haldi" }),
    P("karam-podi", "spices", "Karam Podulu", "కారం పొడులు", 600, [0.25, 0.5, 1],
      b("Andhra-style spice powders to eat with rice, idli and dosa.", "అన్నం, ఇడ్లీ, దోశలోకి ఆంధ్ర కారం పొడులు."),
      b("Mix with hot rice and ghee, or serve with idli and dosa.", "వేడి అన్నంలో నెయ్యితో కలపండి, లేదా ఇడ్లీ, దోశతో తినండి."), dry,
      { variants: [b("Nalla karam", "నల్ల కారం"), b("Kandi podi", "కంది పొడి"), b("Karivepaku podi", "కరివేపాకు పొడి"), b("Idli karam", "ఇడ్లీ కారం")], keywords: "podi gunpowder" }),
    P("moringa", "spices", "Moringa Leaf Powder", "మునగాకు పొడి", 600, [0.1, 0.25, 0.5],
      b("Dried and powdered drumstick (moringa) leaves.", "ఎండబెట్టి పొడి చేసిన మునగ ఆకులు."),
      b("Add a small spoon to dal, buttermilk or roti dough.", "పప్పు, మజ్జిగ లేదా రొట్టె పిండిలో ఒక చిన్న చెంచా కలపండి."), dry, { keywords: "munagaku drumstick" }),
    P("mustard", "spices", "Mustard Seeds (Avalu)", "ఆవాలు", 160, PACK,
      b("Whole mustard seeds.", "ఆవాలు."),
      b("Use for tempering and pickles.", "తాలింపు, పచ్చళ్లకు వాడండి."), dry, { keywords: "avalu" }),
    P("fenugreek", "spices", "Fenugreek (Menthulu)", "మెంతులు", 180, PACK,
      b("Whole fenugreek seeds, slightly bitter.", "మెంతి గింజలు, కొంచెం చేదుగా ఉంటాయి."),
      b("Use in tempering, pickles and dosa batter.", "తాలింపు, పచ్చళ్లు, దోశ పిండిలో వాడండి."), dry, { keywords: "menthulu methi" }),
    P("black-salt", "spices", "Black Salt", "నల్ల ఉప్పు", 120, PACK,
      b("A mineral salt with a strong, distinct smell and taste.", "ప్రత్యేకమైన వాసన, రుచి ఉన్న ఖనిజ లవణం."),
      b("Sprinkle on buttermilk, fruit and chaat.", "మజ్జిగ, పండ్లు, చాట్‌పై చల్లండి."), dry, { keywords: "kala namak nalla uppu" }),

    /* Jaggery */
    P("tati-bellam", "sweet", "Tati Bellam Powder (Palm Jaggery)", "తాటి బెల్లం పొడి", 500, PACK,
      b("Jaggery made from the sap of the palmyra palm.", "తాటి నీరాతో చేసిన బెల్లం."),
      b("Use in coffee, tea, java and sweets in place of sugar.", "కాఫీ, టీ, జావ, స్వీట్లలో చక్కెర బదులు వాడండి."), dry, { keywords: "thati palmyra" }),
    P("eetha-bellam", "sweet", "Eetha Bellam Powder (Date Palm Jaggery)", "ఈత బెల్లం పొడి", 600, PACK,
      b("Jaggery made from the sap of the wild date palm.", "ఈత నీరాతో చేసిన బెల్లం."),
      b("Use in payasam, sweets and hot drinks.", "పాయసం, స్వీట్లు, వేడి పానీయాల్లో వాడండి."), dry, { keywords: "date jaggery" }),
    P("cane-bellam", "sweet", "Sugarcane Bellam", "చెరకు బెల్లం", 110, [0.5, 1, 5],
      b("Jaggery made from sugarcane juice.", "చెరకు రసంతో చేసిన బెల్లం."),
      b("For everyday sweets, pongali and drinks.", "రోజువారీ స్వీట్లు, పొంగలి, పానీయాలకు."), dry, { keywords: "sugar gur" }),
    P("miriyala-bellam", "sweet", "Miriyala Bellam (Pepper Jaggery)", "మిరియాల బెల్లం", 220, PACK,
      b("Jaggery mixed with black pepper.", "మిరియాలు కలిపిన బెల్లం."),
      b("Eat a small piece or add to hot water or tea.", "చిన్న ముక్క తినండి లేదా వేడి నీరు, టీలో కలపండి."), dry),
    P("sonti-bellam", "sweet", "Sonti Bellam (Dry Ginger Jaggery)", "శొంఠి బెల్లం", 220, PACK,
      b("Jaggery mixed with dry ginger.", "శొంఠి కలిపిన బెల్లం."),
      b("Eat a small piece or add to hot water or tea.", "చిన్న ముక్క తినండి లేదా వేడి నీరు, టీలో కలపండి."), dry),

    /* Oils */
    P("groundnut-oil", "oils", "Groundnut Oil", "వేరుశనగ నూనె", 380, OIL,
      b("Oil pressed from groundnuts.", "వేరుశనగ గింజల నూనె."),
      b("For daily cooking and frying.", "రోజువారీ వంట, వేపుళ్లకు."), oilStore, { unit: "L", tip: oilTip, keywords: "peanut palli" }),
    P("sunflower-oil", "oils", "Sunflower Oil", "పొద్దుతిరుగుడు నూనె", 360, OIL,
      b("Oil pressed from sunflower seeds.", "పొద్దుతిరుగుడు గింజల నూనె."),
      b("A light oil for daily cooking.", "రోజువారీ వంటకు తేలికపాటి నూనె."), oilStore, { unit: "L", tip: oilTip }),
    P("safflower-oil", "oils", "Safflower Oil (Kusuma)", "కుసుమ నూనె", 450, OIL,
      b("Oil pressed from safflower (kusuma) seeds.", "కుసుమ గింజల నూనె."),
      b("For cooking and tempering.", "వంట, తాలింపుకు."), oilStore, { unit: "L", tip: oilTip, keywords: "saa flower kusuma" }),
    P("coconut-oil", "oils", "Coconut Oil", "కొబ్బరి నూనె", 650, OIL,
      b("Oil pressed from dried coconut.", "ఎండు కొబ్బరి నూనె."),
      b("For cooking, hair and skin.", "వంటకు, జుట్టుకు, చర్మానికి."), oilStore, { unit: "L", tip: b("It turns solid in cold weather. This is normal.", "చలికాలంలో గడ్డ కడుతుంది. ఇది సహజం.") }),

    /* Honey and ghee */
    P("tribal-honey", "honey", "Tribal Forest Honey", "గిరిజన అడవి తేనె", 900, PACK,
      b("Honey collected from forest hives by tribal gatherers.", "అడవిలోని తేనెపట్టుల నుండి గిరిజనులు సేకరించిన తేనె."),
      b("Take by the spoon or mix in warm (not boiling) water.", "చెంచాతో తీసుకోండి లేదా గోరువెచ్చని నీటిలో కలపండి."), oilStore,
      { tip: b("Colour and taste change with the season and flowers. Do not give honey to babies under 1 year.", "కాలం, పూలను బట్టి రంగు, రుచి మారతాయి. ఏడాది లోపు పిల్లలకు తేనె ఇవ్వకూడదు."), keywords: "thene adavi" }),
    P("bee-honey", "honey", "Bee-Keeping Honey", "తేనెటీగల పెంపకం తేనె", 600, PACK,
      b("Honey from bee boxes kept on farms.", "పొలాల్లో పెంచే తేనెటీగల పెట్టెల నుండి తేనె."),
      b("Use in warm water, milk or on tiffin.", "గోరువెచ్చని నీరు, పాలు లేదా టిఫిన్‌తో వాడండి."), oilStore,
      { tip: b("Do not give honey to babies under 1 year.", "ఏడాది లోపు పిల్లలకు తేనె ఇవ్వకూడదు."), keywords: "thene apiary" }),
    P("ghee", "honey", "Cow Ghee", "ఆవు నెయ్యి", 1800, [0.25, 0.5, 1],
      b("Ghee made from cow's milk.", "ఆవు పాలతో చేసిన నెయ్యి."),
      b("Serve on hot rice and podi, or use for sweets.", "వేడి అన్నం, పొడులపై వేసుకోండి లేదా స్వీట్లకు వాడండి."), oilStore, { unit: "L", keywords: "aavu neyyi a2" }),

    /* Ready mixes */
    P("idli-mix", "ready", "Idli Mix", "ఇడ్లీ మిక్స్", 250, [0.5, 1],
      b("Ready mix for making idli at home.", "ఇంట్లో ఇడ్లీ చేయడానికి రెడీ మిక్స్."),
      b("Mix with water or curd as written on the pack, rest, and steam for 10-12 minutes.", "ప్యాక్‌పై రాసినట్లు నీరు లేదా పెరుగు కలిపి, కాసేపు ఉంచి, 10-12 నిమిషాలు ఆవిరిపై ఉడికించండి."), dry,
      { variants: [b("Ragi", "రాగి"), b("Jowar", "జొన్న"), b("Sajja (pearl millet)", "సజ్జ"), b("Korra (foxtail millet)", "కొర్ర"), b("Samalu (little millet)", "సామలు"), b("Oodalu (barnyard millet)", "ఊదలు"), b("Multi millet", "మల్టీ మిల్లెట్")], keywords: "idly" }),
    P("dosa-mix", "ready", "Dosa Mix", "దోశ మిక్స్", 250, [0.5, 1],
      b("Ready mix for making dosa at home.", "ఇంట్లో దోశ వేయడానికి రెడీ మిక్స్."),
      b("Mix with water as written on the pack, rest, and spread on a hot pan.", "ప్యాక్‌పై రాసినట్లు నీరు కలిపి, కాసేపు ఉంచి, వేడి పెనంపై దోశ వేయండి."), dry,
      { variants: [b("Ragi", "రాగి"), b("Jowar", "జొన్న"), b("Korra (foxtail millet)", "కొర్ర"), b("Sajja (pearl millet)", "సజ్జ"), b("Multi millet", "మల్టీ మిల్లెట్")], keywords: "dosai" })
  ];

  /* {min}, {c} and {phone} are filled from config.js */
  window.FAQ = [
    { q: b("What does this shop sell?", "ఈ దుకాణంలో ఏమి అమ్ముతారు?"), a: b("Organic and natural food products: rice, pulses, millets, spices, jaggery, oils, honey, ghee and ready mixes.", "సేంద్రియ, సహజ ఆహార ఉత్పత్తులు: బియ్యం, పప్పులు, చిరుధాన్యాలు, మసాలాలు, బెల్లం, నూనెలు, తేనె, నెయ్యి, రెడీ మిక్స్‌లు.") },
    { q: b("Do you deliver to home?", "ఇంటికి డెలివరీ చేస్తారా?"), a: b("Yes. Home delivery is for orders of {min} kg or more, and the charge is {c}. Smaller orders can be picked up at the shop.", "అవును. {min} కేజీలు లేదా అంతకంటే ఎక్కువ ఆర్డర్‌కు హోమ్ డెలివరీ, ఛార్జీ {c}. చిన్న ఆర్డర్లు దుకాణంలో తీసుకోవచ్చు.") },
    { q: b("How do I pay?", "డబ్బు ఎలా చెల్లించాలి?"), a: b("Send your order on WhatsApp. We confirm the price and tell you how to pay.", "ఆర్డర్‌ను వాట్సాప్‌లో పంపండి. ధర ధృవీకరించి, ఎలా చెల్లించాలో చెబుతాం.") },
    { q: b("Why does natural food look or taste different?", "సహజ ఉత్పత్తుల రంగు, రుచి ఎందుకు మారుతుంది?"), a: b("Colour, smell and taste change with the season, soil and crop. Small differences between packs are normal.", "కాలం, నేల, పంటను బట్టి రంగు, వాసన, రుచి మారవచ్చు. ప్యాక్‌ల మధ్య చిన్న తేడాలు సహజం.") },
    { q: b("I want to know more about a product.", "ఒక ఉత్పత్తి గురించి ఇంకా తెలుసుకోవాలి."), a: b("Open the product and tap \"Ask about this on WhatsApp\", or call {phone}.", "ఉత్పత్తిని తెరిచి \"దీని గురించి వాట్సాప్‌లో అడగండి\" నొక్కండి, లేదా {phone} కు కాల్ చేయండి.") }
  ];
})();
