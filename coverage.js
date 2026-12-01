const RADIUS_MAKSIMAL_METER = 1000;
const MAX_TITIK_TERDEKAT = 5;
let wilayahTree = {};
let coveredSet = new Set();
let titikKoordinat = [];

window.addEventListener('DOMContentLoaded', async () => {
  try {
    const res = await fetch('/data/coverage.json');
    const db = await res.json();

    wilayahTree = db.tree || {};
    coveredSet = new Set((db.covered || []).map(item => item.join('|')));
    titikKoordinat = db.points || [];

    const kabSelect = document.getElementById('kab');
    kabSelect.innerHTML = '<option value="">-- Pilih Kota / Kabupaten --</option>';
    Object.keys(wilayahTree).sort().forEach(kab => {
      const opt = document.createElement('option');
      opt.value = kab;
      opt.textContent = kab;
      kabSelect.appendChild(opt);
    });
  } catch (err) {
    document.getElementById('kab').innerHTML = '<option value="">Gagal memuat data wilayah</option>';
  }
});

function isWilayahTercover(kab, kec, kel) {
  if (!kab || !kec || !kel) return false;
  const key = `${kab.trim().toLowerCase()}|${kec.trim().toLowerCase()}|${kel.trim().toLowerCase()}`;
  return coveredSet.has(key);
}

function isKecamatanTercover(kab, kec) {
  if (!kab || !kec || !wilayahTree[kab] || !wilayahTree[kab][kec]) return false;
  return wilayahTree[kab][kec].some(kel => isWilayahTercover(kab, kec, kel));
}

function onKabChange() {
  const kab = document.getElementById('kab').value;
  const kecSelect = document.getElementById('kecamatan');
  const kelSelect = document.getElementById('kelurahan');

  kecSelect.innerHTML = '<option value="">-- Pilih Kecamatan --</option>';
  kelSelect.innerHTML = '<option value="">-- Pilih Kelurahan --</option>';
  kelSelect.disabled = true;

  if (kab && wilayahTree[kab]) {
    kecSelect.disabled = false;
    Object.keys(wilayahTree[kab]).sort().forEach(kec => {
      const opt = document.createElement('option');
      opt.value = kec;
      const statusKec = isKecamatanTercover(kab, kec) ? 'Tercover' : 'Tidak Tercover';
      opt.textContent = `${kec} (${statusKec})`;
      kecSelect.appendChild(opt);
    });
  } else {
    kecSelect.disabled = true;
  }
}

function onKecChange() {
  const kab = document.getElementById('kab').value;
  const kec = document.getElementById('kecamatan').value;
  const kelSelect = document.getElementById('kelurahan');

  kelSelect.innerHTML = '<option value="">-- Pilih Kelurahan --</option>';

  if (kab && kec && wilayahTree[kab] && wilayahTree[kab][kec]) {
    kelSelect.disabled = false;
    wilayahTree[kab][kec].slice().sort().forEach(kel => {
      const opt = document.createElement('option');
      opt.value = kel;
      const statusKel = isWilayahTercover(kab, kec, kel) ? 'Tercover' : 'Tidak Tercover';
      opt.textContent = `${kel} (${statusKel})`;
      kelSelect.appendChild(opt);
    });
  } else {
    kelSelect.disabled = true;
  }
}

function ambilGPS() {
  const inputLok = document.getElementById('lokasi');
  if (!navigator.geolocation) {
    alert('Browser Anda tidak mendukung deteksi GPS.');
    return;
  }
  inputLok.value = 'Mendeteksi koordinat GPS...';
  navigator.geolocation.getCurrentPosition(
    pos => {
      inputLok.value = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
    },
    () => {
      inputLok.value = '';
      alert('Gagal mengambil GPS. Pastikan izin lokasi aktif atau tempel koordinat secara manual.');
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

function ekstrakKoordinat(input) {
  const direct = input.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (direct) {
    return { lat: parseFloat(direct[1]), lng: parseFloat(direct[2]) };
  }
  const exactPin = input.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (exactPin) {
    return { lat: parseFloat(exactPin[1]), lng: parseFloat(exactPin[2]) };
  }
  const fallbackPin = input.match(/(?:@|[?&]q=|[?&]ll=)(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (fallbackPin) {
    return { lat: parseFloat(fallbackPin[1]), lng: parseFloat(fallbackPin[2]) };
  }
  return null;
}

function hitungHaversineMeter(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function cariTitikTerdekat(lat, lng, limit = MAX_TITIK_TERDEKAT) {
  const daftarDalamRadius = [];
  for (const pt of titikKoordinat) {
    const jarak = hitungHaversineMeter(lat, lng, pt.lat, pt.lng);
    if (jarak <= RADIUS_MAKSIMAL_METER) {
      daftarDalamRadius.push({
        nama: pt.nama,
        kel: pt.kel || '-',
        kec: pt.kec || '-',
        jarak: Math.round(jarak)
      });
    }
  }
  daftarDalamRadius.sort((a, b) => a.jarak - b.jarak);
  return daftarDalamRadius.slice(0, limit);
}

function cekCoverage(e) {
  e.preventDefault();
  const kab = document.getElementById('kab').value.trim();
  const kec = document.getElementById('kecamatan').value.trim();
  const kel = document.getElementById('kelurahan').value.trim();
  const lokasiRaw = document.getElementById('lokasi').value.trim();

  const isTercoverWilayah = isWilayahTercover(kab, kec, kel);

  const coords = lokasiRaw ? ekstrakKoordinat(lokasiRaw) : null;
  const daftarTitik = coords ? cariTitikTerdekat(coords.lat, coords.lng, MAX_TITIK_TERDEKAT) : [];
  const statusRadius = daftarTitik.length > 0;

  const box = document.getElementById('hasilBox');
  box.style.display = 'block';
  box.className = 'alert ' + (isTercoverWilayah ? 'alert-success' : 'alert-warn');

  const labelWilayah = kel && kec && kab
    ? `Wilayah <b>Kel. ${kel}, Kec. ${kec} (${kab})</b>`
    : 'Wilayah yang dipilih';

  const pesan = isTercoverWilayah
    ? `${labelWilayah} sudah <b>TERCOVER</b> jaringan kami.`
    : `${labelWilayah} saat ini <b>BELUM TERCOVER</b> dalam daftar wilayah tercover kami.`;

  let infoTitik = '';
  if (statusRadius) {
    const listHtml = daftarTitik
      .map(item => `<li><b>${item.nama}</b> — Kel. ${item.kel}, Kec. ${item.kec} (±${item.jarak} m)</li>`)
      .join('');
    infoTitik = `
      <div class="badge-titik">
        🎯 Titik Terdekat (Maks. ${MAX_TITIK_TERDEKAT} dalam 1 km):
        <ol style="margin:6px 0 0;padding-left:18px;">${listHtml}</ol>
      </div>`;
  } else if (coords) {
    infoTitik = `<div class="badge-titik">📍 Tidak ditemukan titik jaringan dalam radius 1 km dari koordinat tersebut.</div>`;
  }

  box.innerHTML = `${isTercoverWilayah ? '✅' : '⚠️'} <b>Hasil Pengecekan:</b><br>${pesan}${infoTitik}`;
}
