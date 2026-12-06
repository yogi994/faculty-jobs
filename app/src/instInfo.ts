// Extra facts for the institution panel: the pay scale that applies and how
// far the place is from Gurgaon (where she wants to live).
import type { Job } from './config';

// Approximate city centres. Longer names first so "Greater Noida" beats "Noida".
const PLACES: [RegExp, string, number, number][] = [
  [/gurugram|gurgaon|manesar|sohna/i, 'Gurugram', 28.4595, 77.0266],
  [/greater noida/i, 'Greater Noida', 28.4744, 77.504],
  [/noida/i, 'Noida', 28.5355, 77.391],
  [/ghaziabad/i, 'Ghaziabad', 28.6692, 77.4538],
  [/faridabad/i, 'Faridabad', 28.4089, 77.3178],
  [/dwarka/i, 'Dwarka, Delhi', 28.5921, 77.046],
  [/rohini|pitampura/i, 'North-West Delhi', 28.7495, 77.0565],
  [/new delhi|delhi|\bdu\b|jnu|jamia/i, 'Delhi', 28.6139, 77.209],
  [/sonipat|sonepat|kundli|rai\b/i, 'Sonipat', 28.9931, 77.0151],
  [/jhajjar|bahadurgarh/i, 'Jhajjar', 28.6063, 76.6565],
  [/rohtak/i, 'Rohtak', 28.8955, 76.6066],
  [/rewari/i, 'Rewari', 28.199, 76.619],
  [/palwal/i, 'Palwal', 28.1487, 77.332],
  [/bhiwadi/i, 'Bhiwadi', 28.21, 76.86],
  [/neemrana/i, 'Neemrana', 27.987, 76.386],
  [/mahendragarh|narnaul/i, 'Mahendragarh', 28.2734, 76.15],
  [/bhiwani/i, 'Bhiwani', 28.793, 76.139],
  [/panipat/i, 'Panipat', 29.3909, 76.9635],
  [/karnal/i, 'Karnal', 29.6857, 76.9905],
  [/kurukshetra/i, 'Kurukshetra', 29.9695, 76.8783],
  [/ambala/i, 'Ambala', 30.3782, 76.7767],
  [/hisar|hissar/i, 'Hisar', 29.1492, 75.7217],
  [/sirsa/i, 'Sirsa', 29.5349, 75.0289],
  [/jind/i, 'Jind', 29.3159, 76.3159],
  [/kaithal/i, 'Kaithal', 29.8015, 76.3998],
  [/yamuna ?nagar|jagadhri/i, 'Yamunanagar', 30.129, 77.2674],
  [/meerut/i, 'Meerut', 28.9845, 77.7064],
  [/hapur/i, 'Hapur', 28.7306, 77.7759],
  [/mathura|vrindavan/i, 'Mathura', 27.4924, 77.6737],
  [/alwar/i, 'Alwar', 27.553, 76.6346],
  [/jaipur/i, 'Jaipur', 26.9124, 75.7873],
  [/banasthali|tonk/i, 'Tonk', 26.4, 75.88],
  [/ajmer|kishangarh/i, 'Ajmer', 26.4499, 74.6399],
  [/sikar/i, 'Sikar', 27.6094, 75.1399],
  [/jhunjhunu|pilani/i, 'Jhunjhunu', 28.1289, 75.3995],
  [/kota\b/i, 'Kota', 25.2138, 75.8648],
  [/jodhpur/i, 'Jodhpur', 26.2389, 73.0243],
  [/udaipur/i, 'Udaipur', 24.5854, 73.7125],
  [/bikaner/i, 'Bikaner', 28.0229, 73.3119],
  [/chandigarh|mohali|panchkula/i, 'Chandigarh', 30.7333, 76.7794],
];
const BASE = { lat: 28.4595, lon: 77.0266 };

function km(lat: number, lon: number) {
  const R = 6371;
  const r = (x: number) => (x * Math.PI) / 180;
  const a = Math.sin(r(lat - BASE.lat) / 2) ** 2 + Math.cos(r(BASE.lat)) * Math.cos(r(lat)) * Math.sin(r(lon - BASE.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function travelFromGurgaon(job: Partial<Job>): string | null {
  const text = [job.location, job.institution?.name, job.org, job.title].filter(Boolean).join(' · ');
  // The region tag is enough for Delhi ("SRCC", "LSR" name no city).
  const hit = PLACES.find(([rx]) => rx.test(text)) ?? (job.region === 'Delhi' ? PLACES.find(([, p]) => p === 'Delhi') : undefined);
  if (!hit) return null;
  const [, place, lat, lon] = hit;
  if (place === 'Gurugram') return 'In Gurugram';
  const road = km(lat, lon) * 1.2; // roads are longer than a straight line
  // City traffic for the first 50 km, expressways and highways beyond.
  const hours = road < 50 ? road / 30 : 50 / 30 + (road - 50) / 65;
  const t = hours < 1 ? `${Math.round((hours * 60) / 5) * 5} min` : `${hours.toFixed(1).replace(/\.0$/, '')} h`;
  return `${place}: about ${Math.round(road / 5) * 5} km by road from Gurugram, roughly ${t} drive (estimate)${road > 250 ? ' · would mean relocating' : road > 80 ? ' · long daily commute' : ''}`;
}

export function payNote(job: Partial<Job>): string {
  const t = job.institution?.type;
  if (t === 'Government') {
    return 'Government pay: UGC 7th CPC Academic Level 10 (entry basic ₹57,700) plus DA and HRA. Ask whether the post is regular or contractual.';
  }
  if (t === 'Private') return 'Private institution: pay is set by the institution. Ask for the monthly gross in the interview and compare with Banasthali.';
  return 'Pay not known: check whether it follows the UGC 7th CPC scale (Level 10) or a fixed salary.';
}
