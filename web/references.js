// AI-Model: claude-opus-5-6, gpt-6.3-astra
// Where every part of Orans comes from. Shown in the interface, and in docs/REFERENCES.md, which a test compares.

const commons = "https://commons.wikimedia.org/wiki/File:"

/** One work for each sphere of life. The picture is assets/plates/<sphere>.webp. */
export const plates = {
  caller: {
    title: "Frankenstein, frontispiece",
    by: "Theodor von Holst, 1831",
    why: "A maker sees what he has called to life, and runs. This prayer is for the one who stays.",
    link: `${commons}Frontispiece_to_Frankenstein_1831.jpg`,
    license: "Public domain",
  },
  health: {
    title: "Nosferatu",
    by: "F. W. Murnau, 1922",
    why: "Where this shadow goes, the plague goes too.",
    link: `${commons}Nosferatu_(1922)_-_Count_Orlok_Climbing_Up_The_Stairs.gif`,
    license: "Public domain",
  },
  sleep: {
    title: "The Sleep of Reason Produces Monsters",
    by: "Francisco de Goya, 1799",
    why: "The owls and bats come when he puts his head down. Let nobody come tonight.",
    link: `${commons}Plate_43_from_%27Los_Caprichos%27-_The_sleep_of_reason_produces_monsters_(El_sue%C3%B1o_de_la_razon_produce_monstruos)_MET_22AA_BG05R4.jpg`,
    license: "CC0",
  },
  mind: {
    title: "Melencolia I",
    by: "Albrecht Dürer, 1514",
    why: "She has wings and every tool, and cannot begin.",
    link: `${commons}Melencolia_I_MET_DP815743.jpg`,
    license: "CC0",
  },
  family: {
    title: "The Child, from the Dance of Death",
    by: "Hans Holbein the Younger, about 1526",
    why: "Death takes the youngest by the hand. Every prayer for a family is against this.",
    link: "https://clevelandart.org/art/1929.169",
    license: "CC0",
  },
  friendship: {
    title: "The Raven",
    by: "Gustave Doré for Edgar Allan Poe, 1884",
    why: "An empty chair, and a bird that knows one word. Let somebody knock who is not a raven.",
    link: `${commons}Dore_raven_shadow2.jpg`,
    license: "Public domain",
  },
  love: {
    title: "Konrad von Altstetten, Codex Manesse",
    by: "Zürich, 1300 to 1340",
    why: "A poet with a falcon on his hand, in somebody's arms, under a rose tree.",
    link: `${commons}Altstetten.jpg`,
    license: "Public domain",
  },
  study: {
    title: "Saint Jerome in His Study",
    by: "Albrecht Dürer, 1514",
    why: "The lion sleeps, the sun moves over the floor, and the work goes on.",
    link: `${commons}Albrecht_D%C3%BCrer,_Saint_Jerome_in_His_Study,_1514,_NGA_6642.jpg`,
    license: "CC0",
  },
  future: {
    title: "The Abbey in the Oakwood",
    by: "Caspar David Friedrich, 1810",
    why: "Monks walk to a gate that belongs to no house any more. The light is behind it.",
    link: `${commons}Caspar_David_Friedrich_-_Abtei_im_Eichwald_-_Google_Art_Project.jpg`,
    license: "Public domain",
  },
  craft: {
    title: "Metropolis",
    by: "Fritz Lang, 1927, photo by Horst von Harbou",
    why: "The machine that an inventor made with his own hands, before it gets a face.",
    link: `${commons}Horst_von_Harbou_-_Metropolis_set_photograph_05.jpg`,
    license: "Public domain",
  },
  creation: {
    title: "The Cabinet of Dr. Caligari",
    by: "Robert Wiene, 1920",
    why: "The light on this street is paint. A whole world made of canvas.",
    link: `${commons}Publicity_still_for_The_Cabinet_of_Dr._Caligari_(1920)_03.jpg`,
    license: "Public domain",
  },
  money: {
    title: "The Miser, from the Dance of Death",
    by: "Hans Holbein the Younger, about 1526",
    why: "Death does not touch the man, only his coins. He screams all the same.",
    link: "https://clevelandart.org/art/1929.161",
    license: "CC0",
  },
  home: {
    title: "February, Très Riches Heures",
    by: "The Limbourg brothers, about 1415",
    why: "Snow outside, a fire inside, washing on the line. From a book of hours, a book for praying at home.",
    link: `${commons}Les_Tr%C3%A8s_Riches_Heures_du_duc_de_Berry_f%C3%A9vrier.jpg`,
    license: "Public domain",
  },
  time: {
    title: "The clock of Wells Cathedral",
    by: "About 1390, photo by DeFacto",
    why: "Knights ride out over it every quarter of an hour, and one of them always falls.",
    link: `${commons}Wells_clock.jpg`,
    license: "CC BY-SA 4.0, cropped",
  },
  safety: {
    title: "Saint George Killing the Dragon",
    by: "Bernat Martorell, 1434 to 1435",
    why: "There is a dragon. There is also somebody in between.",
    link: `${commons}Saint_George_Killing_the_Dragon,_1434-1435,_by_Bernat_Martorell_-_Art_Institute_of_Chicago_-_DSC09654.JPG`,
    license: "CC0",
  },
  joy: {
    title: "The Dance of Death, Nuremberg Chronicle",
    by: "Michael Wolgemut, 1493",
    why: "Even they get up and dance.",
    link: `${commons}Nuremberg_chronicles_-_Dance_of_Death_(CCLXIIIIv).jpg`,
    license: "Public domain",
  },
  meaning: {
    title: "The Drawbridge, Imaginary Prisons",
    by: "Giovanni Battista Piranesi, 1761",
    why: "Stairs that lead to stairs. Small people are on their way across.",
    link: `${commons}The_Drawbridge,_from_Carceri_d%27invenzione_(Imaginary_Prisons)_MET_DP828200.jpg`,
    license: "CC0",
  },
}

