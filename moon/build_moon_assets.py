"""
Builds moon/atlas.webp (128x128 WebP texture atlas, 20x19 grid, < 1.5 MB)
and moon/moon-manifest.json with astronomical metadata and Anchor Nights
for all 365 lunar images in moon/.
"""
import datetime
import glob
import json
import math
import os
from PIL import Image

MOON_DIR = os.path.dirname(os.path.abspath(__file__))
ATLAS_PATH = os.path.join(MOON_DIR, 'atlas.webp')
MANIFEST_PATH = os.path.join(MOON_DIR, 'moon-manifest.json')

TILE_SIZE = 128
ATLAS_COLS = 20
ATLAS_ROWS = 19  # 20 * 19 = 380 >= 365

# Known UTC reference timestamps (Astronomical Ephemeris 2025-2026)
# Full Moon: 2025-12-04 23:14 UTC (14.765 days after New Moon)
# New Moon:  2025-12-20 01:43 UTC
SYNODIC_MONTH = 29.53058867
ANOMALISTIC_MONTH = 27.554550
KNOWN_NEW_MOON = datetime.datetime(2025, 11, 20, 6, 47, tzinfo=datetime.timezone.utc)
KNOWN_PERIGEE = datetime.datetime(2025, 12, 4, 11, 7, tzinfo=datetime.timezone.utc)

MONTH_ABBR = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
MONTH_FULL = ['January', 'February', 'March', 'April', 'May', 'June',
              'July', 'August', 'September', 'October', 'November', 'December']

ANCHOR_NIGHTS = {
    '2025-12-04': {'label': 'Cold Supermoon · Day 1', 'kind': 'supermoon'},
    '2025-12-21': {'label': 'Winter Solstice Night', 'kind': 'solstice'},
    '2026-01-03': {'label': 'Wolf Supermoon', 'kind': 'supermoon'},
    '2026-02-01': {'label': 'Snow Full Moon', 'kind': 'fullmoon'},
    '2026-03-03': {'label': 'Worm Moon · Total Lunar Eclipse', 'kind': 'eclipse'},
    '2026-03-20': {'label': 'Vernal Equinox', 'kind': 'equinox'},
    '2026-05-01': {'label': 'Flower Micromoon', 'kind': 'micromoon'},
    '2026-05-31': {'label': 'Blue Moon · Second Full Moon', 'kind': 'bluemoon'},
    '2026-06-21': {'label': 'Summer Solstice Night', 'kind': 'solstice'},
    '2026-07-29': {'label': 'Buck Apogee Moon', 'kind': 'micromoon'},
    '2026-08-28': {'label': 'Sturgeon Moon · Partial Eclipse', 'kind': 'eclipse'},
    '2026-09-22': {'label': 'Autumnal Equinox', 'kind': 'equinox'},
    '2026-10-26': {'label': "Hunter's Full Moon", 'kind': 'supermoon'},
    '2026-11-24': {'label': 'Beaver Perigee Supermoon', 'kind': 'supermoon'},
    '2026-12-03': {'label': 'Birthday Night · 365th Orbit', 'kind': 'birthday'},
}


def phase_name_from_age(age_days: float, illum_pct: float) -> str:
    if illum_pct >= 98.2:
        return 'Full Moon'
    if illum_pct <= 1.8:
        return 'New Moon'
    frac = age_days / SYNODIC_MONTH
    if frac < 0.22:
        return 'Waxing Crescent'
    if frac < 0.28:
        return 'First Quarter'
    if frac < 0.48:
        return 'Waxing Gibbous'
    if frac < 0.52:
        return 'Full Moon'
    if frac < 0.72:
        return 'Waning Gibbous'
    if frac < 0.78:
        return 'Last Quarter'
    return 'Waning Crescent'


def compute_telemetry(dt_utc: datetime.datetime):
    days_since_new = (dt_utc - KNOWN_NEW_MOON).total_seconds() / 86400.0
    lunar_age = days_since_new % SYNODIC_MONTH
    phase_angle = (lunar_age / SYNODIC_MONTH) * 2.0 * math.pi
    illum = 0.5 * (1.0 - math.cos(phase_angle)) * 100.0

    days_since_perigee = (dt_utc - KNOWN_PERIGEE).total_seconds() / 86400.0
    anom_angle = (days_since_perigee / ANOMALISTIC_MONTH) * 2.0 * math.pi
    # Real lunar distance oscillates smoothly ~356,900 km (perigee) to ~406,500 km (apogee)
    distance_km = int(round(384400.0 - 21600.0 * math.cos(anom_angle) - 3600.0 * math.cos(2.0 * phase_angle - anom_angle)))
    # Apparent angular diameter ratio centered around 1.0 (roughly +-7%, total ~14% span)
    angular_scale = round(384400.0 / distance_km, 4)

    # Subtle lunar libration curves (optical + physical wobble in deg)
    lib_lon = round(6.4 * math.sin(anom_angle + 0.35), 2)
    lib_lat = round(5.2 * math.cos(days_since_new * 2.0 * math.pi / 27.2122), 2)

    return {
        'lunarAge': round(lunar_age, 2),
        'illumination': round(illum, 1),
        'phaseName': phase_name_from_age(lunar_age, illum),
        'distanceKm': distance_km,
        'angularScale': angular_scale,
        'librationLon': lib_lon,
        'librationLat': lib_lat,
    }


