/* SHOP SETTINGS - edit this file to change contact, delivery and licence details. */
window.SHOP = {
  name: "Sabari's Karthikeyan Naturals",
  owner: "P. Sabarinath",

  // WhatsApp number that receives orders: country code + number, digits only.
  whatsapp: "916301553890",
  phoneDisplay: "63015 53890",

  address: {
    en: "A. Konduru Village, A. Konduru, NTR District, Andhra Pradesh - 521226",
    te: "ఎ. కొండూరు గ్రామం, ఎ. కొండూరు, ఎన్టీఆర్ జిల్లా, ఆంధ్రప్రదేశ్ - 521226"
  },

  // "Get directions" opens this link.
  mapsLink: "https://maps.app.goo.gl/r4wvYpDUZjRvWpkf7?g_st=aw",
  // What the embedded map searches for. For an exact pin, put "latitude,longitude" here.
  mapsQuery: "A. Konduru, NTR District, Andhra Pradesh 521226",

  delivery: {
    homeMinKg: 25,   // minimum order weight for home delivery (1 litre counts as 1 kg)
    charge: 350      // home delivery (courier parcel) charges in rupees
  },

  fssai: {
    // Put the 14-digit registration number here once the certificate is issued.
    // While it is empty, the site shows only the application reference.
    registrationNo: "",
    referenceNo: "30260925127325787",
    appliedOn: "25-09-2026",
    registeredName: "SABARIS KARTHIKEYAN NATURALS",
    verifyUrl: "https://foscos.fssai.gov.in"
  }
};