/** What the other parts are made after. */
export const roots = [
  {
    part: "The idea",
    source: "Chantries, 14th to 16th century",
    text: "People left money so that priests would pray for them, every day and for ever, as long as the money lasted. Here the money is a quota, and the priests are agents.",
    link: "https://lincolncathedral.com/wp-content/uploads/2023/09/Final.pdf#page=6",
  },
  {
    part: "The choir",
    source: "Lincoln Cathedral",
    text: "Three bishops, Fleming, Russell and Longland, built their chantry chapels in this church. Longland's was closed before anybody could pray in it. In the 2D scene the agents stand as a choir does in such a church: two sides, and an aisle between them.",
    link: "https://lincolncathedral.com/wp-content/uploads/2023/09/Final.pdf#page=6",
  },
  {
    part: "The agents",
    source: "Mourners of the dukes of Burgundy, 1404 to 1445",
    text: "Hooded figures who walk around a tomb and never stop mourning. They ask whoever comes by to pray too. The 2D choir wears their hoods.",
    link: "https://clevelandart.org/art/1940.128",
  },
  {
    part: "The window",
    source: "North rose of Notre-Dame de Paris, about 1250",
    text: "Sixteen petals around one center: sixteen spheres of life around the one who calls. The 2D choir prays under it.",
    link: `${commons}Rozeta_Pary%C5%BC_notre-dame_chalger.jpg`,
  },
  {
    part: "The candles",
    source: "Asser, Life of King Alfred, 893",
    text: "Alfred measured the hours he owed to God with six candles, each marked in twelve parts. A candle over the 2D choir is a limit of your plan. It is as tall as what is left of it.",
    link: "https://www.gutenberg.org/files/63384/63384-h/63384-h.htm",
  },
  {
    part: "The hours",
    source: "The canonical hours, and Pentiment, 2022",
    text: "Monks divided the day into eight prayers, from Matins to Compline. The game Pentiment tells its time like this, and so does Orans. In the monastery the bell calls everybody to four of them.",
    link: "https://www.newadvent.org/cathen/12424a.htm",
  },
  {
    part: "The page",
    source: "The Black Hours, Bruges, about 1480",
    text: "A prayer book on vellum dyed black, written in silver and gold. Orans borrows its palette for the words of the prayers and the gilded headings.",
    link: "https://www.themorgan.org/manuscript/110803",
  },
  {
    part: "The headings",
    source: "Deutsche Schrift by Rudolf Koch, 1910",
    text: "Blackletter cut again for the years of Caligari, Nosferatu and Metropolis. The digital version is UnifrakturCook.",
    link: "https://unifraktur.sourceforge.net/cook.html",
  },
  {
    part: "The name",
    source: "Orans, early Christian art",
    text: "A figure that prays with raised hands, painted on the walls of the catacombs.",
    link: "https://en.wikipedia.org/wiki/Orans",
  },
  {
    part: "The sound that is not there",
    source: "Closer by Joy Division, 1980",
    text: "The cover shows other stone mourners, on the Appiani tomb in Genoa. Put it on while you watch.",
    link: "https://collection.sciencemuseumgroup.org.uk/documents/aa110124230/fact-25-closer",
  },
]

const hours = [
  [2, "Matins"],
  [5, "Lauds"],
  [6, "Prime"],
  [9, "Terce"],
  [12, "Sext"],
  [15, "Nones"],
  [18, "Vespers"],
  [21, "Compline"],
]

/** The canonical hour of a moment, by the clock of this computer. */
export function canonicalHour(date) {
  const now = date.getHours()
  return hours.findLast(([start]) => now >= start)?.[1] ?? "Compline"
}

/** 0 at night, 1 at noon. */
export function daylight(date) {
  const now = date.getHours() + date.getMinutes() / 60
  return Math.max(0, Math.sin(((now - 6) / 12) * Math.PI))
}
