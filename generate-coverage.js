const fs = require('fs');
const path = require('path');

const DEFAULT_DATA = [
  {
    kota: 'Kota Bandung',
    kecamatan: 'Arcamanik',
    kelurahan: 'Sukamiskin',
    cluster: 'Cluster Arcamanik Asri',
    lat: -6.9147,
    lng: 107.6742,
    radiusKm: 1.0,
    status: 'COVERED'
  },
  {
    kota: 'Kota Bandung',
    kecamatan: 'Kiaracondong',
    kelurahan: 'Babakansari',
    cluster: 'Cluster Babakansari Indah',
    lat: -6.9251,
    lng: 107.6438,
    radiusKm: 1.0,
    status: 'COVERED'
  }
];

function parseCsvLine(line) {
  const cols = [];
  let val = '';
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      quoted = !quoted;
    } else if (ch === ',' && !quoted) {
      cols.push(val.trim());
      val = '';
    } else {
      val += ch;
    }
  }
  cols.push(val.trim());
  return cols;
}

function loadRowsFromCsv(csvPath) {
  const content = fs.readFileSync(csvPath, 'utf8').trim();
  if (!content) return [];

  const [headerLine, ...lines] = content.split(/\r?\n/);
  const headers = parseCsvLine(headerLine).map((h) => h.toLowerCase());

  return lines
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const values = parseCsvLine(line);
      const row = Object.fromEntries(headers.map((h, i) => [h, values[i] ?? '']));
      return {
        kota: row.kota || '',
        kecamatan: row.kecamatan || '',
        kelurahan: row.kelurahan || '',
        cluster: row.cluster || row.nama || '',
        lat: parseFloat(row.lat),
        lng: parseFloat(row.lng),
        radiusKm: parseFloat(row.radius_km || row.radiuskm || '1') || 1.0,
        status: (row.status || 'COVERED').toUpperCase()
      };
    });
}

function buildCoverage(rows) {
  const areaMap = new Map();
  const points = [];

  for (const r of rows) {
    const kota = (r.kota || '').trim();
    const kecamatan = (r.kecamatan || '').trim();
    const kelurahan = (r.kelurahan || '').trim();
    const cluster = (r.cluster || '').trim();
    const status = (r.status || 'COVERED').toUpperCase();

    if (kota || kecamatan || kelurahan) {
      const key = `${kota}|${kecamatan}|${kelurahan}`;
      if (!areaMap.has(key)) {
        areaMap.set(key, { kota, kecamatan, kelurahan, status });
      }
    }

    const lat = Number(r.lat);
    const lng = Number(r.lng);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      points.push({
        name: cluster || kelurahan || kecamatan || 'Titik Coverage',
        kota,
        kecamatan,
        kelurahan,
        lat,
        lng,
        radiusKm: Number(r.radiusKm) || 1.0,
        status
      });
    }
  }

  return {
    updatedAt: new Date().toISOString(),
    totalAreas: areaMap.size,
    totalPoints: points.length,
    areas: Array.from(areaMap.values()),
    points
  };
}

function main() {
  const csvPath = path.join(__dirname, 'coverage-source.csv');
  const outDir = path.join(__dirname, 'data');
  const outFile = path.join(outDir, 'coverage.json');

  const rows = fs.existsSync(csvPath) ? loadRowsFromCsv(csvPath) : DEFAULT_DATA;
  const result = buildCoverage(rows);

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(result, null, 2), 'utf8');

  console.log(`OK -> ${outFile} (${result.totalAreas} area, ${result.totalPoints} titik)`);
}

main();
