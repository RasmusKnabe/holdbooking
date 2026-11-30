// Testdata til seed-scriptet. Genereret med AI (Claude) og gennemgået manuelt.
// Datoer angives relativt til "nu" (daysFromNow + hour), så holdene altid ligger i fremtiden,
// uanset hvornår seed køres. Det sidste hold ligger bevidst i fortiden (til test af "kan ikke bookes").

export interface WorkshopSeed {
  title: string;
  description: string | null;
  category: string | null;
  daysFromNow: number;
  hour: number;
  durationMin: number;
  capacity: number;
  location: string | null;
}

export const workshopsData: WorkshopSeed[] = [
  // [0] Bliver booket helt fuld af seed-scriptet (test: 409 "fyldt")
  { title: 'Keramik for begyndere', description: 'Lær at dreje din første skål på drejebænk.', category: 'Keramik', daysFromNow: 3, hour: 17, durationMin: 120, capacity: 10, location: 'Værksted 2' },
  // [1] Får capacity - 1 bookinger (test: race condition om den sidste plads)
  { title: 'Surdejsbrød fra bunden', description: 'Fra starter til færdigt brød. Du får en starter med hjem.', category: 'Madlavning', daysFromNow: 4, hour: 18, durationMin: 150, capacity: 10, location: 'Køkkenet' },
  { title: 'Akvarel: landskaber', description: 'Grundteknikker i vådt-i-vådt og lasering.', category: 'Maling', daysFromNow: 5, hour: 10, durationMin: 180, capacity: 12, location: 'Atelieret' },
  { title: 'Yin yoga', description: null, category: 'Yoga', daysFromNow: 6, hour: 19, durationMin: 75, capacity: 20, location: 'Salen' },
  { title: 'Snedkerkursus: skærebræt', description: 'Byg dit eget skærebræt i eg. Alt værktøj stilles til rådighed.', category: 'Træværk', daysFromNow: 7, hour: 9, durationMin: 240, capacity: 8, location: 'Værksted 1' },
  { title: 'Portrætfotografi med naturligt lys', description: 'Medbring dit eget kamera eller din telefon.', category: 'Fotografi', daysFromNow: 8, hour: 13, durationMin: 180, capacity: 12, location: 'Atelieret' },
  { title: 'Strik din første hue', description: 'Rundstrikning for nybegyndere. Garn er inkluderet.', category: 'Strik', daysFromNow: 9, hour: 18, durationMin: 120, capacity: 14, location: 'Mødelokalet' },
  { title: 'Introduktion til Python', description: 'Variabler, løkker og funktioner. Medbring egen computer.', category: 'Programmering', daysFromNow: 10, hour: 17, durationMin: 180, capacity: 16, location: 'Mødelokalet' },
  { title: 'Italiensk pasta i hånden', description: 'Frisk pasta, ravioli og to saucer.', category: 'Madlavning', daysFromNow: 11, hour: 17, durationMin: 180, capacity: 10, location: 'Køkkenet' },
  { title: 'Vinsmagning: Rhône', description: 'Seks vine fra nordlige og sydlige Rhône.', category: 'Vin', daysFromNow: 12, hour: 19, durationMin: 120, capacity: 18, location: 'Salen' },
  { title: 'Raku-brænding', description: 'For øvede. Vi brænder udendørs, så klæd dig efter vejret.', category: 'Keramik', daysFromNow: 14, hour: 10, durationMin: 300, capacity: 6, location: 'Gården' },
  { title: 'Hatha yoga for begyndere', description: 'Rolig introduktion til de grundlæggende stillinger.', category: 'Yoga', daysFromNow: 15, hour: 8, durationMin: 60, capacity: 20, location: 'Salen' },
  { title: 'Sy din egen mulepose', description: 'Lær symaskinen at kende med et enkelt projekt.', category: 'Syning', daysFromNow: 16, hour: 18, durationMin: 120, capacity: 8, location: 'Mødelokalet' },
  { title: 'Oliemaling: stilleben', description: null, category: 'Maling', daysFromNow: 18, hour: 10, durationMin: 240, capacity: 10, location: 'Atelieret' },
  { title: 'Knivslibning', description: 'Slib dine egne køkkenknive på vandsten.', category: 'Madlavning', daysFromNow: 20, hour: 16, durationMin: 90, capacity: 12, location: 'Køkkenet' },
  { title: 'Byg en fuglekasse', description: 'Familieworkshop. Børn fra 7 år i følge med en voksen.', category: 'Træværk', daysFromNow: 22, hour: 10, durationMin: 120, capacity: 12, location: 'Værksted 1' },
  { title: 'Gadefotografi i byen', description: 'Vi mødes ved indgangen og går en tur med kameraet.', category: 'Fotografi', daysFromNow: 24, hour: 14, durationMin: 150, capacity: 10, location: null },
  { title: 'Webudvikling: din første hjemmeside', description: 'HTML og CSS fra bunden.', category: 'Programmering', daysFromNow: 27, hour: 17, durationMin: 180, capacity: 16, location: 'Mødelokalet' },
  { title: 'Sushi-workshop', description: 'Maki, nigiri og den perfekte sushiris.', category: 'Madlavning', daysFromNow: 30, hour: 17, durationMin: 180, capacity: 10, location: 'Køkkenet' },
  { title: 'Vinsmagning: naturvin', description: null, category: 'Vin', daysFromNow: 33, hour: 19, durationMin: 120, capacity: 18, location: 'Salen' },
  { title: 'Kalligrafi', description: 'Brush lettering med pensel og tusch.', category: null, daysFromNow: 36, hour: 13, durationMin: 120, capacity: 12, location: 'Atelieret' },
  { title: 'Keramik: glasering', description: 'Glasér dine egne emner fra tidligere hold.', category: 'Keramik', daysFromNow: 40, hour: 17, durationMin: 120, capacity: 10, location: 'Værksted 2' },
  { title: 'Strik: sokker på strømpepinde', description: 'Hæl og tå uden besvær.', category: 'Strik', daysFromNow: 45, hour: 18, durationMin: 150, capacity: 12, location: 'Mødelokalet' },
  { title: 'Morgenyoga og meditation', description: null, category: 'Yoga', daysFromNow: 50, hour: 7, durationMin: 60, capacity: 20, location: 'Salen' },
  // [sidste] Ligger i fortiden (test: 400 "holdet er startet")
  { title: 'Julepynt i ler', description: 'Afholdt hold, bruges til test.', category: 'Keramik', daysFromNow: -5, hour: 17, durationMin: 120, capacity: 10, location: 'Værksted 2' },
];
