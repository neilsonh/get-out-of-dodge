export type Credit = [name: string, gives: string, terms: string, link: string]

export const CREDITS: Record<string, Credit[]> = {
  Photos: [
    ['Mapillary', 'Street photos', 'CC BY-SA 4.0', 'https://www.mapillary.com'],
    ['USDA NAIP', 'Aerial photos, by Microsoft Planetary Computer', 'Public domain', 'https://planetarycomputer.microsoft.com/dataset/naip'],
    ['USGS', 'Aerial map', 'Public domain', 'https://basemap.nationalmap.gov'],
    ['Copernicus Sentinel-2', 'Mountains, modified Copernicus Sentinel data', 'Copernicus open licence', 'https://planetarycomputer.microsoft.com/dataset/sentinel-2-l2a'],
    ['Wikimedia Commons', 'Landmark colors', 'Licence of each photo', 'https://commons.wikimedia.org'],
  ],
  Map: [
    ['© OpenStreetMap contributors', 'Buildings, roads, water, parks', 'ODbL', 'https://www.openstreetmap.org/copyright'],
    ['Overture Maps Foundation', 'Buildings, roads, water, parks', 'ODbL', 'https://docs.overturemaps.org/attribution/'],
    ['Overture Maps Foundation', 'Stores', 'CDLA Permissive 2.0, Apache 2.0, CC0', 'https://docs.overturemaps.org/attribution/'],
    ['Foursquare', 'Stores. Copyright 2024 Foursquare Labs, Inc. All rights reserved.', 'Apache 2.0', 'https://docs.overturemaps.org/attribution/'],
    ['Esri Community Maps contributors', 'Buildings', 'CC BY 4.0', 'https://docs.overturemaps.org/attribution/'],
    ['Microsoft', 'Building footprints', 'ODbL', 'https://github.com/microsoft/GlobalMLBuildingFootprints'],
    ['Google Open Buildings', 'Buildings', 'CC BY 4.0', 'https://sites.research.google/open-buildings/'],
    ['TomTom', 'Roads', 'ODbL', 'https://docs.overturemaps.org/attribution/'],
    ['© OpenMapTiles', 'Map tiles', 'CC BY 4.0', 'https://openmaptiles.org'],
    ['OpenFreeMap', 'Map tiles', 'MIT', 'https://openfreemap.org'],
    ['Photon by komoot', 'Search', 'Apache 2.0', 'https://photon.komoot.io'],
    ['Bureau of Transportation Statistics', 'Border crossings', 'Public domain', 'https://data.bts.gov/d/keg4-3bc2'],
    ['US Census Bureau', 'Address search', 'Public domain', 'https://geocoding.geo.census.gov'],
  ],
  Ground: [
    ['USGS 3D Elevation Program', 'Ground and 3D scans', 'Public domain', 'https://www.usgs.gov/3d-elevation-program'],
    ['Mapzen', 'Highway hills, with USGS 3DEP, GMTED2010 and SRTM', 'Terms of each source', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'],
    ['NOAA', 'Highway hills, ETOPO1', 'Public domain', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'],
    ['Government of Canada', 'Highway hills across the border', 'Open Government Licence – Canada', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'],
    ['INEGI', 'Highway hills across the border, Continental relief, 2016', 'INEGI terms', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'],
    ['Utah Geospatial Resource Center', '3D scans, changed', 'CC BY 4.0', 'https://gis.utah.gov/documentation/policy/license/'],
  ],
  Models: [
    ['NVIDIA SegFormer', 'Finds buildings in photos', 'NVIDIA, non-commercial', 'https://github.com/NVlabs/SegFormer/blob/master/LICENSE'],
    ['Cityscapes', 'Trained SegFormer', 'Non-commercial', 'https://www.cityscapes-dataset.com/license/'],
    ['Depth Anything V2 Small', 'Finds distance in photos', 'Apache 2.0', 'https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf'],
    ['LaMa, Samsung Research', 'Fills gaps in photos', 'Apache 2.0', 'https://github.com/advimman/lama'],
  ],
  'People and objects': [
    ['Microsoft Rocketbox', 'People and moves', 'MIT', 'https://github.com/microsoft/Microsoft-Rocketbox'],
    ['Poly Haven', 'Surfaces and street objects', 'CC0', 'https://polyhaven.com/license'],
  ],
  Sounds: [
    ['Ben Jaszczak and others', 'The Free Firearm Sound Library', 'CC0', 'https://opengameart.org/content/the-free-firearm-sound-library'],
    ['domasx2', 'Racing car engine sound loops', 'CC0', 'https://opengameart.org/content/racing-car-engine-sound-loops'],
    ['HaelDB', 'Male Grunt/Yelling sounds', 'CC0', 'https://opengameart.org/content/male-gruntyelling-sounds'],
    ['Jefflix', 'Whelen Yelp', 'CC0', 'https://freesound.org/people/Jefflix/sounds/157866/'],
    ['Qvantor', 'Police Siren Yelp', 'CC0', 'https://freesound.org/people/Qvantor/sounds/882916/'],
  ],
  Software: [
    ['three.js', '3D', 'MIT', 'https://threejs.org'],
    ['Phosphor Icons', 'Icons', 'MIT', 'https://phosphoricons.com'],
    ['MapLibre GL JS', 'Map', 'BSD 3-Clause', 'https://maplibre.org'],
    ['Python', 'Town builder', 'PSF', 'https://www.python.org'],
    ['PyTorch', 'Town builder', 'BSD 3-Clause', 'https://pytorch.org'],
    ['Transformers', 'Town builder', 'Apache 2.0', 'https://huggingface.co/docs/transformers'],
    ['DuckDB', 'Town builder', 'MIT', 'https://duckdb.org'],
    ['GDAL and Rasterio', 'Town builder', 'MIT, BSD 3-Clause', 'https://rasterio.readthedocs.io'],
    ['Electron', 'App', 'MIT', 'https://www.electronjs.org'],
  ],
}

const make = <K extends keyof HTMLElementTagNameMap>(kind: K, text = '', className = '') => Object.assign(document.createElement(kind), { textContent: text, className })

function row([name, gives, terms, link]: Credit) {
  const item = make('li')
  const to = Object.assign(make('a', name), { href: link, target: '_blank', rel: 'noreferrer' })
  item.append(to, make('span', gives), make('span', terms, 'terms'))
  return item
}

export async function showCredits() {
  const dialog = document.getElementById('credits') as HTMLDialogElement
  const list = document.getElementById('credits-list')!
  list.replaceChildren(
    ...Object.entries(CREDITS).flatMap(([title, credits]) => {
      const rows = make('ul')
      rows.append(...credits.map(row))
      return [make('h2', title), rows]
    }),
  )
  dialog.addEventListener('keydown', (event) => event.stopPropagation())
  document.getElementById('credits-back')!.onclick = () => dialog.close()
  dialog.showModal()
  list.scrollTop = 0
  const people: string[] = await fetch('/desk/credits').then((reply) => (reply.ok ? reply.json() : [])).catch(() => [])
  if (people.length && dialog.open) list.append(make('h2', 'Street photos by'), make('p', people.join(', ')))
}
