// StreetDrills quiz settings. This is the only file you need to edit.
//
// After any change, open the quiz page with #check on the end of its address
// (for example  https://your-address/#check ). It lists every layer below and
// says whether it loaded, which name field it used, and what is wrong if not.

window.STREETDRILLS = {

  // 1. THE WEB MAP
  // Paste the item ID of the StreetDrills web map between the quotes. It is the
  // long code after "id=" in the address of the map's item page.
  // Left empty, the quiz runs on built-in sample data.
  webMap: "f4a39a5f7c2c44c9957c4aee7287038d",
  portal: "https://www.arcgis.com",

  // 2. LAYERS THE QUIZ NEEDS TO DRAW THE DISTRICT
  // "layer" is the layer's title exactly as it shows in the web map. When a data
  // source moves, change it in the web map and the quiz follows. (You can also
  // paste a full layer address that starts with https:// here instead.)
  // "name" is the field that holds the name. Leave it empty and the quiz works
  // it out. Fill it in only if #check shows it picked the wrong one.
  areas:    { layer: "GPZs",             name: "" },   // must contain the station number, such as SFD-74
  boundary: { layer: "Spring_Fire_ESD_7" },
  stations: { layer: "SFDStations",      name: "Name_of_Facility" },

  // 3. QUIZ TOPICS
  // on: false hides a topic. To add one, copy a line and change it.
  topics: [
    { label: "Highways",      one: "highway",          layer: "Highways",      name: "Comment", on: true },
    { label: "Main roads",    one: "main road",        layer: "Main Roads",    name: "", on: true },
    { label: "Major streets", one: "major street",     layer: "Major_Streets", name: "", on: true },
    { label: "Neighborhoods", one: "neighborhood",     layer: "Neighborhoods", name: "", on: true, color: "#7a3fa0" },
    { label: "Apartments",    one: "apartment complex", layer: "Apartments",   name: "", on: false, color: "#8a3b12" },
    { label: "Senior living", one: "senior living site", layer: "SeniorLiving", name: "", on: false, color: "#7a3fa0" }
  ],

  // 4. NAMES
  // Treat two names as one:   "E Louetta Rd": "Louetta Rd",
  sameAs: {
    "Boudreaux Road": "Boudreaux Rd",
    "Spring Stuebner Rd E": "Spring Stuebner Rd",
    "Northgate Crossing Blvd.": "Northgate Crossing Blvd",
    "Springwoods Village Pkwy.": "Springwoods Village Pkwy",
    "Telge rd": "Telge Rd"
  },
  // Never ask about these:   "Unnamed Rd",
  skip: [
  ],

  // How far past the line "Include nearby" reaches, in miles.
  nearMiles: 1
};