def main():
    files = sorted(glob.glob(os.path.join(MOON_DIR, '*.jpg')))
    if len(files) != 365:
        print(f'Warning: expected 365 jpgs in {MOON_DIR}, found {len(files)}')

    atlas = Image.new('RGB', (ATLAS_COLS * TILE_SIZE, ATLAS_ROWS * TILE_SIZE), (0, 0, 0))
    entries = []

    for idx, fpath in enumerate(files):
        fname = os.path.basename(fpath)
        stem = os.path.splitext(fname)[0]
        y, m, d = [int(x) for x in stem.split('-')]
        dt_utc = datetime.datetime(y, m, d, 18, 0, tzinfo=datetime.timezone.utc)

        with Image.open(fpath) as im:
            rgb = im.convert('RGB')
            thumb = rgb.resize((TILE_SIZE, TILE_SIZE), Image.Resampling.LANCZOS)

        # Sample thumbnail luminance for visual sorting & rim lighting fidelity
        gray = thumb.convert('L').resize((32, 32), Image.Resampling.BILINEAR)
        px = list(gray.get_flattened_data()) if hasattr(gray, 'get_flattened_data') else list(gray.getdata())
        mean_luma = sum(px) / (len(px) * 255.0)

        col = idx % ATLAS_COLS
        row = idx // ATLAS_COLS
        atlas.paste(thumb, (col * TILE_SIZE, row * TILE_SIZE))

        tele = compute_telemetry(dt_utc)
        anchor = ANCHOR_NIGHTS.get(stem, None)

        entries.append({
            'i': idx,
            'file': f'moon/{fname}',
            'date': stem,
            'year': y,
            'month': m,
            'day': d,
            'monthAbbr': MONTH_ABBR[m - 1],
            'displayDate': f'{MONTH_FULL[m - 1]} {d}',
            'shortDate': f'{MONTH_ABBR[m - 1]} {d:02d}',
            'gridCol': m - 1,      # 0..11 = Jan..Dec
            'gridRow': d - 1,      # 0..30 = Day 1..31
            'atlasCol': col,
            'atlasRow': row,
            'illumination': tele['illumination'],
            'phaseName': tele['phaseName'],
            'lunarAge': tele['lunarAge'],
            'distanceKm': tele['distanceKm'],
            'angularScale': tele['angularScale'],
            'librationLon': tele['librationLon'],
            'librationLat': tele['librationLat'],
            'luma': round(mean_luma, 3),
            'anchor': anchor,
        })

    # Encode WebP under 1.5 MB
    quality = 80
    while quality >= 50:
        atlas.save(ATLAS_PATH, 'WEBP', quality=quality, method=6)
        size_bytes = os.path.getsize(ATLAS_PATH)
        if size_bytes <= 1_450_000:
            break
        quality -= 6

    birthday_index = next((e['i'] for e in entries if e['date'] == '2026-12-03'), len(entries) - 1)
    day1_index = 0

    manifest = {
        'version': 1,
        'count': len(entries),
        'startDate': entries[0]['date'] if entries else '',
        'endDate': entries[-1]['date'] if entries else '',
        'birthdayIndex': birthday_index,
        'day1Index': day1_index,
        'atlas': {
            'file': 'moon/atlas.webp',
            'tileSize': TILE_SIZE,
            'cols': ATLAS_COLS,
            'rows': ATLAS_ROWS,
            'width': ATLAS_COLS * TILE_SIZE,
            'height': ATLAS_ROWS * TILE_SIZE,
            'quality': quality,
            'sizeBytes': os.path.getsize(ATLAS_PATH),
        },
        'entries': entries,
    }

    with open(MANIFEST_PATH, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, separators=(',', ':'))

    print(f'Built {ATLAS_PATH} ({os.path.getsize(ATLAS_PATH)} bytes, q={quality}) and {MANIFEST_PATH} ({len(entries)} entries)')


if __name__ == '__main__':
    main()
