/**
 * FICTIONAL demo people. Any resemblance to real students is unintended.
 * They are not the occupants of any sourced listing.
 *
 * `prefs` is a 7-character code in DIMENSION_KEYS order:
 *   cleanliness, quietHours, social, guests, smoking, studyAtHome, sharedMeals
 * digit = option index, "f" = flexible, "-" = not answered.
 */
export interface SeedPerson {
  key: string;
  firstName: string;
  lastName: string;
  university: string;
  homeUniversity?: string;
  subject: string;
  studyLevel: "bachelor" | "master" | "phd" | "exchange_semester";
  studentStatus: "regular" | "exchange_incoming" | "outgoing";
  intro: string;
  interests: string[];
  languages: string[];
  prefs: string;
  budgetMaxChf?: number;
  arrivalDate?: string;
  departureDate?: string;
}

const HSG = "University of St.Gallen (HSG)";

export const PEOPLE: SeedPerson[] = [
  // ── Demo personas ──────────────────────────────────────────────────────
  {
    key: "sofia",
    firstName: "Sofia",
    lastName: "Marín",
    university: HSG,
    homeUniversity: "Universidad Carlos III de Madrid",
    subject: "Strategy and International Management",
    studyLevel: "exchange_semester",
    studentStatus: "exchange_incoming",
    intro:
      "Exchange semester at HSG from February. I like a calm flat during the week and a long dinner on Sundays. Looking forward to learning some German, slowly.",
    interests: ["Cooking", "Running", "Photography", "Languages"],
    languages: ["Spanish", "English", "French"],
    prefs: "2221012",
    budgetMaxChf: 750,
    arrivalDate: "2027-02-01",
    departureDate: "2027-07-31",
  },
  {
    key: "lea",
    firstName: "Lea",
    lastName: "Meier",
    university: HSG,
    subject: "Business Innovation",
    studyLevel: "master",
    studentStatus: "regular",
    intro:
      "Main tenant here since 2024. Weekends usually mean the Alpstein, weekdays mean the library. I keep the flat organised so nobody has to think about it.",
    interests: ["Hiking", "Skiing", "Board games", "Coffee"],
    languages: ["German", "English"],
    prefs: "2222023",
  },
  {
    key: "noah",
    firstName: "Noah",
    lastName: "Frei",
    university: HSG,
    subject: "Economics",
    studyLevel: "bachelor",
    studentStatus: "outgoing",
    intro:
      "I'm on exchange in Singapore from February to July and need someone lovely in my room while I'm away. My flatmates stay, so you'll have company.",
    interests: ["Tennis", "Jazz", "Start-ups"],
    languages: ["German", "English", "Italian"],
    prefs: "1f21011",
  },
  // ── Fictional residents and applicants ─────────────────────────────────
  { key: "marco", firstName: "Marco", lastName: "Bianchi", university: HSG, subject: "Banking and Finance", studyLevel: "master", studentStatus: "regular", intro: "Five-a-side on Tuesdays, early lectures most days. Happy to cook pasta for whoever is around.", interests: ["Football", "Cooking", "Cycling"], languages: ["Italian", "German", "English"], prefs: "2321022" },
  { key: "aiko", firstName: "Aiko", lastName: "Tanaka", university: HSG, homeUniversity: "Keio University", subject: "International Affairs", studyLevel: "exchange_semester", studentStatus: "exchange_incoming", intro: "Exchange student until July. I'm trying every bakery in the old town and keeping a ranking.", interests: ["Baking", "Photography", "Choir"], languages: ["Japanese", "English"], prefs: "3221f13" },
  { key: "clara", firstName: "Clara", lastName: "Huber", university: HSG, subject: "Law", studyLevel: "bachelor", studentStatus: "regular", intro: "Law student, mostly found with a highlighter. I like a quiet flat on weekdays and pancakes on Saturdays.", interests: ["Reading", "Yoga", "Baking"], languages: ["German", "English"], prefs: "3312032" },
  { key: "yusuf", firstName: "Yusuf", lastName: "Demir", university: HSG, subject: "Computer Science", studyLevel: "bachelor", studentStatus: "regular", intro: "I build small apps and break them again. Up late, but with headphones.", interests: ["Gaming", "Bouldering", "Start-ups"], languages: ["German", "Turkish", "English"], prefs: "1012012" },
  { key: "elena", firstName: "Elena", lastName: "Rossi", university: HSG, subject: "Marketing Management", studyLevel: "master", studentStatus: "regular", intro: "I look after the flat's plants and the shared calendar. Big fan of Sunday markets.", interests: ["Gardening", "Film", "Cooking"], languages: ["Italian", "German", "English"], prefs: "2222013" },
  { key: "tim", firstName: "Tim", lastName: "Baumann", university: HSG, subject: "Business Administration", studyLevel: "bachelor", studentStatus: "regular", intro: "Second year, handball and too much coffee. Friendly, but I keep my own rhythm.", interests: ["Handball", "Coffee", "Podcasts"], languages: ["German", "English"], prefs: "11f2001" },
  { key: "priya", firstName: "Priya", lastName: "Raman", university: HSG, subject: "Quantitative Economics and Finance", studyLevel: "master", studentStatus: "regular", intro: "Problem sets by day, salsa class on Thursdays. I appreciate a kitchen that's clean by the evening.", interests: ["Dancing", "Chess", "Cooking"], languages: ["English", "Tamil", "German"], prefs: "3221032" },
  { key: "luca", firstName: "Luca", lastName: "Steiner", university: HSG, subject: "Accounting and Finance", studyLevel: "master", studentStatus: "regular", intro: "Commute to an internship two days a week, so I'm a morning person by necessity.", interests: ["Running", "Cycling", "Podcasts"], languages: ["German", "English"], prefs: "2311011" },
  { key: "hannah", firstName: "Hannah", lastName: "Vogel", university: HSG, subject: "International Affairs", studyLevel: "bachelor", studentStatus: "regular", intro: "Debating club, too many tabs open, always up for a walk around the Drei Weieren.", interests: ["Debating", "Swimming", "Theatre"], languages: ["German", "English", "Spanish"], prefs: "f22f022" },
  { key: "selina", firstName: "Selina", lastName: "Graf", university: HSG, subject: "Law and Economics", studyLevel: "master", studentStatus: "regular", intro: "I run the flat's cleaning rota with a light touch. Choir on Wednesdays.", interests: ["Choir", "Hiking", "Board games"], languages: ["German", "English", "French"], prefs: "3332023" },
  { key: "ben", firstName: "Ben", lastName: "Fischer", university: HSG, subject: "Economics", studyLevel: "bachelor", studentStatus: "regular", intro: "Saxophone player — I practise at the music rooms, not at home, promise.", interests: ["Jazz", "Football", "Cooking"], languages: ["German", "English"], prefs: "1121112" },
  { key: "mei", firstName: "Mei", lastName: "Lin", university: HSG, homeUniversity: "National University of Singapore", subject: "Business Administration", studyLevel: "exchange_semester", studentStatus: "exchange_incoming", intro: "Here for one semester and determined to ski at least once. Teach me Swiss card games?", interests: ["Skiing", "Board games", "Photography"], languages: ["English", "Mandarin"], prefs: "2223f13" },
  { key: "david", firstName: "David", lastName: "Schmid", university: HSG, subject: "Business Administration", studyLevel: "master", studentStatus: "regular", intro: "Working student at a fintech. Quiet most evenings, social at the weekend.", interests: ["Tennis", "Start-ups", "Film"], languages: ["German", "English"], prefs: "2-1--2-" },
  { key: "julia", firstName: "Julia", lastName: "Wagner", university: HSG, subject: "Management, Organisation and Culture", studyLevel: "master", studentStatus: "regular", intro: "Writing my thesis at the kitchen table, so I'm the one who notices when the coffee runs out.", interests: ["Reading", "Yoga", "Coffee"], languages: ["German", "English"], prefs: "2321032" },
  { key: "nora", firstName: "Nora", lastName: "Keller", university: HSG, subject: "Economics", studyLevel: "bachelor", studentStatus: "regular", intro: "First-generation student, part-time barista, full-time optimist.", interests: ["Coffee", "Volunteering", "Running"], languages: ["German", "English", "Albanian"], prefs: "2212012" },
  { key: "felix", firstName: "Felix", lastName: "Brunner", university: HSG, subject: "Computer Science", studyLevel: "master", studentStatus: "regular", intro: "Mostly at home working on side projects. Respectful of quiet hours, terrible at small talk before 10:00.", interests: ["Gaming", "Cycling", "Chess"], languages: ["German", "English"], prefs: "2203030" },
  { key: "laura", firstName: "Laura", lastName: "Kälin", university: HSG, subject: "International Affairs", studyLevel: "master", studentStatus: "regular", intro: "I organise a flat brunch about once a month and pretend it's spontaneous.", interests: ["Cooking", "Hiking", "Languages"], languages: ["German", "English", "Portuguese"], prefs: "2222013" },
  { key: "sara", firstName: "Sara", lastName: "Haddad", university: HSG, subject: "Banking and Finance", studyLevel: "master", studentStatus: "regular", intro: "Rowing in the mornings, so I'm out of the bathroom by 06:30.", interests: ["Rowing", "Reading", "Baking"], languages: ["English", "Arabic", "German"], prefs: "3301022" },
  { key: "matteo", firstName: "Matteo", lastName: "Conti", university: HSG, subject: "Strategy and International Management", studyLevel: "master", studentStatus: "regular", intro: "I travel a lot for case competitions; when I'm home I'm cooking for everyone.", interests: ["Cooking", "Sailing", "Football"], languages: ["Italian", "English", "German"], prefs: "1132113" },
  { key: "lina", firstName: "Lina", lastName: "Berger", university: HSG, subject: "Law", studyLevel: "bachelor", studentStatus: "regular", intro: "I like a lived-in flat with people around — just not during exam weeks.", interests: ["Theatre", "Swimming", "Film"], languages: ["German", "English"], prefs: "f2f2f2f" },
  { key: "simon", firstName: "Simon", lastName: "Ammann", university: HSG, subject: "Business Innovation", studyLevel: "master", studentStatus: "regular", intro: "I just took over the lease and I'm filling the flat with people who'd like a shared dinner now and then.", interests: ["Cooking", "Skiing", "Board games"], languages: ["German", "English"], prefs: "2222023" },
  { key: "anja", firstName: "Anja", lastName: "Lehmann", university: HSG, subject: "Accounting and Finance", studyLevel: "bachelor", studentStatus: "regular", intro: "Tidy, calm, and slightly obsessed with my sourdough starter.", interests: ["Baking", "Yoga", "Reading"], languages: ["German", "English"], prefs: "3311021" },
  { key: "kofi", firstName: "Kofi", lastName: "Mensah", university: HSG, subject: "Economics", studyLevel: "phd", studentStatus: "regular", intro: "PhD researcher on development finance. I cook big pots of stew and share generously.", interests: ["Cooking", "Football", "Jazz"], languages: ["English", "German", "Twi"], prefs: "2212023" },
  { key: "moritz", firstName: "Moritz", lastName: "Zürcher", university: HSG, subject: "Law", studyLevel: "master", studentStatus: "outgoing", intro: "I'm interning in Geneva in spring, so my room is free for a semester.", interests: ["Cycling", "Wine", "Hiking"], languages: ["German", "French", "English"], prefs: "2221012" },
  { key: "chiara", firstName: "Chiara", lastName: "Ferrari", university: HSG, subject: "Marketing Management", studyLevel: "master", studentStatus: "regular", intro: "Film nights on Fridays, open invitation.", interests: ["Film", "Photography", "Yoga"], languages: ["Italian", "German", "English"], prefs: "2132112" },
  { key: "pia", firstName: "Pia", lastName: "Hofmann", university: HSG, subject: "Business Administration", studyLevel: "bachelor", studentStatus: "regular", intro: "Main tenant, organised but relaxed. We share basics and a big Sunday lunch.", interests: ["Hiking", "Cooking", "Volunteering"], languages: ["German", "English"], prefs: "2222013" },
  { key: "elias", firstName: "Elias", lastName: "Wyss", university: HSG, subject: "Computer Science", studyLevel: "bachelor", studentStatus: "regular", intro: "I play bass in a student band (rehearsals are elsewhere).", interests: ["Music", "Bouldering", "Gaming"], languages: ["German", "English"], prefs: "1031111" },
  { key: "jana", firstName: "Jana", lastName: "Novak", university: HSG, homeUniversity: "Charles University", subject: "Economics", studyLevel: "exchange_semester", studentStatus: "exchange_incoming", intro: "Exchange student who came for one semester and extended. I know where all the good hikes start.", interests: ["Hiking", "Photography", "Languages"], languages: ["Czech", "English", "German"], prefs: "2221012" },
  { key: "valentin", firstName: "Valentin", lastName: "Roth", university: HSG, subject: "Banking and Finance", studyLevel: "master", studentStatus: "regular", intro: "Main tenant of a five-person flat on Rosenberg. We like it lively, and the view helps.", interests: ["Skiing", "Football", "Board games"], languages: ["German", "English"], prefs: "1132112" },
  { key: "amira", firstName: "Amira", lastName: "Saleh", university: HSG, subject: "International Affairs", studyLevel: "master", studentStatus: "regular", intro: "Model UN, long phone calls with home, very good hummus.", interests: ["Debating", "Cooking", "Languages"], languages: ["English", "Arabic", "French"], prefs: "2222013" },
  { key: "tobias", firstName: "Tobias", lastName: "Meyer", university: HSG, subject: "Business Administration", studyLevel: "bachelor", studentStatus: "regular", intro: "Cycling to campus up the hill every day is my whole personality.", interests: ["Cycling", "Running", "Podcasts"], languages: ["German", "English"], prefs: "2-2-0--" },
  { key: "ines", firstName: "Inès", lastName: "Dubois", university: HSG, homeUniversity: "HEC Montréal", subject: "Business Administration", studyLevel: "exchange_semester", studentStatus: "exchange_incoming", intro: "From Montréal, so the winter doesn't scare me. Always up for a fondue night.", interests: ["Skiing", "Cooking", "Theatre"], languages: ["French", "English"], prefs: "f1f3f1f" },
  { key: "lara", firstName: "Lara", lastName: "Egli", university: HSG, subject: "Quantitative Economics and Finance", studyLevel: "master", studentStatus: "regular", intro: "Our flat is small and friendly. We each do our thing and have tea in the evening.", interests: ["Tea", "Reading", "Running"], languages: ["German", "English"], prefs: "2311021" },
  { key: "nils", firstName: "Nils", lastName: "Gerber", university: HSG, subject: "Law and Economics", studyLevel: "bachelor", studentStatus: "regular", intro: "Volunteer firefighter, so occasionally I disappear at odd hours.", interests: ["Volunteering", "Hiking", "Board games"], languages: ["German", "English"], prefs: "2211022" },
  { key: "fabian", firstName: "Fabian", lastName: "Koch", university: HSG, subject: "Strategy and International Management", studyLevel: "master", studentStatus: "regular", intro: "Main tenant of a maisonette with a big kitchen we actually use.", interests: ["Cooking", "Sailing", "Wine"], languages: ["German", "English"], prefs: "2232123" },
  { key: "yara", firstName: "Yara", lastName: "Costa", university: HSG, homeUniversity: "University of São Paulo", subject: "International Affairs", studyLevel: "exchange_semester", studentStatus: "exchange_incoming", intro: "My first winter with snow! Happy to share music and recipes.", interests: ["Dancing", "Cooking", "Music"], languages: ["Portuguese", "English", "Spanish"], prefs: "1132113" },
  { key: "leon", firstName: "Leon", lastName: "Schneider", university: HSG, subject: "Computer Science", studyLevel: "master", studentStatus: "regular", intro: "Remote research assistant, so I'm home a lot and value a calm daytime.", interests: ["Chess", "Cycling", "Coffee"], languages: ["German", "English"], prefs: "2302031" },
  { key: "jonas", firstName: "Jonas", lastName: "Keller", university: HSG, subject: "Business Administration", studyLevel: "bachelor", studentStatus: "regular", intro: "Moving out of my parents' place in Wil for my second year. Easy-going and tidy.", interests: ["Football", "Hiking", "Board games"], languages: ["German", "English"], prefs: "2221022", budgetMaxChf: 720, arrivalDate: "2027-02-01", departureDate: "2027-07-31" },
  { key: "emma", firstName: "Emma", lastName: "Larsen", university: HSG, homeUniversity: "Copenhagen Business School", subject: "Strategy and International Management", studyLevel: "exchange_semester", studentStatus: "exchange_incoming", intro: "Danish exchange student who will absolutely bring cinnamon buns to the first flat meeting.", interests: ["Baking", "Cycling", "Design"], languages: ["Danish", "English", "German"], prefs: "22-2-1-", budgetMaxChf: 800, arrivalDate: "2027-02-01", departureDate: "2027-07-31" },
];
